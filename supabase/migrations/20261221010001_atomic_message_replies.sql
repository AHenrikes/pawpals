-- Validate and attach replies before the message, quota and preview changes commit.
create function social.send_direct_message(p_actor uuid, p_conversation uuid, p_body text, p_client_message_id uuid, p_reply uuid)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog', 'core', 'social', 'private'
as $$
declare v_peer uuid; v_creator uuid; v_accepted timestamptz;
  v_message social.direct_messages%rowtype;
begin
  if not core.owns_fursona(p_actor) then raise exception 'not allowed' using errcode = '42501'; end if;
  select case when c.fursona_a = p_actor then c.fursona_b else c.fursona_a end,
    c.created_by, c.accepted_at into v_peer, v_creator, v_accepted
  from social.conversations c where c.id = p_conversation
    and p_actor in (c.fursona_a, c.fursona_b) for update;
  if v_peer is null or not private.message_contact_allowed(p_actor, v_peer, v_accepted is null) then
    raise exception 'recipient unavailable' using errcode = '42501';
  end if;
  if p_client_message_id is not null then
    select * into v_message from social.direct_messages
    where id = p_client_message_id and conversation_id = p_conversation
      and sender_fursona_id = p_actor and body = btrim(p_body);
    if found then
      if p_reply is not null and v_message.reply_to is distinct from p_reply then
        raise exception 'message ID already used for a different reply' using errcode = '22023';
      end if;
      return jsonb_build_object('id', v_message.id, 'sender_fursona_id', p_actor,
        'body', v_message.body, 'created_at', v_message.created_at);
    end if;
  end if;
  if v_accepted is null and (v_creator <> p_actor or exists (
    select 1 from social.direct_messages m where m.conversation_id = p_conversation
  )) then raise exception 'request must be accepted before replying' using errcode = '42501'; end if;
  if not exists (select 1 from core.fursonas f join core.accounts a on a.id = f.account_id
    where f.id = v_peer and f.status = 'active' and a.status in ('active', 'at_risk'))
  then raise exception 'recipient unavailable' using errcode = '42501'; end if;
  if p_body is null or char_length(btrim(p_body)) not between 1 and 4000 then
    raise exception 'message must be 1 to 4000 characters' using errcode = '22023'; end if;
  if p_reply is not null then
    perform social.message_action(p_actor, p_conversation, false, p_reply, 'validate_reply');
  end if;
  perform private.consume_message_send_limit();
  insert into social.direct_messages (id, conversation_id, sender_fursona_id, body, created_at, reply_to)
  values (coalesce(p_client_message_id, gen_random_uuid()), p_conversation, p_actor, btrim(p_body), clock_timestamp(), p_reply) returning * into v_message;
  update social.conversations set last_message_at = v_message.created_at where id = p_conversation;
  return jsonb_build_object('id', v_message.id, 'sender_fursona_id', p_actor,
    'body', v_message.body, 'created_at', v_message.created_at);
end;
$$;

create function social.send_message_group_message(p_actor uuid, p_group uuid, p_body text, p_client_message_id uuid, p_reply uuid)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog', 'core', 'social', 'private'
as $$
declare v_message social.message_group_messages%rowtype;
  v_name text;
begin
  if not core.owns_fursona(p_actor) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  perform id from social.message_groups where id = p_group for update;
  if not found or not exists (select 1 from social.message_group_members
    where group_id = p_group and fursona_id = p_actor)
  then raise exception 'not allowed' using errcode = '42501'; end if;
  select display_name into v_name from core.fursonas where id = p_actor;
  if p_client_message_id is not null then
    select * into v_message from social.message_group_messages
    where id = p_client_message_id and group_id = p_group
      and sender_fursona_id = p_actor and body = btrim(p_body);
    if found then
      if p_reply is not null and v_message.reply_to is distinct from p_reply then
        raise exception 'message ID already used for a different reply' using errcode = '22023';
      end if;
      return jsonb_build_object('id', v_message.id, 'sender_fursona_id', p_actor,
        'sender_name', v_name, 'body', v_message.body, 'created_at', v_message.created_at);
    end if;
  end if;
  if p_body is null or char_length(btrim(p_body)) not between 1 and 4000
  then raise exception 'invalid message' using errcode = '22023'; end if;
  if p_reply is not null then
    perform social.message_action(p_actor, p_group, true, p_reply, 'validate_reply');
  end if;
  perform private.consume_message_send_limit();
  insert into social.message_group_messages (id, group_id, sender_fursona_id, body, created_at, reply_to)
  values (coalesce(p_client_message_id, gen_random_uuid()), p_group, p_actor, btrim(p_body), clock_timestamp(), p_reply) returning * into v_message;
  update social.message_groups set last_message_at = v_message.created_at where id = p_group;
  return jsonb_build_object('id', v_message.id, 'sender_fursona_id', p_actor,
    'sender_name', v_name, 'body', v_message.body, 'created_at', v_message.created_at);
end;
$$;

revoke all on function social.send_direct_message(uuid, uuid, text, uuid, uuid),
  social.send_message_group_message(uuid, uuid, text, uuid, uuid) from public, anon;
grant execute on function social.send_direct_message(uuid, uuid, text, uuid, uuid),
  social.send_message_group_message(uuid, uuid, text, uuid, uuid) to authenticated;

-- Keep both older signatures on the same authorization and delivery path.
create or replace function social.send_direct_message(p_actor uuid, p_conversation uuid, p_body text, p_client_message_id uuid)
returns jsonb language sql security definer set search_path = pg_catalog
as $$ select social.send_direct_message(p_actor, p_conversation, p_body, p_client_message_id, null); $$;

create or replace function social.send_message_group_message(p_actor uuid, p_group uuid, p_body text, p_client_message_id uuid)
returns jsonb language sql security definer set search_path = pg_catalog
as $$ select social.send_message_group_message(p_actor, p_group, p_body, p_client_message_id, null); $$;
