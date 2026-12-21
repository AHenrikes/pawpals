begin;
select plan(37);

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
insert into social.message_group_messages(id,group_id,sender_fursona_id,body,created_at) values ('dc111111-aaaa-4111-8111-111111111111','da222222-aaaa-4222-8222-222222222222','c2222222-aaaa-4222-8222-222222222222','old group',clock_timestamp()-interval '1 hour');
insert into social.direct_messages(id,conversation_id,sender_fursona_id,body) values ('db111111-aaaa-4111-8111-111111111111','da111111-aaaa-4111-8111-111111111111','c1111111-aaaa-4111-8111-111111111111','mine');
insert into social.message_group_messages(id,group_id,sender_fursona_id,body) values ('db222222-aaaa-4222-8222-222222222222','da222222-aaaa-4222-8222-222222222222','c1111111-aaaa-4111-8111-111111111111','group mine');
set local role authenticated;
select set_config('request.jwt.claim.sub','a1111111-aaaa-4111-8111-111111111111',true);
select lives_ok($$select social.message_action('c1111111-aaaa-4111-8111-111111111111','da111111-aaaa-4111-8111-111111111111',false,'db111111-aaaa-4111-8111-111111111111','edit','updated',null)$$,'owner edits recent text');
select is((social.message_history_page('c1111111-aaaa-4111-8111-111111111111','da111111-aaaa-4111-8111-111111111111',false)->'messages'->1->>'body'),'updated','edit is visible in thread');
reset role;
update social.direct_messages set created_at = clock_timestamp() - interval '2 minutes' where id = 'db111111-aaaa-4111-8111-111111111111';
set local role authenticated;
select throws_ok($$select social.message_action('c1111111-aaaa-4111-8111-111111111111','da111111-aaaa-4111-8111-111111111111',false,'db111111-aaaa-4111-8111-111111111111','edit','too late',null)$$,'42501',null,'owner edit expires after one minute');
select throws_ok($$select social.message_action('c1111111-aaaa-4111-8111-111111111111','da111111-aaaa-4111-8111-111111111111',false,(select id from social.direct_messages where body = 'old direct'),'edit','bad',null)$$,'42501',null,'cannot edit another sender');
select throws_ok($$select social.message_action('c1111111-aaaa-4111-8111-111111111111','da111111-aaaa-4111-8111-111111111111',false,'db111111-aaaa-4111-8111-111111111111','edit','',null)$$,'42501',null,'cannot save empty text');
select lives_ok($$select social.message_action('c1111111-aaaa-4111-8111-111111111111','da111111-aaaa-4111-8111-111111111111',false,'db111111-aaaa-4111-8111-111111111111','pin',null,null)$$,'participant pins a message');
select is((social.message_history_page('c1111111-aaaa-4111-8111-111111111111','da111111-aaaa-4111-8111-111111111111',false)->'messages'->1->>'pinned'),'true','pin is projected');
select lives_ok($$select social.message_action('c1111111-aaaa-4111-8111-111111111111','da111111-aaaa-4111-8111-111111111111',false,'db111111-aaaa-4111-8111-111111111111','reply',null,(select id from social.direct_messages where body = 'old direct'))$$,'author can link a reply');
select is((social.message_history_page('c1111111-aaaa-4111-8111-111111111111','da111111-aaaa-4111-8111-111111111111',false)->'messages'->1->>'reply_to'),(select id::text from social.direct_messages where body = 'old direct'),'reply reference is projected');
select lives_ok($$select social.message_action('c1111111-aaaa-4111-8111-111111111111','da111111-aaaa-4111-8111-111111111111',false,(select id from social.direct_messages where body = 'old direct'),'delete',null,null)$$,'recipient hides a message');
select is(jsonb_array_length(social.message_history_page('c1111111-aaaa-4111-8111-111111111111','da111111-aaaa-4111-8111-111111111111',false)->'messages'),1,'hidden message absent from own thread');
select throws_ok($$select social.message_action('c2222222-aaaa-4222-8222-222222222222','da111111-aaaa-4111-8111-111111111111',false,'db111111-aaaa-4111-8111-111111111111','edit','impersonated',null)$$,'42501',null,'cannot impersonate another persona');
select lives_ok($$select social.message_action('c1111111-aaaa-4111-8111-111111111111','da222222-aaaa-4222-8222-222222222222',true,'db222222-aaaa-4222-8222-222222222222','reply',null,'dc111111-aaaa-4111-8111-111111111111')$$,'group reply links to a member message');
select is((social.message_history_page('c1111111-aaaa-4111-8111-111111111111','da222222-aaaa-4222-8222-222222222222',true)->'messages'->1->>'reply_sender_name'),'B','group reply includes original sender');
select lives_ok($$select social.message_action('c1111111-aaaa-4111-8111-111111111111','da111111-aaaa-4111-8111-111111111111',false,'db111111-aaaa-4111-8111-111111111111','delete',null,null)$$,'author privately deletes a direct message');
select is(jsonb_array_length(social.message_history_page('c1111111-aaaa-4111-8111-111111111111','da111111-aaaa-4111-8111-111111111111',false)->'messages'),0,'author no longer sees deleted direct message');
select lives_ok($$select social.message_action('c1111111-aaaa-4111-8111-111111111111','da222222-aaaa-4222-8222-222222222222',true,'db222222-aaaa-4222-8222-222222222222','delete',null,null)$$,'author privately deletes a group message');
select is(jsonb_array_length(social.message_history_page('c1111111-aaaa-4111-8111-111111111111','da222222-aaaa-4222-8222-222222222222',true)->'messages'),1,'author no longer sees deleted group message');
select set_config('request.jwt.claim.sub','a2222222-aaaa-4222-8222-222222222222',true);
select is(jsonb_array_length(social.message_history_page('c2222222-aaaa-4222-8222-222222222222','da111111-aaaa-4111-8111-111111111111',false)->'messages'),2,'peer retains direct message');
select is(jsonb_array_length(social.message_history_page('c2222222-aaaa-4222-8222-222222222222','da222222-aaaa-4222-8222-222222222222',true)->'messages'),2,'peer retains group message');
reset role;
insert into social.direct_messages(id,conversation_id,sender_fursona_id,body) values ('db333333-aaaa-4333-8333-333333333333','da111111-aaaa-4111-8111-111111111111','c1111111-aaaa-4111-8111-111111111111','another own direct');
insert into social.message_group_messages(id,group_id,sender_fursona_id,body) values ('db444444-aaaa-4444-8444-444444444444','da222222-aaaa-4222-8222-222222222222','c1111111-aaaa-4111-8111-111111111111','another own group');
set local role authenticated;
select set_config('request.jwt.claim.sub','a1111111-aaaa-4111-8111-111111111111',true);
select throws_ok($$select social.message_action('c1111111-aaaa-4111-8111-111111111111','da111111-aaaa-4111-8111-111111111111',false,'db111111-aaaa-4111-8111-111111111111','validate_reply',null,null)$$,'42501',null,'cannot validate a direct self-reply');
select throws_ok($$select social.message_action('c1111111-aaaa-4111-8111-111111111111','da222222-aaaa-4222-8222-222222222222',true,'db222222-aaaa-4222-8222-222222222222','validate_reply',null,null)$$,'42501',null,'cannot validate a group self-reply');
select lives_ok($$select social.message_action('c1111111-aaaa-4111-8111-111111111111','da111111-aaaa-4111-8111-111111111111',false,(select id from social.direct_messages where body = 'old direct'),'validate_reply',null,null)$$,'can validate reply to another direct sender');
select lives_ok($$select social.message_action('c1111111-aaaa-4111-8111-111111111111','da222222-aaaa-4222-8222-222222222222',true,'dc111111-aaaa-4111-8111-111111111111','validate_reply',null,null)$$,'can validate reply to another group sender');
select throws_ok($$select social.message_action('c1111111-aaaa-4111-8111-111111111111','da111111-aaaa-4111-8111-111111111111',false,'db333333-aaaa-4333-8333-333333333333','reply',null,'db111111-aaaa-4111-8111-111111111111')$$,'42501',null,'cannot link a direct self-reply');
select throws_ok($$select social.message_action('c1111111-aaaa-4111-8111-111111111111','da222222-aaaa-4222-8222-222222222222',true,'db444444-aaaa-4444-8444-444444444444','reply',null,'db222222-aaaa-4222-8222-222222222222')$$,'42501',null,'cannot link a group self-reply');

