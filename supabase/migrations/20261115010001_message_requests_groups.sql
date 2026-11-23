-- Direct messages may be requested once; the recipient must accept before replying.
alter table social.conversations add column accepted_at timestamptz;
update social.conversations set accepted_at = created_at;

create or replace function social.open_conversation(p_actor uuid, p_peer uuid)
returns uuid language plpgsql security definer
set search_path to 'pg_catalog', 'core', 'social', 'extensions'
as $$
declare v_id uuid; v_mutual boolean;
begin
  if not core.owns_fursona(p_actor) or p_actor = p_peer then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not exists (
    select 1 from core.fursonas f join core.accounts a on a.id = f.account_id
    where f.id = p_peer and f.status = 'active' and a.status in ('active', 'at_risk')
  ) then raise exception 'recipient unavailable' using errcode = '42501'; end if;
  select exists(select 1 from social.follows f where f.follower_fursona_id = p_actor
      and f.followed_fursona_id = p_peer and f.status = 'accepted')
    and exists(select 1 from social.follows f where f.follower_fursona_id = p_peer
      and f.followed_fursona_id = p_actor and f.status = 'accepted') into v_mutual;
  insert into social.conversations (fursona_a, fursona_b, created_by, accepted_at)
  values (least(p_actor, p_peer), greatest(p_actor, p_peer), p_actor,
    case when v_mutual then now() else null end)
  on conflict (fursona_a, fursona_b) do update
    set accepted_at = case when v_mutual then coalesce(social.conversations.accepted_at, now())
      else social.conversations.accepted_at end,
      created_by = case when social.conversations.accepted_at is null and not exists (
        select 1 from social.direct_messages m where m.conversation_id = social.conversations.id)
        then p_actor else social.conversations.created_by end
  returning id into v_id;
  return v_id;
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
      (select m.body from social.direct_messages m where m.conversation_id = c.id
        order by m.created_at desc, m.id desc limit 1) as last_message,
      (select count(*)::integer from social.direct_messages m
        where m.conversation_id = c.id and m.sender_fursona_id <> p_actor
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

create or replace function social.send_direct_message(p_actor uuid, p_conversation uuid, p_body text)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog', 'core', 'social', 'private'
as $$
declare v_peer uuid; v_creator uuid; v_accepted timestamptz;
  v_message social.direct_messages%rowtype; v_now timestamptz := clock_timestamp();
begin
  if not core.owns_fursona(p_actor) then raise exception 'not allowed' using errcode = '42501'; end if;
  select case when c.fursona_a = p_actor then c.fursona_b else c.fursona_a end,
    c.created_by, c.accepted_at into v_peer, v_creator, v_accepted
  from social.conversations c where c.id = p_conversation
    and p_actor in (c.fursona_a, c.fursona_b);
  if v_peer is null or (v_accepted is null and (v_creator <> p_actor or exists (
    select 1 from social.direct_messages m where m.conversation_id = p_conversation)))
  then raise exception 'request must be accepted before replying' using errcode = '42501'; end if;
  if not exists (select 1 from core.fursonas f join core.accounts a on a.id = f.account_id
    where f.id = v_peer and f.status = 'active' and a.status in ('active', 'at_risk'))
  then raise exception 'recipient unavailable' using errcode = '42501'; end if;
  if p_body is null or char_length(btrim(p_body)) not between 1 and 4000 then
    raise exception 'message must be 1 to 4000 characters' using errcode = '22023'; end if;
  insert into private.direct_message_limits (user_id, window_started_at, request_count)
  values (auth.uid(), v_now, 1)
  on conflict (user_id) do update
    set window_started_at = case when private.direct_message_limits.window_started_at <= v_now - interval '1 minute'
      then v_now else private.direct_message_limits.window_started_at end,
      request_count = case when private.direct_message_limits.window_started_at <= v_now - interval '1 minute'
      then 1 else private.direct_message_limits.request_count + 1 end
    where private.direct_message_limits.window_started_at <= v_now - interval '1 minute'
      or private.direct_message_limits.request_count < 30;
  if not found then raise exception 'message rate limit exceeded' using errcode = 'PT429'; end if;
  insert into social.direct_messages (conversation_id, sender_fursona_id, body)
  values (p_conversation, p_actor, btrim(p_body)) returning * into v_message;
  update social.conversations set last_message_at = v_message.created_at where id = p_conversation;
  return jsonb_build_object('id', v_message.id, 'sender_fursona_id', p_actor,
    'body', v_message.body, 'created_at', v_message.created_at);
end;
$$;

create function social.respond_message_request(p_actor uuid, p_conversation uuid, p_accept boolean)
returns void language plpgsql security definer
set search_path to 'pg_catalog', 'core', 'social'
as $$
begin
  if not core.owns_fursona(p_actor) or not exists (
    select 1 from social.conversations c where c.id = p_conversation
      and p_actor in (c.fursona_a, c.fursona_b) and c.created_by <> p_actor
      and c.accepted_at is null and exists (
        select 1 from social.direct_messages m where m.conversation_id = c.id))
  then raise exception 'request unavailable' using errcode = '42501'; end if;
  if p_accept then update social.conversations set accepted_at = now() where id = p_conversation;
  else delete from social.conversations where id = p_conversation; end if;
end;
$$;

-- Group membership is fixed at creation. All access is through membership-checked RPCs.
create table social.message_groups (
  id uuid primary key default extensions.gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  created_by uuid not null references core.fursonas(id) on delete cascade,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);
create table social.message_group_members (
  group_id uuid not null references social.message_groups(id) on delete cascade,
  fursona_id uuid not null references core.fursonas(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (group_id, fursona_id)
);
create table social.message_group_messages (
  id uuid primary key default extensions.gen_random_uuid(),
  group_id uuid not null references social.message_groups(id) on delete cascade,
  sender_fursona_id uuid not null references core.fursonas(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index message_group_messages_history_idx on social.message_group_messages (group_id, created_at desc, id desc);
alter table social.message_groups enable row level security;
alter table social.message_group_members enable row level security;
alter table social.message_group_messages enable row level security;
revoke all on social.message_groups, social.message_group_members, social.message_group_messages from public, anon, authenticated;

create function social.create_message_group(p_actor uuid, p_name text, p_peers uuid[])
returns uuid language plpgsql security definer
set search_path to 'pg_catalog', 'core', 'social', 'extensions'
as $$
declare v_id uuid; v_peer uuid;
begin
  if not core.owns_fursona(p_actor) or p_name is null or char_length(btrim(p_name)) not between 1 and 80
    or p_peers is null or cardinality(p_peers) not between 2 and 20
    or (select count(distinct peer) from unnest(p_peers) peer) <> cardinality(p_peers)
    or p_actor = any(p_peers)
  then raise exception 'invalid group' using errcode = '22023'; end if;
  foreach v_peer in array p_peers loop
    if not exists (select 1 from core.fursonas f join core.accounts a on a.id = f.account_id
      where f.id = v_peer and f.status = 'active' and a.status in ('active', 'at_risk'))
      or not exists (select 1 from social.follows f where f.follower_fursona_id = p_actor
        and f.followed_fursona_id = v_peer and f.status = 'accepted')
      or not exists (select 1 from social.follows f where f.follower_fursona_id = v_peer
        and f.followed_fursona_id = p_actor and f.status = 'accepted')
    then raise exception 'group members must be mutuals' using errcode = '42501'; end if;
  end loop;
  insert into social.message_groups (name, created_by) values (btrim(p_name), p_actor) returning id into v_id;
  insert into social.message_group_members (group_id, fursona_id)
  select v_id, id from (select p_actor as id union select unnest(p_peers)) members;
  return v_id;
end;
$$;

create function social.list_message_groups(p_actor uuid)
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
      (select m.body from social.message_group_messages m where m.group_id = g.id
        order by m.created_at desc, m.id desc limit 1) as last_message,
      (select count(*)::integer from social.message_group_messages m where m.group_id = g.id
        and m.sender_fursona_id <> p_actor and m.created_at > member.read_at) as unread_count
    from social.message_groups g join social.message_group_members member
      on member.group_id = g.id and member.fursona_id = p_actor
    order by g.last_message_at desc limit 100
  ) t;
  return v_result;
end;
$$;

create function social.list_message_group_messages(p_actor uuid, p_group uuid)
returns jsonb language plpgsql stable security definer
set search_path to 'pg_catalog', 'core', 'social'
as $$
declare v_result jsonb;
begin
  if not core.owns_fursona(p_actor) or not exists (select 1 from social.message_group_members
    where group_id = p_group and fursona_id = p_actor)
  then raise exception 'not allowed' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at, t.id), '[]'::jsonb)
    into v_result from (select m.id, m.sender_fursona_id, m.body, m.created_at,
      f.display_name as sender_name from social.message_group_messages m
      join core.fursonas f on f.id = m.sender_fursona_id
      where m.group_id = p_group order by m.created_at desc, m.id desc limit 100) t;
  return v_result;
end;
$$;

create function social.send_message_group_message(p_actor uuid, p_group uuid, p_body text)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog', 'core', 'social', 'private'
as $$
declare v_message social.message_group_messages%rowtype; v_now timestamptz := clock_timestamp();
  v_name text;
begin
  if not core.owns_fursona(p_actor) or not exists (select 1 from social.message_group_members
    where group_id = p_group and fursona_id = p_actor)
  then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_body is null or char_length(btrim(p_body)) not between 1 and 4000
  then raise exception 'invalid message' using errcode = '22023'; end if;
  insert into private.direct_message_limits (user_id, window_started_at, request_count)
  values (auth.uid(), v_now, 1)
  on conflict (user_id) do update
    set window_started_at = case when private.direct_message_limits.window_started_at <= v_now - interval '1 minute'
      then v_now else private.direct_message_limits.window_started_at end,
      request_count = case when private.direct_message_limits.window_started_at <= v_now - interval '1 minute'
      then 1 else private.direct_message_limits.request_count + 1 end
    where private.direct_message_limits.window_started_at <= v_now - interval '1 minute'
      or private.direct_message_limits.request_count < 30;
  if not found then raise exception 'message rate limit exceeded' using errcode = 'PT429'; end if;
  insert into social.message_group_messages (group_id, sender_fursona_id, body)
  values (p_group, p_actor, btrim(p_body)) returning * into v_message;
  update social.message_groups set last_message_at = v_message.created_at where id = p_group;
  select display_name into v_name from core.fursonas where id = p_actor;
  return jsonb_build_object('id', v_message.id, 'sender_fursona_id', p_actor,
    'sender_name', v_name, 'body', v_message.body, 'created_at', v_message.created_at);
end;
$$;

create function social.mark_message_group_read(p_actor uuid, p_group uuid)
returns void language plpgsql security definer
set search_path to 'pg_catalog', 'core', 'social'
as $$
begin
  if not core.owns_fursona(p_actor) then raise exception 'not allowed' using errcode = '42501'; end if;
  update social.message_group_members set read_at = now() where group_id = p_group and fursona_id = p_actor;
  if not found then raise exception 'not allowed' using errcode = '42501'; end if;
end;
$$;

revoke all on function social.respond_message_request(uuid, uuid, boolean),
  social.create_message_group(uuid, text, uuid[]), social.list_message_groups(uuid),
  social.list_message_group_messages(uuid, uuid), social.send_message_group_message(uuid, uuid, text),
  social.mark_message_group_read(uuid, uuid) from public, anon;
grant execute on function social.respond_message_request(uuid, uuid, boolean),
  social.create_message_group(uuid, text, uuid[]), social.list_message_groups(uuid),
  social.list_message_group_messages(uuid, uuid), social.send_message_group_message(uuid, uuid, text),
  social.mark_message_group_read(uuid, uuid) to authenticated;
