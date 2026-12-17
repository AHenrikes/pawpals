-- Validate reply targets before sending, and enforce the same rule when linking.
create or replace function social.message_action(p_actor uuid, p_id uuid, p_group boolean,
  p_message uuid, p_action text, p_body text default null, p_reply uuid default null)
returns void language plpgsql security definer
set search_path = pg_catalog, core, social
as $$
declare v_sender uuid; v_created timestamptz; v_body text;
begin
  if not core.owns_fursona(p_actor) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_group then
    if not exists (select 1 from social.message_group_members where group_id = p_id and fursona_id = p_actor) then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    select sender_fursona_id, created_at, body into v_sender, v_created, v_body
      from social.message_group_messages where id = p_message and group_id = p_id;
  else
    if not exists (select 1 from social.conversations where id = p_id and p_actor in (fursona_a, fursona_b)) then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    select sender_fursona_id, created_at, body into v_sender, v_created, v_body
      from social.direct_messages where id = p_message and conversation_id = p_id;
  end if;
  if v_sender is null then raise exception 'message unavailable' using errcode = '42501'; end if;

  if p_action = 'edit' then
    if v_sender <> p_actor or v_created <= clock_timestamp() - interval '1 minute'
      or p_body is null or char_length(btrim(p_body)) not between 1 and 4000
      or v_body ~ '^https://static[0-9]*\.klipy\.com/' then
      raise exception 'edit window expired or invalid text' using errcode = '42501';
    end if;
    if p_group then
      update social.message_group_messages set body = btrim(p_body), edited_at = clock_timestamp()
        where id = p_message and group_id = p_id;
    else
      update social.direct_messages set body = btrim(p_body), edited_at = clock_timestamp()
        where id = p_message and conversation_id = p_id;
    end if;
  elsif p_action = 'delete' then
    insert into social.message_hidden(actor, message_id, group_chat)
      values (p_actor, p_message, p_group) on conflict do nothing;
  elsif p_action = 'pin' then
    insert into social.message_pins(actor, message_id, group_chat) values (p_actor, p_message, p_group)
      on conflict do nothing;
  elsif p_action = 'unpin' then
    delete from social.message_pins where actor = p_actor and message_id = p_message and group_chat = p_group;
  elsif p_action = 'validate_reply' then
    if v_sender = p_actor then raise exception 'cannot reply to your own message' using errcode = '42501'; end if;
  elsif p_action = 'reply' then
    if p_reply is null or p_reply = p_message then raise exception 'invalid reply' using errcode = '22023'; end if;
    if p_group then
      if not exists (select 1 from social.message_group_messages where id = p_reply and group_id = p_id and sender_fursona_id <> p_actor) then
        raise exception 'reply unavailable' using errcode = '42501';
      end if;
      update social.message_group_messages set reply_to = p_reply where id = p_message and group_id = p_id and sender_fursona_id = p_actor;
    else
      if not exists (select 1 from social.direct_messages where id = p_reply and conversation_id = p_id and sender_fursona_id <> p_actor) then
        raise exception 'reply unavailable' using errcode = '42501';
      end if;
      update social.direct_messages set reply_to = p_reply where id = p_message and conversation_id = p_id and sender_fursona_id = p_actor;
    end if;
  else
    raise exception 'invalid action' using errcode = '22023';
  end if;
end;
$$;

