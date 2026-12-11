-- Shared fixed-window limit: switching personas or servers cannot bypass it.
create table private.media_search_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null,
  request_count integer not null check (request_count > 0)
);
alter table private.media_search_limits enable row level security;
revoke all on private.media_search_limits from public, anon, authenticated;

create function public.check_media_search_rate_limit()
returns void language plpgsql security definer
set search_path to 'pg_catalog'
as $$
declare v_user uuid := auth.uid(); v_now timestamptz := clock_timestamp();
begin
  if v_user is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  insert into private.media_search_limits (user_id, window_started_at, request_count)
  values (v_user, v_now, 1)
  on conflict (user_id) do update
    set window_started_at = case when private.media_search_limits.window_started_at <= v_now - interval '1 minute'
      then v_now else private.media_search_limits.window_started_at end,
      request_count = case when private.media_search_limits.window_started_at <= v_now - interval '1 minute'
      then 1 else private.media_search_limits.request_count + 1 end
    where private.media_search_limits.window_started_at <= v_now - interval '1 minute'
      or private.media_search_limits.request_count < 60;
  if not found then
    raise exception 'media search rate limit exceeded' using errcode = 'PT429';
  end if;
end;
$$;
revoke all on function public.check_media_search_rate_limit() from public, anon;
grant execute on function public.check_media_search_rate_limit() to authenticated;
