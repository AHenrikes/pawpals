-- Additive improvements; do not rewrite previously applied migration history.

-- Server-stamped presence, visible only to mutual followers and the owner.
drop policy if exists "Authenticated members can read message presence" on realtime.messages;
drop policy if exists "Authenticated members can publish message presence" on realtime.messages;
create table private.member_presence (
  fursona_id uuid primary key references core.fursonas(id) on delete cascade,
  seen_at timestamptz not null default now()
);
alter table private.member_presence enable row level security;
revoke all on private.member_presence from public, anon, authenticated;

create function social.sync_member_presence(p_actor uuid, p_online boolean default true)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, core, social, private
as $$
declare v_result jsonb;
begin
  if not core.owns_fursona(p_actor) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_online then
    insert into private.member_presence(fursona_id, seen_at) values (p_actor, now())
    on conflict (fursona_id) do update set seen_at = excluded.seen_at
      where private.member_presence.seen_at < now() - interval '30 seconds';
  else
    delete from private.member_presence where fursona_id = p_actor;
  end if;
  select coalesce(jsonb_agg(p.fursona_id), '[]'::jsonb) into v_result
  from private.member_presence p
  join core.fursonas f on f.id = p.fursona_id
  join core.accounts a on a.id = f.account_id
  where p.seen_at > now() - interval '150 seconds'
    and f.status = 'active' and a.status in ('active', 'at_risk')
    and (p.fursona_id = p_actor or (
      exists (select 1 from social.follows where follower_fursona_id = p_actor
        and followed_fursona_id = p.fursona_id and status = 'accepted')
      and exists (select 1 from social.follows where followed_fursona_id = p_actor
        and follower_fursona_id = p.fursona_id and status = 'accepted')
    ));
  return v_result;
end;
$$;

-- Keyset pagination, using (timestamp, id) so equal timestamps cannot skip rows.
create function social.message_history_page(
  p_actor uuid, p_id uuid, p_group boolean default false,
  p_before_at timestamptz default null, p_before_id uuid default null
) returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, core, social
as $$
declare v_rows jsonb; v_result jsonb;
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
      where m.group_id = p_id and (p_before_at is null or (m.created_at, m.id) < (p_before_at, p_before_id))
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
      from social.direct_messages m where m.conversation_id = p_id
        and (p_before_at is null or (m.created_at, m.id) < (p_before_at, p_before_id))
      order by m.created_at desc, m.id desc limit 101
    ) t;
  end if;
  select coalesce(jsonb_agg(value order by ordinal desc), '[]'::jsonb) into v_result
    from jsonb_array_elements(v_rows) with ordinality as rows(value, ordinal) where ordinal <= 100;
  return jsonb_build_object('messages', v_result, 'hasMore', jsonb_array_length(v_rows) > 100);
end;
$$;

create index conversations_a_recent_idx on social.conversations(fursona_a, last_message_at desc, id desc);
create index conversations_b_recent_idx on social.conversations(fursona_b, last_message_at desc, id desc);
create index message_group_members_fursona_idx on social.message_group_members(fursona_id, group_id);

