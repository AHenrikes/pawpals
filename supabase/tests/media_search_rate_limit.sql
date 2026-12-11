begin;
select plan(7);

insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at) values
  ('aa000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'media-limit-a@example.test', now(), now()),
  ('aa000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'media-limit-b@example.test', now(), now());

select ok(not has_function_privilege('anon', 'public.check_media_search_rate_limit()', 'EXECUTE'), 'anonymous callers cannot consume media quota');
select ok(not has_table_privilege('authenticated', 'private.media_search_limits', 'SELECT'), 'quota counters are private');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'aa000000-0000-4000-8000-000000000001', true);
select lives_ok($$do $body$ begin
  for i in 1..60 loop perform public.check_media_search_rate_limit(); end loop;
end $body$ $$, 'first 60 searches are accepted');
select throws_ok($$select public.check_media_search_rate_limit()$$, 'PT429', null, 'the next search is rate limited');
select set_config('request.jwt.claim.sub', 'aa000000-0000-4000-8000-000000000002', true);
select lives_ok($$select public.check_media_search_rate_limit()$$, 'another account has an independent quota');

reset role;
update private.media_search_limits set window_started_at = clock_timestamp() - interval '61 seconds'
where user_id = 'aa000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub', 'aa000000-0000-4000-8000-000000000001', true);
select lives_ok($$select public.check_media_search_rate_limit()$$, 'an expired window starts a new quota');
select set_config('request.jwt.claim.sub', '', true);
select throws_ok($$select public.check_media_search_rate_limit()$$, '42501', null, 'missing JWT identity is rejected');

reset role;
select * from finish();
rollback;
