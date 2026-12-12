-- Realtime and direct table reads share the same cutoff as the history RPC.
create function social.can_receive_direct_message(p_conversation uuid, p_created_at timestamptz)
returns boolean language sql stable security definer
set search_path = pg_catalog, core, social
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
  );
$$;

revoke all on function social.can_receive_direct_message(uuid, timestamptz) from public, anon;
grant execute on function social.can_receive_direct_message(uuid, timestamptz) to authenticated;
alter policy direct_messages_participant_read on social.direct_messages
  using (social.can_receive_direct_message(conversation_id, created_at));
drop function social.can_receive_direct_message(uuid);

-- Protect the other members' copy of a group when its owner deletes a persona.
-- Messages authored by the deleted persona still follow the sender FK policy.
create function private.transfer_groups_before_fursona_delete()
returns trigger language plpgsql security definer
set search_path = pg_catalog, core, social
as $$
begin
  perform id from social.message_groups where created_by = old.id order by id for update;
  update social.message_groups g
  set created_by = (
    select m.fursona_id from social.message_group_members m
    where m.group_id = g.id and m.fursona_id <> old.id
    order by m.fursona_id limit 1
  )
  where g.created_by = old.id
    and exists (
      select 1 from social.message_group_members m
      where m.group_id = g.id and m.fursona_id <> old.id
    );
  return old;
end;
$$;

revoke all on function private.transfer_groups_before_fursona_delete() from public, anon, authenticated;
create trigger transfer_groups_before_fursona_delete
  before delete on core.fursonas
  for each row execute function private.transfer_groups_before_fursona_delete();

create or replace function social.leave_message_group(p_actor uuid, p_group uuid)
returns void language plpgsql security definer
set search_path = pg_catalog, core, social
as $$
declare
  v_owner uuid;
  v_next_owner uuid;
begin
  if not core.owns_fursona(p_actor) then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  select created_by into v_owner from social.message_groups where id = p_group for update;
  if not found or not exists (
    select 1 from social.message_group_members where group_id = p_group and fursona_id = p_actor
  ) then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  if v_owner = p_actor then
    select fursona_id into v_next_owner from social.message_group_members
    where group_id = p_group and fursona_id <> p_actor order by fursona_id limit 1;
    if v_next_owner is null then
      delete from social.message_groups where id = p_group;
      return;
    end if;
    update social.message_groups set created_by = v_next_owner where id = p_group;
  end if;

  delete from social.message_group_members where group_id = p_group and fursona_id = p_actor;
end;
$$;

-- Keep a tie-breaker beside the existing timestamp. A null ID continues to
-- mean the complete timestamp was read by a previous client.
alter table social.conversation_reads add column read_message_id uuid;
alter table social.message_group_members add column read_message_id uuid;

create function social.acknowledge_message(p_actor uuid, p_id uuid, p_group boolean, p_message uuid)
returns void language plpgsql security definer
set search_path = pg_catalog, core, social
as $$
declare v_at timestamptz;
begin
  if not core.owns_fursona(p_actor) then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  if p_group then
    select m.created_at into v_at from social.message_group_messages m
    join social.message_group_members member on member.group_id = m.group_id and member.fursona_id = p_actor
    where m.group_id = p_id and m.id = p_message;
    if not found then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    update social.message_group_members member
    set read_at = v_at, read_message_id = p_message
    where member.group_id = p_id and member.fursona_id = p_actor
      and (member.read_at, coalesce(member.read_message_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid))
        < (v_at, p_message);
  else
    select m.created_at into v_at from social.direct_messages m
    join social.conversations c on c.id = m.conversation_id
    where c.id = p_id and m.id = p_message and p_actor in (c.fursona_a, c.fursona_b);
    if not found then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    insert into social.conversation_reads (conversation_id, fursona_id, read_at, read_message_id)
    values (p_id, p_actor, v_at, p_message)
    on conflict (conversation_id, fursona_id) do update
      set read_at = excluded.read_at, read_message_id = excluded.read_message_id
      where (social.conversation_reads.read_at,
        coalesce(social.conversation_reads.read_message_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid))
        < (excluded.read_at, excluded.read_message_id);
  end if;
end;
$$;

revoke all on function social.acknowledge_message(uuid, uuid, boolean, uuid) from public, anon;
grant execute on function social.acknowledge_message(uuid, uuid, boolean, uuid) to authenticated;