select is(
  social.send_message_group_message(
    'c1111111-aaaa-4111-8111-111111111111', 'da222222-aaaa-4222-8222-222222222222',
    'atomic group reply', 'ee111111-aaaa-4111-8111-111111111111', 'dc111111-aaaa-4111-8111-111111111111'
  )->>'id', 'ee111111-aaaa-4111-8111-111111111111', 'group reply sends in one call'
);
select is((social.message_history_page('c1111111-aaaa-4111-8111-111111111111', 'da222222-aaaa-4222-8222-222222222222', true)->'messages'->-1->>'reply_to'),
  'dc111111-aaaa-4111-8111-111111111111', 'group reply target is stored during the send');
select is(
  social.send_message_group_message(
    'c1111111-aaaa-4111-8111-111111111111', 'da222222-aaaa-4222-8222-222222222222',
    'atomic group reply', 'ee111111-aaaa-4111-8111-111111111111', 'dc111111-aaaa-4111-8111-111111111111'
  )->>'id', 'ee111111-aaaa-4111-8111-111111111111', 'retry returns the same group reply'
);
select is((select count(*) from jsonb_array_elements(
  social.message_history_page('c1111111-aaaa-4111-8111-111111111111', 'da222222-aaaa-4222-8222-222222222222', true)->'messages'
) row where row->>'body' = 'atomic group reply'), 1::bigint, 'one group reply is visible after a retry');
select throws_ok($$select social.send_message_group_message(
  'c1111111-aaaa-4111-8111-111111111111', 'da222222-aaaa-4222-8222-222222222222',
  'invalid group reply', 'ee222222-aaaa-4222-8222-222222222222', 'db444444-aaaa-4444-8444-444444444444'
)$$, '42501', null, 'group send rejects a self-reply');
select throws_ok($$select social.send_direct_message(
  'c1111111-aaaa-4111-8111-111111111111', 'da111111-aaaa-4111-8111-111111111111',
  'invalid direct reply', 'ee333333-aaaa-4333-8333-333333333333', 'dc111111-aaaa-4111-8111-111111111111'
)$$, '42501', null, 'direct send rejects a target outside the conversation');
select is((select count(*) from social.direct_messages where id = 'ee333333-aaaa-4333-8333-333333333333'),
  0::bigint, 'rejected reply leaves no plain message behind');

