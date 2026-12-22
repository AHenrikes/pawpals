begin;
select plan(33);

insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at) values
  ('a1111111-aaaa-4111-8111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'group-a@example.test', now(), now()),
  ('a2222222-aaaa-4222-8222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'group-b@example.test', now(), now()),
  ('a3333333-aaaa-4333-8333-333333333333', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'group-c@example.test', now(), now()),
  ('a4444444-aaaa-4444-8444-444444444444', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'group-d@example.test', now(), now());
insert into core.accounts (id, user_id) values
  ('b1111111-aaaa-4111-8111-111111111111', 'a1111111-aaaa-4111-8111-111111111111'),
  ('b2222222-aaaa-4222-8222-222222222222', 'a2222222-aaaa-4222-8222-222222222222'),
  ('b3333333-aaaa-4333-8333-333333333333', 'a3333333-aaaa-4333-8333-333333333333'),
  ('b4444444-aaaa-4444-8444-444444444444', 'a4444444-aaaa-4444-8444-444444444444');
insert into core.fursonas (id, account_id, username, display_name) values
  ('c1111111-aaaa-4111-8111-111111111111', 'b1111111-aaaa-4111-8111-111111111111', 'group_a', 'A'),
  ('c2222222-aaaa-4222-8222-222222222222', 'b2222222-aaaa-4222-8222-222222222222', 'group_b', 'B'),
  ('c3333333-aaaa-4333-8333-333333333333', 'b3333333-aaaa-4333-8333-333333333333', 'group_c', 'C'),
  ('c4444444-aaaa-4444-8444-444444444444', 'b4444444-aaaa-4444-8444-444444444444', 'group_d', 'D');
insert into social.follows (follower_fursona_id, followed_fursona_id, status) values
  ('c1111111-aaaa-4111-8111-111111111111', 'c2222222-aaaa-4222-8222-222222222222', 'accepted'),
  ('c2222222-aaaa-4222-8222-222222222222', 'c1111111-aaaa-4111-8111-111111111111', 'accepted'),
  ('c1111111-aaaa-4111-8111-111111111111', 'c3333333-aaaa-4333-8333-333333333333', 'accepted'),
  ('c3333333-aaaa-4333-8333-333333333333', 'c1111111-aaaa-4111-8111-111111111111', 'accepted');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a1111111-aaaa-4111-8111-111111111111', true);
select lives_ok($$select social.open_conversation('c1111111-aaaa-4111-8111-111111111111',
  'c4444444-aaaa-4444-8444-444444444444')$$, 'nonmutual can open a request draft');
select is((select count(*) from jsonb_array_elements(social.conversation_page('c1111111-aaaa-4111-8111-111111111111')->'conversations')),
  1::bigint, 'request draft is visible to sender');
select lives_ok($$select social.send_direct_message('c1111111-aaaa-4111-8111-111111111111',
  social.open_conversation('c1111111-aaaa-4111-8111-111111111111',
    'c4444444-aaaa-4444-8444-444444444444'), 'hello')$$, 'first message sends a request');
select throws_ok($$select social.send_direct_message('c1111111-aaaa-4111-8111-111111111111',
  social.open_conversation('c1111111-aaaa-4111-8111-111111111111',
    'c4444444-aaaa-4444-8444-444444444444'), 'again')$$,
  '42501', null, 'sender cannot keep messaging while request is pending');
select is((select item->>'request_state' from jsonb_array_elements(
  social.conversation_page('c1111111-aaaa-4111-8111-111111111111')->'conversations') item),
  'sent', 'sender sees request state');
select throws_ok($$select social.respond_message_request('c1111111-aaaa-4111-8111-111111111111',
  social.open_conversation('c1111111-aaaa-4111-8111-111111111111',
    'c4444444-aaaa-4444-8444-444444444444'), true)$$,
  '42501', null, 'sender cannot approve request');
select throws_ok($$select social.create_message_group('c1111111-aaaa-4111-8111-111111111111',
  'Not mutual', array['c2222222-aaaa-4222-8222-222222222222'::uuid,
    'c4444444-aaaa-4444-8444-444444444444'::uuid])$$,
  '42501', null, 'group creation requires mutuals');
select lives_ok($$select social.create_message_group('c1111111-aaaa-4111-8111-111111111111',
  'Friends', array['c2222222-aaaa-4222-8222-222222222222'::uuid,
    'c3333333-aaaa-4333-8333-333333333333'::uuid])$$, 'mutual group can be created');
select is((select (item->>'member_count')::integer from jsonb_array_elements(
  social.conversation_page('c1111111-aaaa-4111-8111-111111111111')->'conversations') item where left(item->>'id', 2) = 'g_'),
  1, 'only the owner can read a new group while invitations are pending');
select lives_ok($$select social.send_message_group_message('c1111111-aaaa-4111-8111-111111111111',
  (select substring(item->>'id' from 3)::uuid from jsonb_array_elements(
    social.conversation_page('c1111111-aaaa-4111-8111-111111111111')->'conversations') item where left(item->>'id', 2) = 'g_'), 'hi group')$$,
  'member can send to group');
reset role;
select set_config('test.group_id', (select id::text from social.message_groups where name = 'Friends'), true);

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a2222222-aaaa-4222-8222-222222222222', true);
select throws_ok($$select social.message_history_page('c2222222-aaaa-4222-8222-222222222222', current_setting('test.group_id')::uuid, true)$$,
  '42501', null, 'invited fursona cannot read group before accepting');
select lives_ok($$select social.respond_message_group_invitation('c2222222-aaaa-4222-8222-222222222222', current_setting('test.group_id')::uuid, true)$$,
  'invited fursona can join');
select is(jsonb_array_length(social.message_history_page('c2222222-aaaa-4222-8222-222222222222', current_setting('test.group_id')::uuid, true)->'messages'),
  0, 'joined member cannot see messages from before joining');
select set_config('request.jwt.claim.sub', 'a3333333-aaaa-4333-8333-333333333333', true);
select social.respond_message_group_invitation('c3333333-aaaa-4333-8333-333333333333', current_setting('test.group_id')::uuid, true);
reset role;


set local role authenticated;
select set_config('request.jwt.claim.sub', 'a4444444-aaaa-4444-8444-444444444444', true);
select is((select item->>'request_state' from jsonb_array_elements(
  social.conversation_page('c4444444-aaaa-4444-8444-444444444444')->'conversations') item),
  'received', 'recipient sees incoming request');
select throws_ok($$select social.send_direct_message('c4444444-aaaa-4444-8444-444444444444',
  social.open_conversation('c4444444-aaaa-4444-8444-444444444444',
    'c1111111-aaaa-4111-8111-111111111111'), 'reply')$$,
  '42501', null, 'recipient cannot reply before accepting');
select lives_ok($$select social.respond_message_request('c4444444-aaaa-4444-8444-444444444444',
  social.open_conversation('c4444444-aaaa-4444-8444-444444444444',
    'c1111111-aaaa-4111-8111-111111111111'), true)$$,
  'recipient accepts request');
select lives_ok($$select social.send_direct_message('c4444444-aaaa-4444-8444-444444444444',
  social.open_conversation('c4444444-aaaa-4444-8444-444444444444',
    'c1111111-aaaa-4111-8111-111111111111'), 'reply')$$,
  'accepted recipient can reply');
select is((select count(*) from jsonb_array_elements(social.conversation_page('c4444444-aaaa-4444-8444-444444444444')->'conversations') item where left(item->>'id', 2) = 'g_'),
  0::bigint, 'nonmember sees no groups');
select throws_ok($$select social.message_history_page('c4444444-aaaa-4444-8444-444444444444',
  current_setting('test.group_id')::uuid, true)$$,
  '42501', null, 'nonmember cannot read group messages');
select throws_ok($$select social.send_message_group_message('c4444444-aaaa-4444-8444-444444444444',
  current_setting('test.group_id')::uuid, 'intrusion')$$,
  '42501', null, 'nonmember cannot write group messages');
reset role;

insert into core.fursonas (id, account_id, username, display_name) values
  ('c5555555-aaaa-4555-8555-555555555555', 'b1111111-aaaa-4111-8111-111111111111', 'group_a_alt', 'A alt');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a4444444-aaaa-4444-8444-444444444444', true);
select set_config('test.direct_id', social.open_conversation(
  'c4444444-aaaa-4444-8444-444444444444', 'c1111111-aaaa-4111-8111-111111111111')::text, true);
select lives_ok($$select social.report_message_conversation(
  'c4444444-aaaa-4444-8444-444444444444', current_setting('test.direct_id')::uuid, false, 'A report')$$,
  'a participant can report a conversation');
select lives_ok($$select social.set_direct_message_block(
  'c4444444-aaaa-4444-8444-444444444444', current_setting('test.direct_id')::uuid, true)$$,
  'a participant can block direct contact');
select set_config('request.jwt.claim.sub', 'a1111111-aaaa-4111-8111-111111111111', true);
select throws_ok($$select social.send_direct_message(
  'c1111111-aaaa-4111-8111-111111111111', current_setting('test.direct_id')::uuid, 'Blocked')$$,
  '42501', null, 'a block also protects an existing direct chat');
select throws_ok($$select social.open_conversation(
  'c5555555-aaaa-4555-8555-555555555555', 'c4444444-aaaa-4444-8444-444444444444')$$,
  '42501', null, 'a block applies to other personas owned by the sender');
select set_config('request.jwt.claim.sub', 'a4444444-aaaa-4444-8444-444444444444', true);
select lives_ok($$select social.set_direct_message_block(
  'c4444444-aaaa-4444-8444-444444444444', current_setting('test.direct_id')::uuid, false)$$,
  'the blocker can unblock');
select set_config('request.jwt.claim.sub', 'a1111111-aaaa-4111-8111-111111111111', true);
select set_config('test.request_id', social.open_conversation(
  'c5555555-aaaa-4555-8555-555555555555', 'c4444444-aaaa-4444-8444-444444444444')::text, true);
select is((social.send_direct_message(
  'c5555555-aaaa-4555-8555-555555555555', current_setting('test.request_id')::uuid,
  'Please accept', 'da777777-aaaa-4777-8777-777777777777')->>'id'), 'da777777-aaaa-4777-8777-777777777777',
  'a direct send accepts a retry identifier');
select is((social.send_direct_message(
  'c5555555-aaaa-4555-8555-555555555555', current_setting('test.request_id')::uuid,
  'Please accept', 'da777777-aaaa-4777-8777-777777777777')->>'id'), 'da777777-aaaa-4777-8777-777777777777',
  'retrying the first message returns the same row');
select is(jsonb_array_length(social.conversation_page(
  'c1111111-aaaa-4111-8111-111111111111', null, null, 'friENDS', null)->'conversations'), 1,
  'inbox search is case insensitive');
select set_config('request.jwt.claim.sub', 'a4444444-aaaa-4444-8444-444444444444', true);
select lives_ok($$select social.respond_message_request(
  'c4444444-aaaa-4444-8444-444444444444', current_setting('test.request_id')::uuid, false)$$,
  'the recipient can decline a request');
select set_config('request.jwt.claim.sub', 'a1111111-aaaa-4111-8111-111111111111', true);
select throws_ok($$select social.open_conversation(
  'c5555555-aaaa-4555-8555-555555555555', 'c4444444-aaaa-4444-8444-444444444444')$$,
  '42501', null, 'declining prevents an immediate repeat request');
select set_config('request.jwt.claim.sub', 'a2222222-aaaa-4222-8222-222222222222', true);
select lives_ok($$select social.send_message_group_message(
  'c2222222-aaaa-4222-8222-222222222222', current_setting('test.group_id')::uuid, 'Keep this')$$,
  'another member can contribute to the group');
select set_config('request.jwt.claim.sub', 'a1111111-aaaa-4111-8111-111111111111', true);
select lives_ok($$select public.delete_fursona('c1111111-aaaa-4111-8111-111111111111')$$,
  'a member can delete an eligible owner persona');
select set_config('request.jwt.claim.sub', 'a2222222-aaaa-4222-8222-222222222222', true);
select is(social.message_thread_page(
  'c2222222-aaaa-4222-8222-222222222222', current_setting('test.group_id')::uuid, true, null, null, null, null)
  ->'messages'->0->>'body', 'Keep this', 'remaining members keep their group and history');
reset role;

select * from finish();
rollback;
