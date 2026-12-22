-- Preferences and inbox state belong to the acting fursona.
create table private.message_preferences (
  actor uuid primary key references core.fursonas(id) on delete cascade,
  direct_messages text not null default 'requests' check (direct_messages in ('requests', 'mutuals', 'off')),
  group_invitations boolean not null default true,
  alerts text not null default 'all' check (alerts in ('all', 'requests', 'off')),
  enter_to_send boolean not null default true,
  show_previews boolean not null default true
);

create table private.message_chat_preferences (
  actor uuid not null references core.fursonas(id) on delete cascade,
  chat_key text not null,
  muted boolean not null default false,
  pinned boolean not null default false,
  marked_unread boolean not null default false,
  primary key (actor, chat_key)
);

create table private.message_group_invitations (
  group_id uuid not null references social.message_groups(id) on delete cascade,
  recipient uuid not null references core.fursonas(id) on delete cascade,
  inviter uuid not null references core.fursonas(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (group_id, recipient)
);
create index message_group_invitations_recipient_idx on private.message_group_invitations (recipient, created_at desc);

alter table private.message_preferences enable row level security;
alter table private.message_chat_preferences enable row level security;
alter table private.message_group_invitations enable row level security;
revoke all on private.message_preferences, private.message_chat_preferences,
  private.message_group_invitations from public, anon, authenticated;

create function private.message_participant(p_actor uuid, p_id uuid, p_group boolean)
returns boolean language sql stable set search_path = ''
as $$
  select case p_group
    when true then exists (select 1 from social.message_group_members where group_id = p_id and fursona_id = p_actor)
    when false then exists (select 1 from social.conversations where id = p_id and p_actor in (fursona_a, fursona_b))
    else false end;
$$;

create function private.message_mutuals(p_actor uuid, p_peer uuid)
returns boolean language sql stable set search_path = ''
as $$
  select exists (select 1 from social.follows where follower_fursona_id = p_actor and followed_fursona_id = p_peer and status = 'accepted')
    and exists (select 1 from social.follows where follower_fursona_id = p_peer and followed_fursona_id = p_actor and status = 'accepted');
$$;

-- Keep existing accepted conversations available when someone changes their request setting.
create or replace function private.message_contact_allowed(p_actor uuid, p_peer uuid, p_check_decline boolean)
returns boolean language sql stable set search_path = ''
as $$
  select exists (
    select 1 from core.fursonas actor join core.fursonas peer on peer.id = p_peer
    left join private.message_preferences settings on settings.actor = p_peer
    where actor.id = p_actor
      and not exists (
        select 1 from private.message_blocks b where (b.blocker_account_id, b.blocked_account_id) in (
          (actor.account_id, peer.account_id), (peer.account_id, actor.account_id)
        )
      )
      and (not p_check_decline or (
        not exists (select 1 from private.declined_message_requests d
          where d.recipient_account_id = peer.account_id and d.sender_account_id = actor.account_id and d.retry_after > now())
        and (
          coalesce(settings.direct_messages, 'requests') = 'requests'
          or (settings.direct_messages = 'mutuals' and private.message_mutuals(p_actor, p_peer))
          or exists (select 1 from social.conversations c
            where c.fursona_a = least(p_actor, p_peer) and c.fursona_b = greatest(p_actor, p_peer) and c.accepted_at is not null)
        )
      ))
  );
$$;

create function social.message_preferences(p_actor uuid, p_changes jsonb default null)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare settings private.message_preferences;
begin
  if not core.owns_fursona(p_actor) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_changes is not null then
    insert into private.message_preferences as p (actor, direct_messages, group_invitations, alerts, enter_to_send, show_previews)
    values (p_actor, coalesce(p_changes->>'direct_messages', 'requests'), coalesce((p_changes->>'group_invitations')::boolean, true),
      coalesce(p_changes->>'alerts', 'all'), coalesce((p_changes->>'enter_to_send')::boolean, true), coalesce((p_changes->>'show_previews')::boolean, true))
    on conflict (actor) do update set
      direct_messages = coalesce(p_changes->>'direct_messages', p.direct_messages),
      group_invitations = coalesce((p_changes->>'group_invitations')::boolean, p.group_invitations),
      alerts = coalesce(p_changes->>'alerts', p.alerts),
      enter_to_send = coalesce((p_changes->>'enter_to_send')::boolean, p.enter_to_send),
      show_previews = coalesce((p_changes->>'show_previews')::boolean, p.show_previews)
    returning * into settings;
  else
    select * into settings from private.message_preferences where actor = p_actor;
  end if;
  return jsonb_build_object('direct_messages', coalesce(settings.direct_messages, 'requests'),
    'group_invitations', coalesce(settings.group_invitations, true), 'alerts', coalesce(settings.alerts, 'all'),
    'enter_to_send', coalesce(settings.enter_to_send, true), 'show_previews', coalesce(settings.show_previews, true));
end;
$$;

create function social.set_message_chat_preferences(p_actor uuid, p_id uuid, p_group boolean, p_changes jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not core.owns_fursona(p_actor) or not private.message_participant(p_actor, p_id, p_group) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into private.message_chat_preferences as p (actor, chat_key, muted, pinned, marked_unread)
  values (p_actor, case when p_group then 'g_' else '' end || p_id::text,
    coalesce((p_changes->>'muted')::boolean, false), coalesce((p_changes->>'pinned')::boolean, false),
    coalesce((p_changes->>'marked_unread')::boolean, false))
  on conflict (actor, chat_key) do update set
    muted = coalesce((p_changes->>'muted')::boolean, p.muted),
    pinned = coalesce((p_changes->>'pinned')::boolean, p.pinned),
    marked_unread = coalesce((p_changes->>'marked_unread')::boolean, p.marked_unread);
  if p_group and p_changes ? 'muted' then
    perform social.set_message_group_muted(p_actor, p_id, (p_changes->>'muted')::boolean);
  end if;
end;
$$;

create function social.manage_message_group_member(p_actor uuid, p_group uuid, p_peer uuid, p_remove boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_owner uuid;
begin
  if not core.owns_fursona(p_actor) or p_actor = p_peer or p_remove is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select created_by into v_owner from social.message_groups where id = p_group for update;
  if v_owner is distinct from p_actor then raise exception 'not allowed' using errcode = '42501'; end if;
  delete from private.message_group_invitations where group_id = p_group and (inviter <> p_actor or created_at < now() - interval '30 days');
  if p_remove then
    delete from social.message_group_members where group_id = p_group and fursona_id = p_peer;
    delete from private.message_group_invitations where group_id = p_group and recipient = p_peer;
    delete from private.message_chat_preferences where actor = p_peer and chat_key = 'g_' || p_group::text;
    return;
  end if;
  if not private.message_mutuals(p_actor, p_peer) or not private.message_contact_allowed(p_actor, p_peer, false)
    or not exists (select 1 from core.fursonas f join core.accounts a on a.id = f.account_id
      left join private.message_preferences p on p.actor = f.id
      where f.id = p_peer and f.status = 'active' and a.status in ('active', 'at_risk') and coalesce(p.group_invitations, true)) then
    raise exception 'recipient unavailable' using errcode = '42501';
  end if;
  if private.message_participant(p_peer, p_group, true) or exists (
    select 1 from private.message_group_invitations where group_id = p_group and recipient = p_peer
  ) then return; end if;
  if (select count(*) from social.message_group_members where group_id = p_group)
    + (select count(*) from private.message_group_invitations where group_id = p_group) >= 21 then
    raise exception 'group is full' using errcode = '22023';
  end if;
  insert into private.message_group_invitations (group_id, recipient, inviter) values (p_group, p_peer, p_actor);
end;
$$;

create function social.respond_message_group_invitation(p_actor uuid, p_group uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_inviter uuid; v_owner uuid;
begin
  if not core.owns_fursona(p_actor) or p_accept is null then raise exception 'not allowed' using errcode = '42501'; end if;
  select created_by into v_owner from social.message_groups where id = p_group for update;
  delete from private.message_group_invitations where group_id = p_group and recipient = p_actor and created_at >= now() - interval '30 days' returning inviter into v_inviter;
  if not found then raise exception 'invitation unavailable' using errcode = '42501'; end if;
  if p_accept then
    if v_owner is distinct from v_inviter or not private.message_contact_allowed(v_inviter, p_actor, false)
      or (select count(*) from social.message_group_members where group_id = p_group) >= 21 then
      raise exception 'invitation unavailable' using errcode = '42501';
    end if;
    -- A new member's visible history starts when they accept.
    insert into social.message_group_members (group_id, fursona_id, cleared_at, read_at)
    values (p_group, p_actor, clock_timestamp(), clock_timestamp()) on conflict do nothing;
  end if;
end;
$$;

revoke all on function private.message_participant(uuid, uuid, boolean), private.message_mutuals(uuid, uuid)
  from public, anon, authenticated;
revoke all on function social.message_preferences(uuid, jsonb),
  social.set_message_chat_preferences(uuid, uuid, boolean, jsonb),
  social.manage_message_group_member(uuid, uuid, uuid, boolean),
  social.respond_message_group_invitation(uuid, uuid, boolean) from public, anon;
grant execute on function social.message_preferences(uuid, jsonb),
  social.set_message_chat_preferences(uuid, uuid, boolean, jsonb),
  social.manage_message_group_member(uuid, uuid, uuid, boolean),
  social.respond_message_group_invitation(uuid, uuid, boolean) to authenticated;

create function social.conversation_page(
  p_actor uuid, p_before_at timestamptz, p_before_id text, p_search text, p_only text, p_view text, p_before_pinned boolean
) returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, core, social, private
as $$
declare
  v_rows jsonb;
  v_result jsonb;
  v_query text := lower(btrim(coalesce(p_search, '')));
  v_account uuid;
  v_alerts text;
  v_invites jsonb := '[]'::jsonb;
  v_only uuid := case when p_only is not null then regexp_replace(p_only, '^g_', '')::uuid end;
begin
  if not core.owns_fursona(p_actor) or
    (p_before_at is null) <> (p_before_id is null) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if char_length(v_query) > 100 then
    raise exception 'search term too long' using errcode = '22023';
  end if;
  if p_view is not null and p_view not in ('all', 'unread', 'requests', 'alerts') then
    raise exception 'invalid inbox filter' using errcode = '22023';
  end if;
  select account_id into v_account from core.fursonas where id = p_actor;
  select alerts into v_alerts from private.message_preferences where actor = p_actor;
  if p_view = 'requests' or (p_view = 'alerts' and coalesce(v_alerts, 'all') <> 'off') then
    select coalesce(jsonb_agg(to_jsonb(invitation) order by invitation.created_at desc), '[]'::jsonb)
    into v_invites from (
      select i.group_id, g.name, f.display_name as inviter_name, i.created_at
      from private.message_group_invitations i join social.message_groups g on g.id = i.group_id and g.created_by = i.inviter
      join core.fursonas f on f.id = i.inviter
      where i.recipient = p_actor and i.created_at >= now() - interval '30 days' and private.message_contact_allowed(i.inviter, p_actor, false)
      order by i.created_at desc limit 50
    ) invitation;
  end if;
  with candidates as (
    select c.id::text as id, c.last_message_at, peer.id as peer_id, peer.username,
      peer.display_name, peer.avatar_url, peer.banner_url,
      case when c.accepted_at is null then
        case when c.created_by = p_actor then 'sent' else 'received' end end as request_state,
      null::integer as member_count, r.read_at as last_read_at, r.read_message_id as last_read_id,
      exists (select 1 from social.direct_messages first_message where first_message.conversation_id = c.id) as request_has_message,
      private.message_contact_allowed(p_actor, peer.id, c.accepted_at is null)
        and peer.status = 'active' and peer_account.status in ('active', 'at_risk') as can_message,
      exists (
        select 1 from private.message_blocks block
        where block.blocker_account_id = v_account and block.blocked_account_id = peer.account_id
      ) as blocked_by_me,
      v_account <> peer.account_id as can_block,
      (select m.body from social.direct_messages m where m.conversation_id = c.id and not exists (select 1 from social.message_hidden h where h.actor = p_actor and h.message_id = m.id and not h.group_chat) and m.created_at > coalesce(r.cleared_at, '-infinity'::timestamptz)
        order by m.created_at desc, m.id desc limit 1) as last_message,
      (select count(*)::integer from social.direct_messages m
        where m.conversation_id = c.id and not exists (select 1 from social.message_hidden h where h.actor = p_actor and h.message_id = m.id and not h.group_chat) and m.created_at > coalesce(r.cleared_at, '-infinity'::timestamptz) and m.sender_fursona_id <> p_actor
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
      (select count(*)::integer from social.message_group_members where group_id = g.id), member.read_at, member.read_message_id,
      false, true, false, false,
      (select m.body from social.message_group_messages m where m.group_id = g.id and not exists (select 1 from social.message_hidden h where h.actor = p_actor and h.message_id = m.id and h.group_chat) and m.created_at > coalesce(member.cleared_at, '-infinity'::timestamptz)
        order by m.created_at desc, m.id desc limit 1),
      (select count(*)::integer from social.message_group_messages m where m.group_id = g.id and not exists (select 1 from social.message_hidden h where h.actor = p_actor and h.message_id = m.id and h.group_chat) and m.created_at > coalesce(member.cleared_at, '-infinity'::timestamptz)
        and m.sender_fursona_id <> p_actor
        and (m.created_at, m.id) > (member.read_at,
          coalesce(member.read_message_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
    from social.message_groups g join social.message_group_members member
      on member.group_id = g.id and member.fursona_id = p_actor
    where p_only is null or (left(p_only, 2) = 'g_' and g.id = v_only)
  ), preferences as (
    select candidates.*, coalesce(p.pinned, false) as pinned_chat,
      coalesce(g.notifications_muted, p.muted, false) as muted,
      coalesce(p.marked_unread, false) as marked_unread,
      (p_view is not null and coalesce(p.pinned, false)) as sort_pin
    from candidates
    left join private.message_chat_preferences p on p.actor = p_actor and p.chat_key = candidates.id
    left join social.message_group_members g on g.fursona_id = p_actor and candidates.id = 'g_' || g.group_id::text
  )
  select coalesce(jsonb_agg(to_jsonb(t) - 'sort_pin' order by t.sort_pin desc, t.last_message_at desc, t.id desc), '[]'::jsonb)
  into v_rows from (
    select * from preferences
    where (p_before_at is null or (sort_pin, last_message_at, id) < (coalesce(p_before_pinned, false), p_before_at, p_before_id))
      and (p_view is null or p_view = 'all'
        or (p_view = 'unread' and (unread_count > 0 or marked_unread))
        or (p_view = 'requests' and request_state = 'received')
        or (p_view = 'alerts' and not muted and coalesce(v_alerts, 'all') <> 'off'
          and (request_state = 'received' or (coalesce(v_alerts, 'all') = 'all' and unread_count > 0))))
      and (v_query = '' or strpos(lower(concat_ws(' ', display_name, username, last_message)), v_query) > 0)
    order by sort_pin desc, last_message_at desc, id desc limit 51
  ) t;
  select coalesce(jsonb_agg(value order by ordinal), '[]'::jsonb) into v_result
    from jsonb_array_elements(v_rows) with ordinality as rows(value, ordinal) where ordinal <= 50;
  return jsonb_build_object('conversations', v_result, 'hasMore', jsonb_array_length(v_rows) > 50, 'groupInvitations', v_invites);
end;
$$;

create or replace function social.conversation_page(
  p_actor uuid, p_before_at timestamptz, p_before_id text, p_search text, p_only text
) returns jsonb language sql stable security definer set search_path = ''
as $$ select social.conversation_page(p_actor, p_before_at, p_before_id, p_search, p_only, null, null); $$;

revoke all on function social.conversation_page(uuid, timestamptz, text, text, text, text, boolean) from public, anon;
grant execute on function social.conversation_page(uuid, timestamptz, text, text, text, text, boolean) to authenticated;

create or replace function social.acknowledge_message(p_actor uuid, p_id uuid, p_group boolean, p_message uuid)
returns void language plpgsql security definer
set search_path = pg_catalog, core, social
as $$
declare v_at timestamptz;
begin
  if not core.owns_fursona(p_actor) then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  if p_group then
    select m.created_at into v_at from social.message_group_messages m
    join social.message_group_members member on member.group_id = m.group_id and member.fursona_id = p_actor
    where m.group_id = p_id and m.id = p_message;
    if not found then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    update social.message_group_members member
    set read_at = v_at, read_message_id = p_message
    where member.group_id = p_id and member.fursona_id = p_actor
      and (member.read_at, coalesce(member.read_message_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid))
        < (v_at, p_message);
  else
    select m.created_at into v_at from social.direct_messages m
    join social.conversations c on c.id = m.conversation_id
    where c.id = p_id and m.id = p_message and p_actor in (c.fursona_a, c.fursona_b);
    if not found then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    insert into social.conversation_reads (conversation_id, fursona_id, read_at, read_message_id)
    values (p_id, p_actor, v_at, p_message)
    on conflict (conversation_id, fursona_id) do update
      set read_at = excluded.read_at, read_message_id = excluded.read_message_id
      where (social.conversation_reads.read_at,
        coalesce(social.conversation_reads.read_message_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid))
        < (excluded.read_at, excluded.read_message_id);
  end if;
  update private.message_chat_preferences set marked_unread = false
  where actor = p_actor and chat_key = case when p_group then 'g_' else '' end || p_id::text;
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
  insert into social.message_groups (name, created_by) values (btrim(p_name), p_actor) returning id into v_id;
  insert into social.message_group_members (group_id, fursona_id) values (v_id, p_actor);
  foreach v_peer in array p_peers loop
    perform social.manage_message_group_member(p_actor, v_id, v_peer, false);
  end loop;
  return v_id;
end;
$$;

create or replace function social.message_group_info(p_actor uuid, p_group uuid)
returns jsonb language plpgsql stable security definer
set search_path to 'pg_catalog', 'core', 'social'
as $$
declare v_result jsonb;
begin
  if not core.owns_fursona(p_actor) or not exists (
    select 1 from social.message_group_members where group_id = p_group and fursona_id = p_actor
  ) then raise exception 'not allowed' using errcode = '42501'; end if;

  select jsonb_build_object(
    'id', g.id,
    'name', g.name,
    'createdAt', g.created_at,
    'createdBy', g.created_by,
    'owner', (select jsonb_build_object(
      'id', owner_f.id, 'username', owner_f.username, 'displayName', owner_f.display_name,
      'avatarUrl', owner_f.avatar_url, 'isCurrentUser', owner_f.id = p_actor
    ) from core.fursonas owner_f where owner_f.id = g.created_by),
    'muted', current_member.notifications_muted,
    'invitations', case when g.created_by = p_actor then coalesce((
      select jsonb_agg(jsonb_build_object('id', f.id, 'displayName', f.display_name) order by i.created_at)
      from private.message_group_invitations i join core.fursonas f on f.id = i.recipient
      where i.group_id = g.id and i.inviter = p_actor and i.created_at >= now() - interval '30 days'
    ), '[]'::jsonb) else '[]'::jsonb end,
    'members', coalesce((select jsonb_agg(jsonb_build_object(
      'id', member_f.id, 'username', member_f.username, 'displayName', member_f.display_name,
      'avatarUrl', member_f.avatar_url, 'isOwner', member_f.id = g.created_by
    ) order by member_f.id)
    from social.message_group_members group_member
    join core.fursonas member_f on member_f.id = group_member.fursona_id
    where group_member.group_id = g.id), '[]'::jsonb)
  ) into v_result
  from social.message_groups g
  join social.message_group_members current_member
    on current_member.group_id = g.id and current_member.fursona_id = p_actor
  where g.id = p_group;

  return v_result;
end;
$$;

create function social.cancel_message_group_invitation(p_actor uuid, p_group uuid, p_peer uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_owner uuid;
begin
  if not core.owns_fursona(p_actor) then raise exception 'not allowed' using errcode = '42501'; end if;
  select created_by into v_owner from social.message_groups where id = p_group for update;
  if v_owner is distinct from p_actor then raise exception 'not allowed' using errcode = '42501'; end if;
  delete from private.message_group_invitations where group_id = p_group and recipient = p_peer;
end;
$$;
revoke all on function social.cancel_message_group_invitation(uuid, uuid, uuid) from public, anon;
grant execute on function social.cancel_message_group_invitation(uuid, uuid, uuid) to authenticated;