select set_config('request.jwt.claim.sub','a2222222-aaaa-4222-8222-222222222222',true);
select is(
  social.send_direct_message(
    'c2222222-aaaa-4222-8222-222222222222', 'da111111-aaaa-4111-8111-111111111111',
    'atomic direct reply', 'ee444444-aaaa-4444-8444-444444444444', 'db111111-aaaa-4111-8111-111111111111'
  )->>'id', 'ee444444-aaaa-4444-8444-444444444444', 'direct reply sends in one call'
);
select is((social.message_history_page('c2222222-aaaa-4222-8222-222222222222', 'da111111-aaaa-4111-8111-111111111111', false)->'messages'->-1->>'reply_to'),
  'db111111-aaaa-4111-8111-111111111111', 'direct reply target is stored during the send');
select throws_ok($$select social.send_direct_message(
  'c1111111-aaaa-4111-8111-111111111111', 'da111111-aaaa-4111-8111-111111111111',
  'invalid actor', 'ee555555-aaaa-4555-8555-555555555555', 'db111111-aaaa-4111-8111-111111111111'
)$$, '42501', null, 'reply send enforces actor ownership');
select ok(not has_function_privilege('anon', 'social.send_direct_message(uuid, uuid, text, uuid, uuid)', 'EXECUTE'),
  'anonymous callers cannot execute the direct reply send');
reset role;
select * from finish();
rollback;
