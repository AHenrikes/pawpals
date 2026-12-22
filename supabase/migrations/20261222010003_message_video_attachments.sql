alter table social.direct_messages
  drop constraint direct_messages_attachment_kind_check,
  add constraint direct_messages_attachment_kind_check
    check (attachment_kind in ('image', 'voice', 'video'));

alter table social.message_group_messages
  drop constraint message_group_messages_attachment_kind_check,
  add constraint message_group_messages_attachment_kind_check
    check (attachment_kind in ('image', 'voice', 'video'));

update storage.buckets
set allowed_mime_types = array_append(array_append(allowed_mime_types, 'video/mp4'), 'video/webm')
where id = 'conversation-media';

create or replace function social.send_message_attachment(p_actor uuid, p_id uuid, p_group boolean, p_body text,
  p_client_message_id uuid, p_reply uuid, p_kind text, p_format text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_path text; v_result jsonb; v_existing text;
begin
  if not core.owns_fursona(p_actor) or not private.message_participant(p_actor, p_id, p_group) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_client_message_id is null or p_kind is null or p_format is null or not (
    (p_kind = 'image' and p_format = 'webp')
    or (p_kind = 'voice' and p_format in ('webm', 'mp4', 'ogg'))
    or (p_kind = 'video' and p_format in ('webm', 'mp4'))
  ) then raise exception 'invalid attachment' using errcode = '22023'; end if;
  -- Audio and video containers share extensions. Give video objects a distinct path.
  v_path := p_actor::text || '/' || case when p_group then 'g_' else '' end ||
    p_id::text || '/' || p_client_message_id::text ||
    case when p_kind = 'video' then '.video.' else '.' end || p_format;
  perform 1 from storage.objects where bucket_id = 'conversation-media' and name = v_path
    and (created_at >= now() - interval '1 day'
      or exists (select 1 from social.direct_messages where attachment_path = v_path)
      or exists (select 1 from social.message_group_messages where attachment_path = v_path)) for share;
  if not found then raise exception 'attachment unavailable' using errcode = '22023'; end if;
  if p_group then
    perform 1 from social.message_groups where id = p_id for update;
    select attachment_path into v_existing from social.message_group_messages where id = p_client_message_id;
  else
    perform 1 from social.conversations where id = p_id for update;
    select attachment_path into v_existing from social.direct_messages where id = p_client_message_id;
  end if;
  if found and v_existing is distinct from v_path then raise exception 'message ID already used' using errcode = '22023'; end if;
  if p_group then
    v_result := social.send_message_group_message(p_actor, p_id, p_body, p_client_message_id, p_reply);
    update social.message_group_messages set attachment_path = v_path, attachment_kind = p_kind
    where id = p_client_message_id and attachment_path is null;
  else
    v_result := social.send_direct_message(p_actor, p_id, p_body, p_client_message_id, p_reply);
    update social.direct_messages set attachment_path = v_path, attachment_kind = p_kind
    where id = p_client_message_id and attachment_path is null;
  end if;
  return v_result;
end;
$$;

create or replace function social.find_conversation_messages(
  p_actor uuid, p_id uuid, p_group boolean, p_mode text, p_query text,
  p_before_at timestamptz, p_before_id uuid, p_message uuid
) returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_at timestamptz; v_items jsonb; v_query text := lower(btrim(coalesce(p_query, '')));
begin
  if not core.owns_fursona(p_actor) or not private.message_participant(p_actor, p_id, p_group) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_mode is null or p_mode not in ('search', 'pins', 'image', 'voice', 'video', 'context')
    or (p_mode = 'search' and char_length(v_query) not between 2 and 100)
    or (p_before_at is null) <> (p_before_id is null) then
    raise exception 'invalid search' using errcode = '22023';
  end if;
  if p_mode = 'context' then
    select created_at into v_at from private.visible_chat_messages(p_actor, p_id, p_group) where id = p_message;
    if not found then raise exception 'message unavailable' using errcode = '42501'; end if;
  end if;
  with visible as not materialized (
    select m.*, exists (select 1 from social.message_pins pin
      where pin.actor = p_actor and pin.message_id = m.id and pin.group_chat = p_group) as pinned
    from private.visible_chat_messages(p_actor, p_id, p_group) m
  ), items as (
    (select * from visible where p_mode = 'context' and (created_at, id) <= (v_at, p_message)
      order by created_at desc, id desc limit 21)
    union all
    (select * from visible where p_mode = 'context' and (created_at, id) > (v_at, p_message)
      order by created_at, id limit 20)
    union all
    (select * from visible where p_mode <> 'context'
      and (p_before_at is null or (created_at, id) < (p_before_at, p_before_id))
      and case p_mode when 'pins' then pinned when 'search' then strpos(lower(body), v_query) > 0 else attachment_kind = p_mode end
      order by created_at desc, id desc limit 31)
  )
  select coalesce(jsonb_agg((to_jsonb(items) - 'attachment_path') || jsonb_build_object(
    'sender_name', f.display_name, 'sender_avatar_url', f.avatar_url,
    'reactions', private.message_reaction_summary(p_actor, items.id, p_group)
  ) order by items.created_at desc, items.id desc), '[]'::jsonb) into v_items
  from items join core.fursonas f on f.id = items.sender_fursona_id;
  if p_mode = 'context' then return jsonb_build_object('messages', v_items, 'hasMore', false); end if;
  return jsonb_build_object('messages', v_items - 30, 'hasMore', jsonb_array_length(v_items) > 30);
end;
$$;
