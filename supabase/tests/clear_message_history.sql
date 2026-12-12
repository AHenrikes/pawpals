begin;
select plan(17);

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


insert into social.conversations(id,fursona_a,fursona_b,created_by,accepted_at) values ('da111111-aaaa-4111-8111-111111111111','c1111111-aaaa-4111-8111-111111111111','c2222222-aaaa-4222-8222-222222222222','c1111111-aaaa-4111-8111-111111111111',now());
insert into social.direct_messages(conversation_id,sender_fursona_id,body,created_at) values ('da111111-aaaa-4111-8111-111111111111','c2222222-aaaa-4222-8222-222222222222','old direct',clock_timestamp()-interval '1 hour');
insert into social.message_groups(id,name,created_by) values ('da222222-aaaa-4222-8222-222222222222','Clear test','c1111111-aaaa-4111-8111-111111111111');
insert into social.message_group_members(group_id,fursona_id) values ('da222222-aaaa-4222-8222-222222222222','c1111111-aaaa-4111-8111-111111111111'),('da222222-aaaa-4222-8222-222222222222','c2222222-aaaa-4222-8222-222222222222');
insert into social.message_group_messages(group_id,sender_fursona_id,body,created_at) values ('da222222-aaaa-4222-8222-222222222222','c2222222-aaaa-4222-8222-222222222222','old group',clock_timestamp()-interval '1 hour');
set local role authenticated;
select set_config('request.jwt.claim.sub','a1111111-aaaa-4111-8111-111111111111',true);
select lives_ok($$select social.clear_message_history('c1111111-aaaa-4111-8111-111111111111','da111111-aaaa-4111-8111-111111111111',false)$$,'member can clear a direct chat');
select lives_ok($$select social.clear_message_history('c1111111-aaaa-4111-8111-111111111111','da222222-aaaa-4222-8222-222222222222',true)$$,'member can clear a group chat');
select is(jsonb_array_length(social.message_history_page('c1111111-aaaa-4111-8111-111111111111', 'da111111-aaaa-4111-8111-111111111111', false)->'messages'),0,'cleared direct history is empty');
select is(jsonb_array_length(social.message_history_page('c1111111-aaaa-4111-8111-111111111111', 'da222222-aaaa-4222-8222-222222222222', true)->'messages'),0,'cleared group history is empty');
select is((select count(*) from social.direct_messages where conversation_id = 'da111111-aaaa-4111-8111-111111111111'), 0::bigint, 'direct table visibility also respects clearing');
select ok(not exists(select 1 from jsonb_array_elements(social.conversation_page('c1111111-aaaa-4111-8111-111111111111')->'conversations') item where item->>'last_message' is not null),'cleared previews do not expose old messages');
select is((select (item->>'member_count')::integer from jsonb_array_elements(social.conversation_page('c1111111-aaaa-4111-8111-111111111111')->'conversations') item where item->>'id' = 'g_da222222-aaaa-4222-8222-222222222222'),2,'clearing does not change membership');
select throws_ok($$select social.clear_message_history('c2222222-aaaa-4222-8222-222222222222','da111111-aaaa-4111-8111-111111111111',false)$$,'42501',null,'another persona cannot be impersonated');
select set_config('request.jwt.claim.sub','a2222222-aaaa-4222-8222-222222222222',true);
select is((select count(*) from social.direct_messages where conversation_id = 'da111111-aaaa-4111-8111-111111111111'), 1::bigint, 'direct table visibility allows the other participant');
select is(jsonb_array_length(social.message_history_page('c2222222-aaaa-4222-8222-222222222222', 'da111111-aaaa-4111-8111-111111111111', false)->'messages'),1,'peer keeps direct history');
select is(jsonb_array_length(social.message_history_page('c2222222-aaaa-4222-8222-222222222222', 'da222222-aaaa-4222-8222-222222222222', true)->'messages'),1,'peer keeps group history');
select set_config('request.jwt.claim.sub','a4444444-aaaa-4444-8444-444444444444',true);
select throws_ok($$select social.clear_message_history('c4444444-aaaa-4444-8444-444444444444','da222222-aaaa-4222-8222-222222222222',true)$$,'42501',null,'nonmember cannot clear a group');
reset role;
insert into social.direct_messages(conversation_id,sender_fursona_id,body,created_at) values ('da111111-aaaa-4111-8111-111111111111','c2222222-aaaa-4222-8222-222222222222','new direct',clock_timestamp());
insert into social.message_group_messages(group_id,sender_fursona_id,body,created_at) values ('da222222-aaaa-4222-8222-222222222222','c2222222-aaaa-4222-8222-222222222222','new group',clock_timestamp());
set local role authenticated;
select set_config('request.jwt.claim.sub','a1111111-aaaa-4111-8111-111111111111',true);
select is((select count(*) from social.direct_messages where conversation_id = 'da111111-aaaa-4111-8111-111111111111'), 1::bigint, 'new direct messages stay visible through the table policy');
select is(jsonb_array_length(social.message_history_page('c1111111-aaaa-4111-8111-111111111111', 'da111111-aaaa-4111-8111-111111111111', false)->'messages'),1,'new direct messages appear after clearing');
select is(jsonb_array_length(social.message_history_page('c1111111-aaaa-4111-8111-111111111111', 'da222222-aaaa-4222-8222-222222222222', true)->'messages'),1,'new group messages appear after clearing');
reset role;
insert into social.direct_messages(id, conversation_id, sender_fursona_id, body, created_at) values
  ('db111111-aaaa-4111-8111-111111111111','da111111-aaaa-4111-8111-111111111111','c2222222-aaaa-4222-8222-222222222222','tied first', now() + interval '1 minute'),
  ('db222222-aaaa-4222-8222-222222222222','da111111-aaaa-4111-8111-111111111111','c2222222-aaaa-4222-8222-222222222222','tied second', now() + interval '1 minute');
set local role authenticated;
select lives_ok($$select social.acknowledge_message('c1111111-aaaa-4111-8111-111111111111',
  'da111111-aaaa-4111-8111-111111111111', false, 'db111111-aaaa-4111-8111-111111111111')$$,
  'message acknowledgement uses a specific row');
select is((social.conversation_page('c1111111-aaaa-4111-8111-111111111111', null, null, null,
  'da111111-aaaa-4111-8111-111111111111')->'conversations'->0->>'unread_count')::int, 1,
  'a newer row with the same timestamp remains unread');
reset role;
select * from finish();
rollback;
