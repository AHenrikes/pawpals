create table private.message_blocks (
  blocker_account_id uuid not null references core.accounts(id) on delete cascade,
  blocked_account_id uuid not null references core.accounts(id) on delete cascade,
  primary key (blocker_account_id, blocked_account_id),
  check (blocker_account_id <> blocked_account_id)
);

create table private.declined_message_requests (
  recipient_account_id uuid not null references core.accounts(id) on delete cascade,
  sender_account_id uuid not null references core.accounts(id) on delete cascade,
  retry_after timestamptz not null,
  primary key (recipient_account_id, sender_account_id)
);

create table private.message_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_account_id uuid references core.accounts(id) on delete set null,
  conversation_id uuid not null,
  is_group boolean not null,
  details text not null check (char_length(details) between 1 and 500),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index message_blocks_blocked_idx on private.message_blocks(blocked_account_id);
create index declined_message_requests_sender_idx on private.declined_message_requests(sender_account_id);
create index message_reports_reporter_idx on private.message_reports(reporter_account_id);
create unique index message_reports_open_per_member
  on private.message_reports(reporter_account_id, conversation_id, is_group)
  where resolved_at is null;

alter table private.message_blocks enable row level security;
alter table private.declined_message_requests enable row level security;
alter table private.message_reports enable row level security;
revoke all on private.message_blocks, private.declined_message_requests, private.message_reports
  from public, anon, authenticated;

create function private.message_contact_allowed(p_actor uuid, p_peer uuid, p_check_decline boolean)
returns boolean language sql stable set search_path = pg_catalog, core, private
as $$
  select exists (
    select 1 from core.fursonas actor join core.fursonas peer on peer.id = p_peer
    where actor.id = p_actor
      and not exists (
        select 1 from private.message_blocks b
        where (b.blocker_account_id, b.blocked_account_id) in (
          (actor.account_id, peer.account_id), (peer.account_id, actor.account_id)
        )
      )
      and (not p_check_decline or not exists (
        select 1 from private.declined_message_requests d
        where d.recipient_account_id = peer.account_id
          and d.sender_account_id = actor.account_id and d.retry_after > now()
      ))
  );
$$;

create function social.set_direct_message_block(p_actor uuid, p_conversation uuid, p_blocked boolean)
returns void language plpgsql security definer
set search_path = pg_catalog, core, social, private
as $$
declare
  v_actor_account uuid;
  v_peer_account uuid;
begin
  if not core.owns_fursona(p_actor) or p_blocked is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select actor.account_id, peer.account_id into v_actor_account, v_peer_account
  from social.conversations c
  join core.fursonas actor on actor.id = p_actor
  join core.fursonas peer on peer.id = case when c.fursona_a = p_actor then c.fursona_b else c.fursona_a end
  where c.id = p_conversation and p_actor in (c.fursona_a, c.fursona_b)
  for update of c;

  if not found or v_actor_account = v_peer_account then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_blocked then
    insert into private.message_blocks (blocker_account_id, blocked_account_id)
    values (v_actor_account, v_peer_account) on conflict do nothing;
  else
    delete from private.message_blocks
    where blocker_account_id = v_actor_account and blocked_account_id = v_peer_account;
  end if;
end;
$$;

create function social.report_message_conversation(p_actor uuid, p_id uuid, p_group boolean, p_details text)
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
  on conflict (reporter_account_id, conversation_id, is_group) where resolved_at is null do nothing;
end;
$$;