create function social.conversation_page(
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
      (select m.body from social.direct_messages m where m.conversation_id = c.id
        order by m.created_at desc, m.id desc limit 1) as last_message,
      (select count(*)::integer from social.direct_messages m
        where m.conversation_id = c.id and m.sender_fursona_id <> p_actor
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
      (select m.body from social.message_group_messages m where m.group_id = g.id
        order by m.created_at desc, m.id desc limit 1),
      (select count(*)::integer from social.message_group_messages m where m.group_id = g.id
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

-- Compute the intersection in SQL, not from the first page of two lists.
create function social.mutual_friends_page(p_actor uuid, p_peer uuid, p_after uuid default null)
returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, core, social
as $$
declare v_rows jsonb; v_result jsonb;
begin
  if not core.owns_fursona(p_actor) then raise exception 'not allowed' using errcode = '42501'; end if;
  if not exists (select 1 from core.fursonas f join core.accounts a on a.id = f.account_id
    where f.id = p_peer and f.status = 'active' and a.status in ('active', 'at_risk')) then
    return jsonb_build_object('items', '[]'::jsonb, 'hasMore', false);
  end if;
  select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]'::jsonb) into v_rows
  from (
    select f.id, f.username, f.display_name as "displayName", f.avatar_url as "avatarUrl"
    from social.follows mine join social.follows theirs on theirs.followed_fursona_id = mine.followed_fursona_id
    join core.fursonas f on f.id = mine.followed_fursona_id
    join core.accounts a on a.id = f.account_id
    where mine.follower_fursona_id = p_actor and theirs.follower_fursona_id = p_peer
      and mine.status = 'accepted' and theirs.status = 'accepted'
      and f.status = 'active' and a.status in ('active', 'at_risk')
      and (p_after is null or f.id > p_after)
    order by f.id limit 21
  ) t;
  select coalesce(jsonb_agg(value order by ordinal), '[]'::jsonb) into v_result
    from jsonb_array_elements(v_rows) with ordinality as rows(value, ordinal) where ordinal <= 20;
  return jsonb_build_object('items', v_result, 'hasMore', jsonb_array_length(v_rows) > 20);
end;
$$;

revoke all on function social.sync_member_presence(uuid, boolean),
  social.message_history_page(uuid, uuid, boolean, timestamptz, uuid),
  social.conversation_page(uuid, timestamptz, text), social.mutual_friends_page(uuid, uuid, uuid) from public, anon;
grant execute on function social.sync_member_presence(uuid, boolean),
  social.message_history_page(uuid, uuid, boolean, timestamptz, uuid),
  social.conversation_page(uuid, timestamptz, text), social.mutual_friends_page(uuid, uuid, uuid) to authenticated;

-- Bound raw Storage writes too; client-side limits alone can be bypassed.
create table private.profile_upload_windows (
  account_id uuid primary key references core.accounts(id) on delete cascade,
  started_at timestamptz not null,
  uploads integer not null
);
alter table private.profile_upload_windows enable row level security;
revoke all on private.profile_upload_windows from public, anon, authenticated;

create function private.enforce_profile_upload_budget()
returns trigger language plpgsql security definer
set search_path = pg_catalog, core, private, storage
as $$
declare v_account uuid; v_now timestamptz := clock_timestamp();
begin
  if new.bucket_id not in ('fursona-avatars', 'fursona-banners') or auth.uid() is null then return new; end if;
  if tg_op = 'UPDATE' then
    if new.bucket_id = old.bucket_id and new.name = old.name then return new; end if;
  end if;
  select account_id into v_account from core.fursonas
    where id::text = split_part(new.name, '/', 1) and core.owns_fursona(id);
  if v_account is null then raise exception 'not allowed' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_account::text, 0));
  if (select count(*) from storage.objects o join core.fursonas f
    on f.id::text = split_part(o.name, '/', 1)
    where f.account_id = v_account and o.bucket_id in ('fursona-avatars', 'fursona-banners')) >= 64 then
    raise exception 'Profile media storage limit reached. Remove unused uploads first.' using errcode = '54000';
  end if;
  insert into private.profile_upload_windows values (v_account, v_now, 1)
  on conflict (account_id) do update set
    started_at = case when profile_upload_windows.started_at < v_now - interval '1 minute' then v_now else profile_upload_windows.started_at end,
    uploads = case when profile_upload_windows.started_at < v_now - interval '1 minute' then 1 else profile_upload_windows.uploads + 1 end
    where profile_upload_windows.started_at < v_now - interval '1 minute' or profile_upload_windows.uploads < 10;
  if not found then raise exception 'Too many image uploads. Try again in a minute.' using errcode = 'PT429'; end if;
  return new;
end;
$$;
revoke all on function private.enforce_profile_upload_budget() from public, anon, authenticated;
create trigger profile_upload_budget before insert or update of bucket_id, name on storage.objects
for each row execute function private.enforce_profile_upload_budget();
