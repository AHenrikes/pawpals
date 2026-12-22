create table private.message_push_devices (
  endpoint text primary key check (char_length(endpoint) between 20 and 2048),
  actor uuid not null references core.fursonas(id) on delete cascade,
  p256dh text not null check (char_length(p256dh) between 85 and 90),
  auth_key text not null check (char_length(auth_key) between 20 and 24),
  updated_at timestamptz not null default now()
);
create index message_push_devices_actor_idx on private.message_push_devices(actor);

create table private.message_push_queue (
  id bigint generated always as identity primary key,
  endpoint text not null references private.message_push_devices(endpoint) on delete cascade,
  actor uuid not null references core.fursonas(id) on delete cascade,
  chat_id uuid not null,
  is_group boolean not null,
  kind text not null check (kind in ('message', 'request', 'invite')),
  created_at timestamptz not null default now(),
  available_at timestamptz not null default now(),
  attempts integer not null default 0
);
create index message_push_queue_available_idx on private.message_push_queue(available_at, id);
alter table private.message_push_devices enable row level security;
alter table private.message_push_queue enable row level security;
revoke all on private.message_push_devices, private.message_push_queue from public, anon, authenticated;

create function social.save_message_push_device(p_actor uuid, p_endpoint text, p_p256dh text, p_auth_key text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_account uuid;
begin
  if not core.owns_fursona(p_actor) then raise exception 'not allowed' using errcode = '42501'; end if;
  select a.id into v_account from core.fursonas f join core.accounts a on a.id = f.account_id where f.id = p_actor for update of a;
  if p_p256dh is null and p_auth_key is null then
    delete from private.message_push_devices d using core.fursonas f
    where d.endpoint = p_endpoint and d.actor = f.id and f.account_id = v_account;
    return;
  end if;
  -- Replace registrations for this browser. Queued rows retain the intended actor,
  -- so a registration for a different login cannot receive an earlier alert.
  insert into private.message_push_devices (endpoint, actor, p256dh, auth_key)
  values (p_endpoint, p_actor, p_p256dh, p_auth_key)
  on conflict (endpoint) do update set actor = excluded.actor, p256dh = excluded.p256dh,
    auth_key = excluded.auth_key, updated_at = clock_timestamp();
  delete from private.message_push_devices where endpoint in (
    select d.endpoint from private.message_push_devices d join core.fursonas f on f.id = d.actor
    where f.account_id = v_account order by d.updated_at desc, d.endpoint offset 8
  );
end;
$$;

create function private.enqueue_message_push()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_table_name = 'direct_messages' then
    insert into private.message_push_queue (endpoint, actor, chat_id, is_group, kind)
    select d.endpoint, d.actor, c.id, false, case when c.accepted_at is null then 'request' else 'message' end
    from social.conversations c join private.message_push_devices d
      on d.actor = case when c.fursona_a = new.sender_fursona_id then c.fursona_b else c.fursona_a end
    left join private.message_preferences p on p.actor = d.actor
    left join private.message_chat_preferences chat on chat.actor = d.actor and chat.chat_key = c.id::text
    where c.id = new.conversation_id and not coalesce(chat.muted, false)
      and (coalesce(p.alerts, 'all') = 'all' or (p.alerts = 'requests' and c.accepted_at is null));
  elsif tg_table_name = 'message_group_messages' then
    insert into private.message_push_queue (endpoint, actor, chat_id, is_group, kind)
    select d.endpoint, d.actor, m.group_id, true, 'message'
    from social.message_group_members m join private.message_push_devices d on d.actor = m.fursona_id
    left join private.message_preferences p on p.actor = d.actor
    where m.group_id = new.group_id and m.fursona_id <> new.sender_fursona_id
      and not m.notifications_muted and coalesce(p.alerts, 'all') = 'all';
  else
    insert into private.message_push_queue (endpoint, actor, chat_id, is_group, kind)
    select d.endpoint, d.actor, new.group_id, true, 'invite'
    from private.message_push_devices d left join private.message_preferences p on p.actor = d.actor
    where d.actor = new.recipient and coalesce(p.alerts, 'all') <> 'off';
  end if;
  return new;
end;
$$;
create trigger enqueue_direct_message_push after insert on social.direct_messages
  for each row execute function private.enqueue_message_push();
create trigger enqueue_group_message_push after insert on social.message_group_messages
  for each row execute function private.enqueue_message_push();
create trigger enqueue_group_invite_push after insert on private.message_group_invitations
  for each row execute function private.enqueue_message_push();

create function social.claim_message_push()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_result jsonb;
begin
  delete from private.message_push_queue where created_at < now() - interval '1 hour' or attempts >= 4 and available_at <= now();
  with jobs as (
    select q.id, d.endpoint, d.p256dh, d.auth_key
    from private.message_push_queue q join private.message_push_devices d on d.endpoint = q.endpoint and d.actor = q.actor
    join core.fursonas f on f.id = q.actor join core.accounts a on a.id = f.account_id
    left join private.message_preferences p on p.actor = q.actor
    left join private.message_chat_preferences chat on chat.actor = q.actor and chat.chat_key = q.chat_id::text
    left join social.message_group_members member on q.is_group and member.group_id = q.chat_id and member.fursona_id = q.actor
    where q.available_at <= now() and q.attempts < 4 and f.status = 'active' and a.status in ('active', 'at_risk')
      and coalesce(p.alerts, 'all') <> 'off' and (q.kind <> 'message' or coalesce(p.alerts, 'all') = 'all')
      and case q.kind
        when 'invite' then exists (select 1 from private.message_group_invitations i
          where i.group_id = q.chat_id and i.recipient = q.actor and i.created_at >= now() - interval '30 days'
            and private.message_contact_allowed(i.inviter, q.actor, false))
        else case when q.is_group then member.fursona_id is not null and not member.notifications_muted
          else not coalesce(chat.muted, false) and exists (select 1 from social.conversations c
            where c.id = q.chat_id and q.actor in (c.fursona_a, c.fursona_b)
              and private.message_contact_allowed(case when c.fursona_a = q.actor then c.fursona_b else c.fursona_a end, q.actor, false)) end
      end
    order by q.available_at, q.id limit 24 for update of q skip locked
  ), taken as (
    update private.message_push_queue q set attempts = q.attempts + 1, available_at = now() + interval '1 minute'
    from jobs where jobs.id = q.id
    returning q.id, jobs.endpoint, jobs.p256dh, jobs.auth_key, q.kind,
      case when q.is_group then 'g_' else '' end || q.chat_id::text as chat, q.actor
  )
  select coalesce(jsonb_agg(to_jsonb(taken)), '[]'::jsonb) into v_result from taken;
  return v_result;
end;
$$;

create function social.complete_message_push(p_id bigint, p_remove_endpoint boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_endpoint text;
begin
  delete from private.message_push_queue where id = p_id returning endpoint into v_endpoint;
  if p_remove_endpoint then delete from private.message_push_devices where endpoint = v_endpoint; end if;
end;
$$;

revoke all on function private.enqueue_message_push() from public, anon, authenticated;
revoke all on function social.claim_message_push(), social.complete_message_push(bigint, boolean) from public, anon, authenticated;
grant execute on function social.claim_message_push(), social.complete_message_push(bigint, boolean) to service_role;
revoke all on function social.save_message_push_device(uuid, text, text, text) from public, anon;
grant execute on function social.save_message_push_device(uuid, text, text, text) to authenticated;
