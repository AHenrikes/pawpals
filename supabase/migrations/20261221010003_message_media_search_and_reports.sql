alter table social.direct_messages add column attachment_kind text check (attachment_kind in ('image', 'voice'));
alter table social.message_group_messages add column attachment_kind text check (attachment_kind in ('image', 'voice'));
alter table social.direct_messages add column attachment_path text;
alter table social.message_group_messages add column attachment_path text;
create unique index direct_message_attachment_idx on social.direct_messages(attachment_path) where attachment_path is not null;
create unique index group_message_attachment_idx on social.message_group_messages(attachment_path) where attachment_path is not null;

create table private.message_reactions (
  actor uuid not null references core.fursonas(id) on delete cascade,
  message_id uuid not null,
  is_group boolean not null,
  emoji text not null check (emoji in ('👍', '❤️', '😂', '😮', '😢', '🎉')),
  primary key (message_id, is_group, emoji, actor)
);
alter table private.message_reactions enable row level security;
revoke all on private.message_reactions from public, anon, authenticated;

create function private.visible_chat_messages(p_actor uuid, p_id uuid, p_group boolean)
returns table (id uuid, sender_fursona_id uuid, body text, created_at timestamptz, reply_to uuid,
  edited_at timestamptz, attachment_kind text, attachment_path text)
language sql stable
as $$
  select m.id, m.sender_fursona_id, m.body, m.created_at, m.reply_to, m.edited_at, m.attachment_kind, m.attachment_path
  from social.message_group_messages m join social.message_group_members member
    on member.group_id = m.group_id and member.fursona_id = p_actor
  where p_group and m.group_id = p_id and m.created_at > coalesce(member.cleared_at, '-infinity'::timestamptz)
    and not exists (select 1 from social.message_hidden h where h.actor = p_actor and h.message_id = m.id and h.group_chat)
  union all
  select m.id, m.sender_fursona_id, m.body, m.created_at, m.reply_to, m.edited_at, m.attachment_kind, m.attachment_path
  from social.direct_messages m join social.conversations c on c.id = m.conversation_id and p_actor in (c.fursona_a, c.fursona_b)
  left join social.conversation_reads r on r.conversation_id = c.id and r.fursona_id = p_actor
  where not p_group and m.conversation_id = p_id and m.created_at > coalesce(r.cleared_at, '-infinity'::timestamptz)
    and not exists (select 1 from social.message_hidden h where h.actor = p_actor and h.message_id = m.id and not h.group_chat);
$$;

create function private.message_reaction_summary(p_actor uuid, p_message uuid, p_group boolean)
returns jsonb language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(to_jsonb(r) order by r.emoji), '[]'::jsonb) from (
    select emoji, count(*)::int as count, bool_or(actor = p_actor) as mine from private.message_reactions
    where message_id = p_message and is_group = p_group group by emoji
  ) r;
$$;

create function social.set_message_reaction(p_actor uuid, p_id uuid, p_group boolean, p_message uuid, p_emoji text, p_active boolean)
returns jsonb language plpgsql security definer set search_path = ''
as $$
begin
  if not core.owns_fursona(p_actor) or not exists (
    select 1 from private.visible_chat_messages(p_actor, p_id, p_group) where id = p_message
  ) then raise exception 'message unavailable' using errcode = '42501'; end if;
  if p_active is null or p_emoji is null or p_emoji not in ('👍', '❤️', '😂', '😮', '😢', '🎉') then
    raise exception 'invalid reaction' using errcode = '22023';
  end if;
  if p_active then
    insert into private.message_reactions (actor, message_id, is_group, emoji)
    values (p_actor, p_message, p_group, p_emoji) on conflict do nothing;
  else
    delete from private.message_reactions where actor = p_actor and message_id = p_message and is_group = p_group and emoji = p_emoji;
  end if;
  return private.message_reaction_summary(p_actor, p_message, p_group);
end;
$$;

create function private.purge_deleted_message_reactions()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  delete from private.message_reactions where message_id = old.id and is_group = (tg_table_name = 'message_group_messages');
  return old;
end;
$$;
create trigger purge_direct_message_reactions after delete on social.direct_messages
  for each row execute function private.purge_deleted_message_reactions();
create trigger purge_group_message_reactions after delete on social.message_group_messages
  for each row execute function private.purge_deleted_message_reactions();

create function social.find_conversation_messages(
  p_actor uuid, p_id uuid, p_group boolean, p_mode text, p_query text,
  p_before_at timestamptz, p_before_id uuid, p_message uuid
) returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_at timestamptz; v_items jsonb; v_query text := lower(btrim(coalesce(p_query, '')));
begin
  if not core.owns_fursona(p_actor) or not private.message_participant(p_actor, p_id, p_group) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_mode is null or p_mode not in ('search', 'pins', 'image', 'voice', 'context')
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

