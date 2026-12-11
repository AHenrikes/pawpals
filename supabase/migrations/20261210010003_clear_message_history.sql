-- Clearing hides history only for the acting persona; other members keep it.
alter table social.conversation_reads add column cleared_at timestamptz;
alter table social.message_group_members add column cleared_at timestamptz;

create function social.clear_message_history(p_actor uuid, p_id uuid, p_group boolean default false)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, core, social
as $$
declare v_cutoff timestamptz := clock_timestamp();
begin
  if not core.owns_fursona(p_actor) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_group then
    update social.message_group_members set cleared_at = greatest(cleared_at, v_cutoff), read_at = greatest(read_at, v_cutoff)
      where group_id = p_id and fursona_id = p_actor returning cleared_at into v_cutoff;
    if not found then raise exception 'not allowed' using errcode = '42501'; end if;
  else
    if not exists (select 1 from social.conversations where id = p_id and p_actor in (fursona_a, fursona_b)) then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    insert into social.conversation_reads (conversation_id, fursona_id, read_at, cleared_at)
    values (p_id, p_actor, v_cutoff, v_cutoff)
    on conflict (conversation_id, fursona_id) do update set read_at = greatest(social.conversation_reads.read_at, excluded.read_at), cleared_at = greatest(social.conversation_reads.cleared_at, excluded.cleared_at)
    returning cleared_at into v_cutoff;
  end if;
  return jsonb_build_object('clearedAt', v_cutoff);
end;
$$;
revoke all on function social.clear_message_history(uuid, uuid, boolean) from public, anon;
grant execute on function social.clear_message_history(uuid, uuid, boolean) to authenticated;

create or replace function social.message_history_page(
  p_actor uuid, p_id uuid, p_group boolean default false,
  p_before_at timestamptz default null, p_before_id uuid default null
) returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, core, social
as $$
declare v_rows jsonb; v_result jsonb; v_cleared_at timestamptz;
begin
  if not core.owns_fursona(p_actor) or
    (p_before_at is null) <> (p_before_id is null) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_group then
    if not exists (select 1 from social.message_group_members
      where group_id = p_id and fursona_id = p_actor) then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc, t.id desc), '[]'::jsonb)
    into v_rows from (
      select m.id, m.sender_fursona_id, m.body, m.created_at, f.display_name as sender_name
      from social.message_group_messages m join core.fursonas f on f.id = m.sender_fursona_id
      where m.group_id = p_id and m.created_at > coalesce((select cleared_at from social.message_group_members where group_id = p_id and fursona_id = p_actor), '-infinity'::timestamptz) and (p_before_at is null or (m.created_at, m.id) < (p_before_at, p_before_id))
      order by m.created_at desc, m.id desc limit 101
    ) t;
  else
    if not exists (select 1 from social.conversations
      where id = p_id and p_actor in (fursona_a, fursona_b)) then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc, t.id desc), '[]'::jsonb)
    into v_rows from (
      select m.id, m.sender_fursona_id, m.body, m.created_at
      from social.direct_messages m where m.conversation_id = p_id and m.created_at > coalesce((select cleared_at from social.conversation_reads where conversation_id = p_id and fursona_id = p_actor), '-infinity'::timestamptz)
        and (p_before_at is null or (m.created_at, m.id) < (p_before_at, p_before_id))
      order by m.created_at desc, m.id desc limit 101
    ) t;
  end if;
  select coalesce(jsonb_agg(value order by ordinal desc), '[]'::jsonb) into v_result
    from jsonb_array_elements(v_rows) with ordinality as rows(value, ordinal) where ordinal <= 100;
  if p_group then
    select cleared_at into v_cleared_at from social.message_group_members where group_id = p_id and fursona_id = p_actor;
  else
    select cleared_at into v_cleared_at from social.conversation_reads where conversation_id = p_id and fursona_id = p_actor;
  end if;
  return jsonb_build_object('messages', v_result, 'hasMore', jsonb_array_length(v_rows) > 100, 'clearedAt', v_cleared_at);
end;
$$;