revoke all on function private.message_contact_allowed(uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function social.set_direct_message_block(uuid, uuid, boolean),
  social.report_message_conversation(uuid, uuid, boolean, text) from public, anon;
grant execute on function social.set_direct_message_block(uuid, uuid, boolean),
  social.report_message_conversation(uuid, uuid, boolean, text) to authenticated;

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
  if not private.message_contact_allowed(p_actor, p_peer, true) then
    raise exception 'recipient unavailable' using errcode = '42501';
  end if;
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

create or replace function social.create_message_group(p_actor uuid, p_name text, p_peers uuid[])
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
    if not private.message_contact_allowed(p_actor, v_peer, false)
      or not exists (select 1 from core.fursonas f join core.accounts a on a.id = f.account_id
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

create function private.consume_message_send_limit()
returns void language plpgsql set search_path = pg_catalog, private
as $$
declare v_now timestamptz := clock_timestamp();
begin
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
end;
$$;

revoke all on function private.consume_message_send_limit() from public, anon, authenticated;

create or replace function social.send_direct_message(p_actor uuid, p_conversation uuid, p_body text, p_client_message_id uuid)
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
  perform private.consume_message_send_limit();
  insert into social.direct_messages (id, conversation_id, sender_fursona_id, body, created_at)
  values (coalesce(p_client_message_id, gen_random_uuid()), p_conversation, p_actor, btrim(p_body), clock_timestamp()) returning * into v_message;
  update social.conversations set last_message_at = v_message.created_at where id = p_conversation;
  return jsonb_build_object('id', v_message.id, 'sender_fursona_id', p_actor,
    'body', v_message.body, 'created_at', v_message.created_at);
end;
$$;

create or replace function social.send_message_group_message(p_actor uuid, p_group uuid, p_body text, p_client_message_id uuid)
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
      return jsonb_build_object('id', v_message.id, 'sender_fursona_id', p_actor,
        'sender_name', v_name, 'body', v_message.body, 'created_at', v_message.created_at);
    end if;
  end if;
  if p_body is null or char_length(btrim(p_body)) not between 1 and 4000
  then raise exception 'invalid message' using errcode = '22023'; end if;
  perform private.consume_message_send_limit();
  insert into social.message_group_messages (id, group_id, sender_fursona_id, body, created_at)
  values (coalesce(p_client_message_id, gen_random_uuid()), p_group, p_actor, btrim(p_body), clock_timestamp()) returning * into v_message;
  update social.message_groups set last_message_at = v_message.created_at where id = p_group;
  return jsonb_build_object('id', v_message.id, 'sender_fursona_id', p_actor,
    'sender_name', v_name, 'body', v_message.body, 'created_at', v_message.created_at);
end;
$$;

revoke all on function social.send_direct_message(uuid, uuid, text, uuid),
  social.send_message_group_message(uuid, uuid, text, uuid) from public, anon;
grant execute on function social.send_direct_message(uuid, uuid, text, uuid),
  social.send_message_group_message(uuid, uuid, text, uuid) to authenticated;

-- Existing clients use the same checked implementation.
create or replace function social.send_direct_message(p_actor uuid, p_conversation uuid, p_body text)
returns jsonb language sql security definer set search_path = pg_catalog
as $$ select social.send_direct_message(p_actor, p_conversation, p_body, null); $$;

create or replace function social.send_message_group_message(p_actor uuid, p_group uuid, p_body text)
returns jsonb language sql security definer set search_path = pg_catalog
as $$ select social.send_message_group_message(p_actor, p_group, p_body, null); $$;

create or replace function social.respond_message_request(p_actor uuid, p_conversation uuid, p_accept boolean)
returns void language plpgsql security definer
set search_path = pg_catalog, core, social, private
as $$
declare v_sender uuid;
begin
  if not core.owns_fursona(p_actor) or p_accept is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select c.created_by into v_sender from social.conversations c
  where c.id = p_conversation and p_actor in (c.fursona_a, c.fursona_b)
    and c.created_by <> p_actor and c.accepted_at is null
    and exists (select 1 from social.direct_messages m where m.conversation_id = c.id)
  for update;
  if not found then raise exception 'request unavailable' using errcode = '42501'; end if;

  if p_accept then
    if not private.message_contact_allowed(p_actor, v_sender, false) then
      raise exception 'request unavailable' using errcode = '42501';
    end if;
    update social.conversations set accepted_at = now() where id = p_conversation;
  else
    insert into private.declined_message_requests (recipient_account_id, sender_account_id, retry_after)
    select recipient.account_id, sender.account_id, now() + interval '30 days'
    from core.fursonas recipient cross join core.fursonas sender
    where recipient.id = p_actor and sender.id = v_sender
      and recipient.account_id <> sender.account_id
    on conflict (recipient_account_id, sender_account_id) do update set retry_after = excluded.retry_after;
    delete from social.conversations where id = p_conversation;
  end if;
end;
$$;
