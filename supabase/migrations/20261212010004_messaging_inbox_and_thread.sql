-- Share one actor-checked inbox projection between search, pagination and
-- direct links. Search includes names, usernames, and visible previews.
create function social.conversation_page(
  p_actor uuid, p_before_at timestamptz, p_before_id text, p_search text, p_only text
) returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, core, social, private
as $$
declare
  v_rows jsonb;
  v_result jsonb;
  v_query text := lower(btrim(coalesce(p_search, '')));
  v_account uuid;
  v_only uuid := case when p_only is not null then regexp_replace(p_only, '^g_', '')::uuid end;
begin
  if not core.owns_fursona(p_actor) or
    (p_before_at is null) <> (p_before_id is null) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if char_length(v_query) > 100 then
    raise exception 'search term too long' using errcode = '22023';
  end if;
  select account_id into v_account from core.fursonas where id = p_actor;
  with candidates as (
    select c.id::text as id, c.last_message_at, peer.id as peer_id, peer.username,
      peer.display_name, peer.avatar_url, peer.banner_url,
      case when c.accepted_at is null then
        case when c.created_by = p_actor then 'sent' else 'received' end end as request_state,
      null::integer as member_count,
      exists (select 1 from social.direct_messages first_message where first_message.conversation_id = c.id) as request_has_message,
      private.message_contact_allowed(p_actor, peer.id, c.accepted_at is null)
        and peer.status = 'active' and peer_account.status in ('active', 'at_risk') as can_message,
      exists (
        select 1 from private.message_blocks block
        where block.blocker_account_id = v_account and block.blocked_account_id = peer.account_id
      ) as blocked_by_me,
      v_account <> peer.account_id as can_block,
      (select m.body from social.direct_messages m where m.conversation_id = c.id and m.created_at > coalesce(r.cleared_at, '-infinity'::timestamptz)
        order by m.created_at desc, m.id desc limit 1) as last_message,
      (select count(*)::integer from social.direct_messages m
        where m.conversation_id = c.id and m.created_at > coalesce(r.cleared_at, '-infinity'::timestamptz) and m.sender_fursona_id <> p_actor
          and (m.created_at, m.id) > (coalesce(r.read_at, '-infinity'::timestamptz),
            coalesce(r.read_message_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid))) as unread_count
    from social.conversations c
    join core.fursonas peer on peer.id = case when c.fursona_a = p_actor then c.fursona_b else c.fursona_a end
    join core.accounts peer_account on peer_account.id = peer.account_id
    left join social.conversation_reads r on r.conversation_id = c.id and r.fursona_id = p_actor
    where p_actor in (c.fursona_a, c.fursona_b)
      and (c.created_by = p_actor or exists (select 1 from social.direct_messages m where m.conversation_id = c.id))
      and (p_only is null or (left(p_only, 2) <> 'g_' and c.id = v_only))
    union all
    select 'g_' || g.id::text, g.last_message_at, null::uuid, null::text,
      g.name, null::text, null::text, null::text,
      (select count(*)::integer from social.message_group_members where group_id = g.id),
      false, true, false, false,
      (select m.body from social.message_group_messages m where m.group_id = g.id and m.created_at > coalesce(member.cleared_at, '-infinity'::timestamptz)
        order by m.created_at desc, m.id desc limit 1),
      (select count(*)::integer from social.message_group_messages m where m.group_id = g.id and m.created_at > coalesce(member.cleared_at, '-infinity'::timestamptz)
        and m.sender_fursona_id <> p_actor
        and (m.created_at, m.id) > (member.read_at,
          coalesce(member.read_message_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
    from social.message_groups g join social.message_group_members member
      on member.group_id = g.id and member.fursona_id = p_actor
    where p_only is null or (left(p_only, 2) = 'g_' and g.id = v_only)
  )
  select coalesce(jsonb_agg(to_jsonb(t) order by t.last_message_at desc, t.id desc), '[]'::jsonb)
  into v_rows from (
    select * from candidates
    where (p_before_at is null or (last_message_at, id) < (p_before_at, p_before_id))
      and (v_query = '' or strpos(lower(concat_ws(' ', display_name, username, last_message)), v_query) > 0)
    order by last_message_at desc, id desc limit 51
  ) t;
  select coalesce(jsonb_agg(value order by ordinal), '[]'::jsonb) into v_result
    from jsonb_array_elements(v_rows) with ordinality as rows(value, ordinal) where ordinal <= 50;
  return jsonb_build_object('conversations', v_result, 'hasMore', jsonb_array_length(v_rows) > 50);
end;
$$;

create or replace function social.conversation_page(
  p_actor uuid, p_before_at timestamptz default null, p_before_id text default null
) returns jsonb language sql stable security definer set search_path = pg_catalog
as $$ select social.conversation_page(p_actor, p_before_at, p_before_id, null, null); $$;

create function social.message_thread_page(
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
      select m.id, m.sender_fursona_id, m.body, m.created_at, f.display_name as sender_name
      from social.message_group_messages m join core.fursonas f on f.id = m.sender_fursona_id
      where m.group_id = p_id and m.created_at > coalesce((select cleared_at from social.message_group_members where group_id = p_id and fursona_id = p_actor), '-infinity'::timestamptz) and (p_before_at is null or (m.created_at, m.id) < (p_before_at, p_before_id))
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
      select m.id, m.sender_fursona_id, m.body, m.created_at
      from social.direct_messages m where m.conversation_id = p_id and m.created_at > coalesce((select cleared_at from social.conversation_reads where conversation_id = p_id and fursona_id = p_actor), '-infinity'::timestamptz)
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

create or replace function social.message_history_page(
  p_actor uuid, p_id uuid, p_group boolean default false,
  p_before_at timestamptz default null, p_before_id uuid default null
) returns jsonb language sql stable security definer set search_path = pg_catalog
as $$
  select social.message_thread_page(p_actor, p_id, p_group, p_before_at, p_before_id, null, null) - 'conversation';
$$;

revoke all on function social.conversation_page(uuid, timestamptz, text, text, text),
  social.message_thread_page(uuid, uuid, boolean, timestamptz, uuid, timestamptz, uuid)
  from public, anon;
grant execute on function social.conversation_page(uuid, timestamptz, text, text, text),
  social.message_thread_page(uuid, uuid, boolean, timestamptz, uuid, timestamptz, uuid)
  to authenticated;