create or replace function social.conversation_page(
  p_actor uuid, p_before_at timestamptz default null, p_before_id text default null
) returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, core, social
as $$
declare v_rows jsonb; v_result jsonb;
begin
  if not core.owns_fursona(p_actor) or
    (p_before_at is null) <> (p_before_id is null) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  with candidates as (
    select c.id::text as id, c.last_message_at, peer.id as peer_id, peer.username,
      peer.display_name, peer.avatar_url, peer.banner_url,
      case when c.accepted_at is null then
        case when c.created_by = p_actor then 'sent' else 'received' end end as request_state,
      null::integer as member_count,
      (select m.body from social.direct_messages m where m.conversation_id = c.id and m.created_at > coalesce((select cleared_at from social.conversation_reads where conversation_id = c.id and fursona_id = p_actor), '-infinity'::timestamptz)
        order by m.created_at desc, m.id desc limit 1) as last_message,
      (select count(*)::integer from social.direct_messages m
        where m.conversation_id = c.id and m.created_at > coalesce((select cleared_at from social.conversation_reads where conversation_id = c.id and fursona_id = p_actor), '-infinity'::timestamptz) and m.sender_fursona_id <> p_actor
          and m.created_at > coalesce(r.read_at, '-infinity'::timestamptz)) as unread_count
    from social.conversations c
    join core.fursonas peer on peer.id = case when c.fursona_a = p_actor then c.fursona_b else c.fursona_a end
    left join social.conversation_reads r on r.conversation_id = c.id and r.fursona_id = p_actor
    where p_actor in (c.fursona_a, c.fursona_b)
      and (c.created_by = p_actor or exists (select 1 from social.direct_messages m where m.conversation_id = c.id))
    union all
    select 'g_' || g.id::text, g.last_message_at, null::uuid, null::text,
      g.name, null::text, null::text, null::text,
      (select count(*)::integer from social.message_group_members where group_id = g.id),
      (select m.body from social.message_group_messages m where m.group_id = g.id and m.created_at > coalesce((select cleared_at from social.message_group_members where group_id = g.id and fursona_id = p_actor), '-infinity'::timestamptz)
        order by m.created_at desc, m.id desc limit 1),
      (select count(*)::integer from social.message_group_messages m where m.group_id = g.id and m.created_at > coalesce((select cleared_at from social.message_group_members where group_id = g.id and fursona_id = p_actor), '-infinity'::timestamptz)
        and m.sender_fursona_id <> p_actor and m.created_at > member.read_at)
    from social.message_groups g join social.message_group_members member
      on member.group_id = g.id and member.fursona_id = p_actor
  )
  select coalesce(jsonb_agg(to_jsonb(t) order by t.last_message_at desc, t.id desc), '[]'::jsonb)
  into v_rows from (
    select * from candidates where p_before_at is null or (last_message_at, id) < (p_before_at, p_before_id)
    order by last_message_at desc, id desc limit 51
  ) t;
  select coalesce(jsonb_agg(value order by ordinal), '[]'::jsonb) into v_result
    from jsonb_array_elements(v_rows) with ordinality as rows(value, ordinal) where ordinal <= 50;
  return jsonb_build_object('conversations', v_result, 'hasMore', jsonb_array_length(v_rows) > 50);
end;
$$;

create or replace function social.list_conversations(p_actor uuid)
returns jsonb language plpgsql stable security definer
set search_path to 'pg_catalog', 'core', 'social'
as $$
declare v_result jsonb;
begin
  if not core.owns_fursona(p_actor) then raise exception 'not allowed' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(t) order by t.last_message_at desc), '[]'::jsonb)
  into v_result from (
    select c.id, c.last_message_at, peer.id as peer_id, peer.username,
      peer.display_name, peer.avatar_url,
      case when c.accepted_at is null then
        case when c.created_by = p_actor then 'sent' else 'received' end
        else null end as request_state,
      (select m.body from social.direct_messages m where m.conversation_id = c.id and m.created_at > coalesce((select cleared_at from social.conversation_reads where conversation_id = c.id and fursona_id = p_actor), '-infinity'::timestamptz)
        order by m.created_at desc, m.id desc limit 1) as last_message,
      (select count(*)::integer from social.direct_messages m
        where m.conversation_id = c.id and m.created_at > coalesce((select cleared_at from social.conversation_reads where conversation_id = c.id and fursona_id = p_actor), '-infinity'::timestamptz) and m.sender_fursona_id <> p_actor
          and m.created_at > coalesce(r.read_at, '-infinity'::timestamptz)) as unread_count
    from social.conversations c
    join core.fursonas peer on peer.id = case when c.fursona_a = p_actor then c.fursona_b else c.fursona_a end
    left join social.conversation_reads r on r.conversation_id = c.id and r.fursona_id = p_actor
    where (c.fursona_a = p_actor or c.fursona_b = p_actor)
      and (c.created_by = p_actor or exists (
        select 1 from social.direct_messages first_message where first_message.conversation_id = c.id))
    order by c.last_message_at desc limit 100
  ) t;
  return v_result;
end;
$$;

create or replace function social.list_message_groups(p_actor uuid)
returns jsonb language plpgsql stable security definer
set search_path to 'pg_catalog', 'core', 'social'
as $$
declare v_result jsonb;
begin
  if not core.owns_fursona(p_actor) then raise exception 'not allowed' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(t) order by t.last_message_at desc), '[]'::jsonb)
  into v_result from (
    select 'g_' || g.id::text as id, g.name as display_name, g.last_message_at,
      (select count(*)::integer from social.message_group_members m where m.group_id = g.id) as member_count,
      (select m.body from social.message_group_messages m where m.group_id = g.id and m.created_at > coalesce((select cleared_at from social.message_group_members where group_id = g.id and fursona_id = p_actor), '-infinity'::timestamptz)
        order by m.created_at desc, m.id desc limit 1) as last_message,
      (select count(*)::integer from social.message_group_messages m where m.group_id = g.id and m.created_at > coalesce((select cleared_at from social.message_group_members where group_id = g.id and fursona_id = p_actor), '-infinity'::timestamptz)
        and m.sender_fursona_id <> p_actor and m.created_at > member.read_at) as unread_count
    from social.message_groups g join social.message_group_members member
      on member.group_id = g.id and member.fursona_id = p_actor
    order by g.last_message_at desc limit 100
  ) t;
  return v_result;
end;
$$;

-- Keep legacy readers consistent with the paginated API.
create or replace function social.list_direct_messages(p_actor uuid, p_conversation uuid)
returns jsonb language sql stable security definer set search_path = pg_catalog
as $$ select social.message_history_page(p_actor, p_conversation, false)->'messages'; $$;
create or replace function social.list_message_group_messages(p_actor uuid, p_group uuid)
returns jsonb language sql stable security definer set search_path = pg_catalog
as $$ select social.message_history_page(p_actor, p_group, true)->'messages'; $$;
