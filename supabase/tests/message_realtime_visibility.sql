begin;
select plan(15);

insert into auth.users (id, instance_id, aud, role, email) values
  ('a1111111-aaaa-4111-8111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'realtime-a@example.test'),
  ('a2222222-aaaa-4222-8222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'realtime-b@example.test'),
  ('a3333333-aaaa-4333-8333-333333333333', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'realtime-c@example.test');
insert into core.accounts (id, user_id) values
  ('b1111111-aaaa-4111-8111-111111111111', 'a1111111-aaaa-4111-8111-111111111111'),
  ('b2222222-aaaa-4222-8222-222222222222', 'a2222222-aaaa-4222-8222-222222222222'),
  ('b3333333-aaaa-4333-8333-333333333333', 'a3333333-aaaa-4333-8333-333333333333');
insert into core.fursonas (id, account_id, username, display_name) values
  ('c1111111-aaaa-4111-8111-111111111111', 'b1111111-aaaa-4111-8111-111111111111', 'realtime_a', 'A'),
  ('c2222222-aaaa-4222-8222-222222222222', 'b2222222-aaaa-4222-8222-222222222222', 'realtime_b', 'B'),
  ('c3333333-aaaa-4333-8333-333333333333', 'b3333333-aaaa-4333-8333-333333333333', 'realtime_c', 'C'),
  ('c4444444-aaaa-4444-8444-444444444444', 'b2222222-aaaa-4222-8222-222222222222', 'realtime_b_alt', 'B alternate');
insert into social.conversations (id, fursona_a, fursona_b, created_by, accepted_at) values
  ('d1111111-aaaa-4111-8111-111111111111', 'c1111111-aaaa-4111-8111-111111111111', 'c2222222-aaaa-4222-8222-222222222222', 'c1111111-aaaa-4111-8111-111111111111', now());
insert into social.direct_messages (id, conversation_id, sender_fursona_id, body) values
  ('e1111111-aaaa-4111-8111-111111111111', 'd1111111-aaaa-4111-8111-111111111111', 'c1111111-aaaa-4111-8111-111111111111', 'Private text'),
  ('e2222222-aaaa-4222-8222-222222222222', 'd1111111-aaaa-4111-8111-111111111111', 'c1111111-aaaa-4111-8111-111111111111', 'Still visible');
insert into social.message_groups (id, name, created_by) values
  ('d2222222-aaaa-4222-8222-222222222222', 'Realtime fixture', 'c1111111-aaaa-4111-8111-111111111111');
insert into social.message_group_members (group_id, fursona_id) values
  ('d2222222-aaaa-4222-8222-222222222222', 'c1111111-aaaa-4111-8111-111111111111'),
  ('d2222222-aaaa-4222-8222-222222222222', 'c2222222-aaaa-4222-8222-222222222222');
insert into realtime.messages (id, topic, extension) values (
  'f1111111-aaaa-4111-8111-111111111111', 'pawpals-messages:c2222222-aaaa-4222-8222-222222222222', 'broadcast'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a2222222-aaaa-4222-8222-222222222222', true);
select set_config('realtime.topic', 'pawpals-messages:c2222222-aaaa-4222-8222-222222222222', true);
select is((select count(*) from realtime.messages where id = 'f1111111-aaaa-4111-8111-111111111111'), 1::bigint,
  'Realtime can authorize the owner with its topic and extension probe');
select is((select count(*) from realtime.messages where payload - 'id' = '{"chat":"d1111111-aaaa-4111-8111-111111111111","reconcile":false}'), 2::bigint,
  'participant receives only lightweight private DM refresh signals');
select is((select count(*) from social.direct_messages where conversation_id = 'd1111111-aaaa-4111-8111-111111111111'), 2::bigint,
  'recipient initially sees both DMs');
select lives_ok($$ select social.message_action('c2222222-aaaa-4222-8222-222222222222',
  'd1111111-aaaa-4111-8111-111111111111', false, 'e1111111-aaaa-4111-8111-111111111111', 'delete') $$, 'recipient can hide a DM');
select results_eq($$ select body from social.direct_messages where conversation_id = 'd1111111-aaaa-4111-8111-111111111111' $$,
  $$ values ('Still visible'::text) $$, 'another owned persona outside the chat does not make the hidden row readable');
select is(jsonb_array_length(social.message_history_page('c2222222-aaaa-4222-8222-222222222222',
  'd1111111-aaaa-4111-8111-111111111111', false)->'messages'), 1, 'thread visibility matches the table');
select throws_ok($$ select social.message_history_page('c4444444-aaaa-4444-8444-444444444444',
  'd1111111-aaaa-4111-8111-111111111111', false) $$, '42501', null, 'alternate persona has no thread access');
select set_config('realtime.topic', 'pawpals-messages:c1111111-aaaa-4111-8111-111111111111', true);
select is((select count(*) from realtime.messages where topic = realtime.topic()), 0::bigint, 'cannot read a different account topic');
select set_config('realtime.topic', 'pawpals-messages:invalid', true);
select is((select count(*) from realtime.messages), 0::bigint, 'invalid topics are denied without UUID cast errors');
select set_config('request.jwt.claim.sub', 'a1111111-aaaa-4111-8111-111111111111', true);
select is((select body from social.direct_messages where id = 'e1111111-aaaa-4111-8111-111111111111'),
  'Private text', 'the sender keeps their copy');
select set_config('request.jwt.claim.sub', 'a3333333-aaaa-4333-8333-333333333333', true);
select is((select count(*) from social.direct_messages where conversation_id = 'd1111111-aaaa-4111-8111-111111111111'), 0::bigint,
  'unrelated accounts cannot read either DM');

reset role;
insert into social.message_group_messages (group_id, sender_fursona_id, body) values
  ('d2222222-aaaa-4222-8222-222222222222', 'c1111111-aaaa-4111-8111-111111111111', 'Before removal');
select set_config('test.membership_refreshes', (select count(*)::text from realtime.messages
  where topic = 'pawpals-messages:c2222222-aaaa-4222-8222-222222222222'
    and payload - 'id' = '{"chat":"g_d2222222-aaaa-4222-8222-222222222222","reconcile":true}'), true);
delete from social.message_group_members where
  group_id = 'd2222222-aaaa-4222-8222-222222222222' and fursona_id = 'c2222222-aaaa-4222-8222-222222222222';
insert into social.message_group_messages (group_id, sender_fursona_id, body) values
  ('d2222222-aaaa-4222-8222-222222222222', 'c1111111-aaaa-4111-8111-111111111111', 'After removal');
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a2222222-aaaa-4222-8222-222222222222', true);
select set_config('realtime.topic', 'pawpals-messages:c2222222-aaaa-4222-8222-222222222222', true);
select is((select count(*) from realtime.messages where payload - 'id' = '{"chat":"g_d2222222-aaaa-4222-8222-222222222222","reconcile":false}'), 1::bigint,
  'former member receives no refresh signal for group messages sent after removal');
select is((select count(*) from realtime.messages where payload - 'id' = '{"chat":"g_d2222222-aaaa-4222-8222-222222222222","reconcile":true}'),
  current_setting('test.membership_refreshes')::bigint + 1, 'removal sends one final refresh signal to the affected persona');
select throws_ok($$ select social.message_history_page('c2222222-aaaa-4222-8222-222222222222',
  'd2222222-aaaa-4222-8222-222222222222', true) $$, '42501', null, 'former member cannot read the group thread');
select throws_ok($$ insert into realtime.messages (topic, extension, event, private)
  values ('pawpals-messages:c2222222-aaaa-4222-8222-222222222222', 'broadcast', 'refresh', true) $$,
  '42501', null, 'clients cannot publish refresh signals even to their own topic');

select * from finish();
rollback;