-- Keep user uploads private and make the app server the only uploader. It normalizes images before storage.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('conversation-media', 'conversation-media', false, 4194304, array['image/webp', 'audio/webm', 'audio/mp4', 'audio/ogg']);

create function social.message_attachment_access(p_actor uuid, p_id uuid, p_group boolean, p_message uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('path', m.attachment_path, 'kind', m.attachment_kind)
  from private.visible_chat_messages(p_actor, p_id, p_group) m
  where core.owns_fursona(p_actor) and m.id = p_message and m.attachment_path is not null;
$$;

create function social.can_read_conversation_media(p_path text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from social.direct_messages m join social.conversations c on c.id = m.conversation_id
    cross join lateral (values (c.fursona_a), (c.fursona_b)) p(id)
    left join social.conversation_reads r on r.conversation_id = c.id and r.fursona_id = p.id
    where m.attachment_path = p_path and core.owns_fursona(p.id)
      and m.created_at > coalesce(r.cleared_at, '-infinity'::timestamptz)
      and not exists (select 1 from social.message_hidden h where h.actor = p.id and h.message_id = m.id and not h.group_chat)
  ) or exists (
    select 1 from social.message_group_messages m join social.message_group_members p on p.group_id = m.group_id
    where m.attachment_path = p_path and core.owns_fursona(p.fursona_id)
      and m.created_at > coalesce(p.cleared_at, '-infinity'::timestamptz)
      and not exists (select 1 from social.message_hidden h where h.actor = p.fursona_id and h.message_id = m.id and h.group_chat)
  );
$$;
create policy conversation_media_read on storage.objects for select to authenticated
  using (bucket_id = 'conversation-media' and social.can_read_conversation_media(name));

create function social.send_message_attachment(p_actor uuid, p_id uuid, p_group boolean, p_body text,
  p_client_message_id uuid, p_reply uuid, p_kind text, p_format text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_path text; v_result jsonb; v_existing text;
begin
  if not core.owns_fursona(p_actor) or not private.message_participant(p_actor, p_id, p_group) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_client_message_id is null or p_kind is null or p_format is null or not (
    (p_kind = 'image' and p_format = 'webp') or (p_kind = 'voice' and p_format in ('webm', 'mp4', 'ogg'))
  ) then raise exception 'invalid attachment' using errcode = '22023'; end if;
  v_path := p_actor::text || '/' || case when p_group then 'g_' else '' end || p_id::text || '/' || p_client_message_id::text || '.' || p_format;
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

alter table private.message_reports add column message_id uuid;
alter table private.message_reports add column message_excerpt text;
alter table private.message_reports add column resolved_by uuid references core.accounts(id) on delete set null;
-- Conversation-level and specific-message reports deduplicate independently.
drop index private.message_reports_open_per_member;
create unique index message_reports_open_per_member on private.message_reports(reporter_account_id, conversation_id, is_group)
  where resolved_at is null and message_id is null;
create unique index message_reports_open_per_message on private.message_reports (reporter_account_id, conversation_id, is_group, message_id)
  where resolved_at is null and message_id is not null;

create function social.report_specific_message(p_actor uuid, p_id uuid, p_group boolean, p_message uuid, p_details text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_body text;
begin
  if not core.owns_fursona(p_actor) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_details is null or char_length(btrim(p_details)) not between 1 and 500 then
    raise exception 'invalid report' using errcode = '22023';
  end if;
  select body into v_body from private.visible_chat_messages(p_actor, p_id, p_group) where id = p_message;
  if not found then raise exception 'message unavailable' using errcode = '42501'; end if;
  insert into private.message_reports (reporter_account_id, conversation_id, is_group, details, message_id, message_excerpt)
  select account_id, p_id, p_group, btrim(p_details), p_message, left(v_body, 1000) from core.fursonas where id = p_actor
  on conflict do nothing;
end;
$$;

create function social.review_message_reports(p_resolve uuid default null)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_admin uuid; v_result jsonb;
begin
  select id into v_admin from core.accounts where user_id = auth.uid() and platform_role = 'admin' and status = 'active';
  if not found then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_resolve is not null then
    update private.message_reports set resolved_at = clock_timestamp(), resolved_by = v_admin where id = p_resolve and resolved_at is null;
  end if;
  select coalesce(jsonb_agg(to_jsonb(report) order by report.created_at), '[]'::jsonb) into v_result from (
    select id, conversation_id, is_group, details, message_id, message_excerpt, created_at
    from private.message_reports where resolved_at is null order by created_at, id limit 50
  ) report;
  return v_result;
end;
$$;

revoke all on function private.visible_chat_messages(uuid, uuid, boolean), private.message_reaction_summary(uuid, uuid, boolean),
  private.purge_deleted_message_reactions() from public, anon, authenticated;
revoke all on function social.set_message_reaction(uuid, uuid, boolean, uuid, text, boolean),
  social.find_conversation_messages(uuid, uuid, boolean, text, text, timestamptz, uuid, uuid),
  social.message_attachment_access(uuid, uuid, boolean, uuid), social.can_read_conversation_media(text),
  social.send_message_attachment(uuid, uuid, boolean, text, uuid, uuid, text, text),
  social.report_specific_message(uuid, uuid, boolean, uuid, text), social.review_message_reports(uuid) from public, anon;
grant execute on function social.set_message_reaction(uuid, uuid, boolean, uuid, text, boolean),
  social.find_conversation_messages(uuid, uuid, boolean, text, text, timestamptz, uuid, uuid),
  social.message_attachment_access(uuid, uuid, boolean, uuid), social.can_read_conversation_media(text),
  social.send_message_attachment(uuid, uuid, boolean, text, uuid, uuid, text, text),
  social.report_specific_message(uuid, uuid, boolean, uuid, text), social.review_message_reports(uuid) to authenticated;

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
      select m.id, m.sender_fursona_id, m.body, m.created_at, m.reply_to, m.edited_at, m.attachment_kind, private.message_reaction_summary(p_actor, m.id, p_group) as reactions, exists (select 1 from social.message_pins pin where pin.actor = p_actor and pin.message_id = m.id and pin.group_chat) as pinned, f.display_name as sender_name,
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
      select m.id, m.sender_fursona_id, m.body, m.created_at, m.reply_to, m.edited_at, m.attachment_kind, private.message_reaction_summary(p_actor, m.id, p_group) as reactions, exists (select 1 from social.message_pins pin where pin.actor = p_actor and pin.message_id = m.id and not pin.group_chat) as pinned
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

create table private.message_upload_limits (
  actor uuid primary key references core.accounts(id) on delete cascade,
  window_start timestamptz not null,
  uploads integer not null
);
alter table private.message_upload_limits enable row level security;
revoke all on private.message_upload_limits from public, anon, authenticated;

create function social.prepare_message_attachment(p_actor uuid, p_id uuid, p_group boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_account uuid; v_now timestamptz := clock_timestamp(); v_chat jsonb;
begin
  if not core.owns_fursona(p_actor) or not private.message_participant(p_actor, p_id, p_group) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  v_chat := social.conversation_page(p_actor, null, null, null,
    case when p_group then 'g_' else '' end || p_id::text)->'conversations'->0;
  if v_chat is null or not coalesce((v_chat->>'can_message')::boolean, false)
    or v_chat->>'request_state' = 'received'
    or (v_chat->>'request_state' = 'sent' and (v_chat->>'request_has_message')::boolean) then
    raise exception 'sending unavailable' using errcode = '42501';
  end if;
  select account_id into v_account from core.fursonas where id = p_actor;
  insert into private.message_upload_limits as u (actor, window_start, uploads) values (v_account, v_now, 1)
  on conflict (actor) do update set
    window_start = case when u.window_start <= v_now - interval '1 minute' then v_now else u.window_start end,
    uploads = case when u.window_start <= v_now - interval '1 minute' then 1 else u.uploads + 1 end
  where u.window_start <= v_now - interval '1 minute' or u.uploads < 10;
  if not found then raise exception 'too many uploads' using errcode = 'PT429'; end if;
end;
$$;
revoke all on function social.prepare_message_attachment(uuid, uuid, boolean) from public, anon;
grant execute on function social.prepare_message_attachment(uuid, uuid, boolean) to authenticated;

create or replace function social.report_message_conversation(p_actor uuid, p_id uuid, p_group boolean, p_details text)
returns void language plpgsql security definer
set search_path = pg_catalog, core, social, private
as $$
begin
  if not core.owns_fursona(p_actor) or p_group is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_details is null or char_length(btrim(p_details)) not between 1 and 500 then
    raise exception 'invalid report' using errcode = '22023';
  end if;
  if (p_group and not exists (
    select 1 from social.message_group_members where group_id = p_id and fursona_id = p_actor
  )) or (not p_group and not exists (
    select 1 from social.conversations where id = p_id and p_actor in (fursona_a, fursona_b)
  )) then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  insert into private.message_reports (reporter_account_id, conversation_id, is_group, details)
  select account_id, p_id, p_group, btrim(p_details) from core.fursonas where id = p_actor
  on conflict (reporter_account_id, conversation_id, is_group) where resolved_at is null and message_id is null do nothing;
end;
$$;
-- Storage cleanup runs through the API. Never delete rows from storage.objects directly.
create function social.orphaned_conversation_media()
returns setof text language sql stable security definer set search_path = ''
as $$
  select o.name from storage.objects o where bucket_id = 'conversation-media'
    and created_at < now() - interval '1 day'
    and not exists (select 1 from social.direct_messages where attachment_path = o.name)
    and not exists (select 1 from social.message_group_messages where attachment_path = o.name)
  order by created_at limit 50;
$$;
revoke all on function social.orphaned_conversation_media() from public, anon, authenticated;
grant execute on function social.orphaned_conversation_media() to service_role;
