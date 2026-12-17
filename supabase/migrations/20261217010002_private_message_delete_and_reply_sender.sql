-- Deletion is private for both authored and received messages.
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
  elsif p_action = 'reply' then
    if p_reply is null or p_reply = p_message then raise exception 'invalid reply' using errcode = '22023'; end if;
    if p_group then
      if not exists (select 1 from social.message_group_messages where id = p_reply and group_id = p_id) then
        raise exception 'reply unavailable' using errcode = '42501';
      end if;
      update social.message_group_messages set reply_to = p_reply where id = p_message and group_id = p_id and sender_fursona_id = p_actor;
    else
      if not exists (select 1 from social.direct_messages where id = p_reply and conversation_id = p_id) then
        raise exception 'reply unavailable' using errcode = '42501';
      end if;
      update social.direct_messages set reply_to = p_reply where id = p_message and conversation_id = p_id and sender_fursona_id = p_actor;
    end if;
  else
    raise exception 'invalid action' using errcode = '22023';
  end if;
end;
$$;

-- Preserve the replied-to sender even when the original is outside the loaded page.
create or replace function social.message_thread_page(
  p_actor uuid, p_id uuid, p_group boolean,
  p_before_at timestamptz, p_before_id uuid,
  p_after_at timestamptz, p_after_id uuid
) returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, core, social
as $$
declare v_rows jsonb; v_result jsonb; v_cleared_at timestamptz;
begin
  if not core.owns_fursona(p_actor)
    or (p_before_at is null) <> (p_before_id is null)
    or (p_after_at is null) <> (p_after_id is null)
    or (p_before_at is not null and p_after_at is not null) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_group then
    if not exists (select 1 from social.message_group_members
      where group_id = p_id and fursona_id = p_actor) then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    select coalesce(jsonb_agg(to_jsonb(t) order by
      case when p_after_at is not null then t.created_at end,
      case when p_after_at is not null then t.id end,
      t.created_at desc, t.id desc), '[]'::jsonb)
    into v_rows from (
      select m.id, m.sender_fursona_id, m.body, m.created_at, m.reply_to, m.edited_at, exists (select 1 from social.message_pins pin where pin.actor = p_actor and pin.message_id = m.id and pin.group_chat) as pinned, f.display_name as sender_name,
        (select reply_sender.display_name from social.message_group_messages original
          join core.fursonas reply_sender on reply_sender.id = original.sender_fursona_id
          where original.id = m.reply_to and original.group_id = p_id) as reply_sender_name
      from social.message_group_messages m join core.fursonas f on f.id = m.sender_fursona_id
      where m.group_id = p_id and not exists (select 1 from social.message_hidden h where h.actor = p_actor and h.message_id = m.id and h.group_chat) and m.created_at > coalesce((select cleared_at from social.message_group_members where group_id = p_id and fursona_id = p_actor), '-infinity'::timestamptz) and (p_before_at is null or (m.created_at, m.id) < (p_before_at, p_before_id))
        and (p_after_at is null or (m.created_at, m.id) > (p_after_at, p_after_id))
      order by
        case when p_after_at is not null then m.created_at end,
        case when p_after_at is not null then m.id end,
        m.created_at desc, m.id desc limit 101
    ) t;
  else
    if not exists (select 1 from social.conversations
      where id = p_id and p_actor in (fursona_a, fursona_b)) then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    select coalesce(jsonb_agg(to_jsonb(t) order by
      case when p_after_at is not null then t.created_at end,
      case when p_after_at is not null then t.id end,
      t.created_at desc, t.id desc), '[]'::jsonb)
    into v_rows from (
      select m.id, m.sender_fursona_id, m.body, m.created_at, m.reply_to, m.edited_at, exists (select 1 from social.message_pins pin where pin.actor = p_actor and pin.message_id = m.id and not pin.group_chat) as pinned
      from social.direct_messages m where m.conversation_id = p_id and not exists (select 1 from social.message_hidden h where h.actor = p_actor and h.message_id = m.id and not h.group_chat) and m.created_at > coalesce((select cleared_at from social.conversation_reads where conversation_id = p_id and fursona_id = p_actor), '-infinity'::timestamptz)
        and (p_before_at is null or (m.created_at, m.id) < (p_before_at, p_before_id))
        and (p_after_at is null or (m.created_at, m.id) > (p_after_at, p_after_id))
      order by
        case when p_after_at is not null then m.created_at end,
        case when p_after_at is not null then m.id end,
        m.created_at desc, m.id desc limit 101
    ) t;
  end if;
  select coalesce(jsonb_agg(value order by case when p_after_at is null then -ordinal else ordinal end), '[]'::jsonb) into v_result
    from jsonb_array_elements(v_rows) with ordinality as rows(value, ordinal) where ordinal <= 100;
  if p_group then
    select cleared_at into v_cleared_at from social.message_group_members where group_id = p_id and fursona_id = p_actor;
  else
    select cleared_at into v_cleared_at from social.conversation_reads where conversation_id = p_id and fursona_id = p_actor;
  end if;
  return jsonb_build_object(
    'messages', v_result, 'hasMore', jsonb_array_length(v_rows) > 100, 'clearedAt', v_cleared_at,
    'conversation', social.conversation_page(
      p_actor, null, null, null, case when p_group then 'g_' else '' end || p_id::text
    )->'conversations'->0
  );
end;
$$;


