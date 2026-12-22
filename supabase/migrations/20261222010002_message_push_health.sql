create function social.claim_message_push_batch()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_result jsonb;
  v_exhausted integer;
begin
  with expired as (
    delete from private.message_push_queue
    where created_at < now() - interval '1 hour' or attempts >= 4 and available_at <= now()
    returning attempts
  )
  select count(*) filter (where attempts > 0) into v_exhausted from expired;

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
      case when q.is_group then 'g_' else '' end || q.chat_id::text as chat, q.actor, q.created_at
  )
  select jsonb_build_object(
    'jobs', coalesce(jsonb_agg(to_jsonb(taken) - 'created_at'), '[]'::jsonb),
    'exhausted', v_exhausted,
    'oldest_seconds', coalesce(floor(extract(epoch from (now() - min(taken.created_at)))), 0)
  ) into v_result from taken;
  return v_result;
end;
$$;
revoke all on function social.claim_message_push_batch() from public, anon, authenticated;
grant execute on function social.claim_message_push_batch() to service_role;

-- Keep the existing worker contract during the database-first deployment.
create or replace function social.claim_message_push()
returns jsonb language sql security definer set search_path = ''
as $$
  select social.claim_message_push_batch()->'jobs';
$$;
