-- Keep direct table reads and legacy Postgres Changes aligned with thread visibility.
create function social.can_receive_direct_message(p_conversation uuid, p_created_at timestamptz, p_message uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from social.conversations c
    cross join lateral (values (c.fursona_a), (c.fursona_b)) participant(id)
    left join social.conversation_reads r
      on r.conversation_id = c.id and r.fursona_id = participant.id
    where c.id = p_conversation
      and core.owns_fursona(participant.id)
      and p_created_at > coalesce(r.cleared_at, '-infinity'::timestamptz)
      and not exists (
        select 1 from social.message_hidden h
        where h.actor = participant.id and h.message_id = p_message and not h.group_chat
      )
  );
$$;
revoke all on function social.can_receive_direct_message(uuid, timestamptz, uuid) from public, anon;
grant execute on function social.can_receive_direct_message(uuid, timestamptz, uuid) to authenticated;
alter policy direct_messages_participant_read on social.direct_messages
  using (social.can_receive_direct_message(conversation_id, created_at, id));
drop function social.can_receive_direct_message(uuid, timestamptz);

-- A persona gets its own topic. Group access is checked when signals are sent
-- and again by the thread RPC, including after a member leaves mid-subscription.
-- Realtime's authorization probe checks the topic and extension before delivery.
create policy message_refresh_for_owned_personas on realtime.messages
  for select to authenticated
  using (
    extension = 'broadcast' and topic = (select realtime.topic())
    and (select case
      when realtime.topic() ~ '^pawpals-messages:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      then core.owns_fursona(split_part(realtime.topic(), ':', 2)::uuid)
      else false
    end)
  );

create function private.send_message_refresh(p_actor uuid, p_chat text, p_reconcile boolean)
returns void language sql set search_path = ''
as $$
  select realtime.send(
    jsonb_strip_nulls(jsonb_build_object('chat', p_chat, 'reconcile', p_reconcile)),
    'refresh', 'pawpals-messages:' || p_actor, true
  ) where p_actor is not null;
$$;

create function private.broadcast_message_refresh()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_row record := case when tg_op = 'DELETE' then old else new end;
  v_id uuid;
begin
  case tg_table_name
    when 'direct_messages' then
      perform private.send_message_refresh(participant.id, c.id::text, tg_op <> 'INSERT')
      from social.conversations c
      cross join lateral (values (c.fursona_a), (c.fursona_b)) participant(id)
      where c.id = v_row.conversation_id;
    when 'conversations' then
      perform private.send_message_refresh(v_row.fursona_a, v_row.id::text, true);
      perform private.send_message_refresh(v_row.fursona_b, v_row.id::text, true);
    when 'message_group_messages' then
      perform private.send_message_refresh(m.fursona_id, 'g_' || m.group_id, tg_op <> 'INSERT')
      from social.message_group_members m where m.group_id = v_row.group_id;
    when 'message_group_members' then
      if tg_op <> 'UPDATE' then
        perform private.send_message_refresh(m.fursona_id, 'g_' || m.group_id, true)
        from social.message_group_members m
        where m.group_id = v_row.group_id and m.fursona_id <> v_row.fursona_id;
      end if;
      perform private.send_message_refresh(v_row.fursona_id,
        case when tg_op <> 'UPDATE' or new.cleared_at is distinct from old.cleared_at
          then 'g_' || v_row.group_id end, true);
    when 'message_group_invitations' then
      perform private.send_message_refresh(v_row.recipient, null, false);
    when 'conversation_reads' then
      perform private.send_message_refresh(v_row.fursona_id,
        case when v_row.cleared_at is not null
          and (tg_op = 'INSERT' or new.cleared_at is distinct from old.cleared_at)
          then v_row.conversation_id::text end, true);
    when 'message_hidden' then
      if v_row.group_chat then
        select group_id into v_id from social.message_group_messages where id = v_row.message_id;
      else
        select conversation_id into v_id from social.direct_messages where id = v_row.message_id;
      end if;
      perform private.send_message_refresh(v_row.actor,
        (case when v_row.group_chat then 'g_' else '' end) || v_id, true);
  end case;
  return null;
end;
$$;
revoke all on function private.send_message_refresh(uuid, text, boolean),
  private.broadcast_message_refresh() from public, anon, authenticated;

create trigger broadcast_direct_message after insert or update or delete on social.direct_messages
  for each row execute function private.broadcast_message_refresh();
create trigger broadcast_direct_request after update of accepted_at or delete on social.conversations
  for each row execute function private.broadcast_message_refresh();
create trigger broadcast_group_message after insert or update or delete on social.message_group_messages
  for each row execute function private.broadcast_message_refresh();
create trigger broadcast_group_membership after insert or update or delete on social.message_group_members
  for each row execute function private.broadcast_message_refresh();
create trigger broadcast_group_invitation after insert or update or delete on private.message_group_invitations
  for each row execute function private.broadcast_message_refresh();
create trigger broadcast_direct_read after insert or update on social.conversation_reads
  for each row execute function private.broadcast_message_refresh();
create trigger broadcast_hidden_message after insert on social.message_hidden
  for each row execute function private.broadcast_message_refresh();
