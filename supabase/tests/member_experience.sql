begin;
select plan(23);
insert into auth.users(id, instance_id, aud, role, email, created_at, updated_at) values
 ('a1111111-bbbb-4111-8111-111111111111','00000000-0000-0000-0000-000000000000','authenticated','authenticated','experience-a@example.test',now(),now()),
 ('a2222222-bbbb-4222-8222-222222222222','00000000-0000-0000-0000-000000000000','authenticated','authenticated','experience-b@example.test',now(),now()),
 ('a3333333-bbbb-4333-8333-333333333333','00000000-0000-0000-0000-000000000000','authenticated','authenticated','experience-c@example.test',now(),now());
insert into core.accounts(id,user_id) values
 ('b1111111-bbbb-4111-8111-111111111111','a1111111-bbbb-4111-8111-111111111111'),
 ('b2222222-bbbb-4222-8222-222222222222','a2222222-bbbb-4222-8222-222222222222'),
 ('b3333333-bbbb-4333-8333-333333333333','a3333333-bbbb-4333-8333-333333333333');
insert into core.fursonas(id,account_id,username,display_name) values
 ('c1111111-bbbb-4111-8111-111111111111','b1111111-bbbb-4111-8111-111111111111','experience_a','A'),
 ('c2222222-bbbb-4222-8222-222222222222','b2222222-bbbb-4222-8222-222222222222','experience_b','B'),
 ('c3333333-bbbb-4333-8333-333333333333','b3333333-bbbb-4333-8333-333333333333','experience_c','C');
insert into social.follows(follower_fursona_id,followed_fursona_id,status) values
 ('c1111111-bbbb-4111-8111-111111111111','c2222222-bbbb-4222-8222-222222222222','accepted'),
 ('c2222222-bbbb-4222-8222-222222222222','c1111111-bbbb-4111-8111-111111111111','accepted'),
 ('c1111111-bbbb-4111-8111-111111111111','c3333333-bbbb-4333-8333-333333333333','accepted'),
 ('c2222222-bbbb-4222-8222-222222222222','c3333333-bbbb-4333-8333-333333333333','accepted');
insert into social.conversations(id,fursona_a,fursona_b,created_by,accepted_at) values
 ('d1111111-bbbb-4111-8111-111111111111','c1111111-bbbb-4111-8111-111111111111','c2222222-bbbb-4222-8222-222222222222','c1111111-bbbb-4111-8111-111111111111',now());
insert into social.direct_messages(id,conversation_id,sender_fursona_id,body,created_at)
 select md5('experience-message-'||n)::uuid,'d1111111-bbbb-4111-8111-111111111111',
 'c1111111-bbbb-4111-8111-111111111111','message '||n,'2026-01-01'::timestamptz from generate_series(1,105) n;
insert into social.message_groups(id,name,created_by,last_message_at)
 select md5('experience-group-'||n)::uuid,'Group '||n,'c1111111-bbbb-4111-8111-111111111111','2026-01-01'::timestamptz
 from generate_series(1,101) n;
insert into social.message_group_members(group_id,fursona_id)
 select md5('experience-group-'||n)::uuid,'c1111111-bbbb-4111-8111-111111111111' from generate_series(1,101) n;
insert into social.message_group_messages(id,group_id,sender_fursona_id,body,created_at)
 select md5('experience-group-message-'||n)::uuid,md5('experience-group-1')::uuid,
 'c1111111-bbbb-4111-8111-111111111111','message '||n,'2026-01-01'::timestamptz from generate_series(1,105) n;

set local role authenticated;
select set_config('request.jwt.claim.sub','a2222222-bbbb-4222-8222-222222222222',true);
select social.sync_member_presence('c2222222-bbbb-4222-8222-222222222222');
select set_config('request.jwt.claim.sub','a3333333-bbbb-4333-8333-333333333333',true);
select social.sync_member_presence('c3333333-bbbb-4333-8333-333333333333');
select set_config('request.jwt.claim.sub','a1111111-bbbb-4111-8111-111111111111',true);
select ok(social.sync_member_presence('c1111111-bbbb-4111-8111-111111111111') ? 'c2222222-bbbb-4222-8222-222222222222','mutual sees online presence');
select ok(not (social.sync_member_presence('c1111111-bbbb-4111-8111-111111111111') ? 'c3333333-bbbb-4333-8333-333333333333'),'nonmutual presence stays private');
select throws_ok($$select social.sync_member_presence('c2222222-bbbb-4222-8222-222222222222')$$,'42501',null,'cannot spoof another profile heartbeat');
select is(jsonb_array_length(social.message_history_page('c1111111-bbbb-4111-8111-111111111111','d1111111-bbbb-4111-8111-111111111111')->'messages'),100,'first history page bounded');
select is(social.message_history_page('c1111111-bbbb-4111-8111-111111111111','d1111111-bbbb-4111-8111-111111111111')->>'hasMore','true','older history available');
select set_config('test.experience_oldest',(social.message_history_page('c1111111-bbbb-4111-8111-111111111111','d1111111-bbbb-4111-8111-111111111111')->'messages'->0->>'id'),true);
select is(jsonb_array_length(social.message_history_page('c1111111-bbbb-4111-8111-111111111111','d1111111-bbbb-4111-8111-111111111111',false,'2026-01-01',current_setting('test.experience_oldest')::uuid)->'messages'),5,'timestamp ties page without lost messages');
select is(social.message_history_page('c1111111-bbbb-4111-8111-111111111111','d1111111-bbbb-4111-8111-111111111111',false,'2026-01-01',current_setting('test.experience_oldest')::uuid)->>'hasMore','false','last page ends');
select is(jsonb_array_length(social.message_history_page('c1111111-bbbb-4111-8111-111111111111',md5('experience-group-1')::uuid,true)->'messages'),100,'group history bounded');
select is(social.message_history_page('c1111111-bbbb-4111-8111-111111111111',md5('experience-group-1')::uuid,true)->>'hasMore','true','group history paginated');
select is(jsonb_array_length(social.conversation_page('c1111111-bbbb-4111-8111-111111111111')->'conversations'),50,'combined list page bounded');
select set_config('test.experience_chat_cursor',(social.conversation_page('c1111111-bbbb-4111-8111-111111111111')->'conversations'->49)::text,true);
select is(jsonb_array_length(social.conversation_page('c1111111-bbbb-4111-8111-111111111111',
 (current_setting('test.experience_chat_cursor')::jsonb->>'last_message_at')::timestamptz,
 current_setting('test.experience_chat_cursor')::jsonb->>'id')->'conversations'),50,'combined list can page beyond first 100 total chats');
select set_config('test.experience_chat_cursor2',(social.conversation_page('c1111111-bbbb-4111-8111-111111111111',
 (current_setting('test.experience_chat_cursor')::jsonb->>'last_message_at')::timestamptz,
 current_setting('test.experience_chat_cursor')::jsonb->>'id')->'conversations'->49)::text,true);
select is(jsonb_array_length(social.conversation_page('c1111111-bbbb-4111-8111-111111111111',
 (current_setting('test.experience_chat_cursor2')::jsonb->>'last_message_at')::timestamptz,
 current_setting('test.experience_chat_cursor2')::jsonb->>'id')->'conversations'),2,'third page reaches chats beyond the old 100-chat ceiling');
select is(social.mutual_friends_page('c1111111-bbbb-4111-8111-111111111111','c2222222-bbbb-4222-8222-222222222222')->'items'->0->>'id','c3333333-bbbb-4333-8333-333333333333','mutual intersection computed in database');
select throws_ok($$select social.mutual_friends_page('c2222222-bbbb-4222-8222-222222222222','c1111111-bbbb-4111-8111-111111111111')$$,'42501',null,'cannot impersonate mutuals actor');
select throws_ok($$select * from private.member_presence$$,'42501',null,'presence table not directly readable');
select set_config('request.jwt.claim.sub','a3333333-bbbb-4333-8333-333333333333',true);
select throws_ok($$select social.message_history_page('c3333333-bbbb-4333-8333-333333333333','d1111111-bbbb-4111-8111-111111111111')$$,'42501',null,'nonparticipant cannot page direct messages');
select throws_ok($$select social.message_history_page('c3333333-bbbb-4333-8333-333333333333',md5('experience-group-1')::uuid,true)$$,'42501',null,'nonmember cannot page group messages');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','a1111111-bbbb-4111-8111-111111111111',true);
select lives_ok($$insert into storage.objects(bucket_id,name)
 select 'fursona-avatars','c1111111-bbbb-4111-8111-111111111111/quota-'||n||'.png' from generate_series(1,10) n$$,'ten uploads permitted');
select throws_ok($$insert into storage.objects(bucket_id,name) values
 ('fursona-avatars','c1111111-bbbb-4111-8111-111111111111/quota-11.png')$$,'PT429',null,'eleventh upload throttled');
reset role;
select set_config('request.jwt.claim.sub','',true);
insert into storage.objects(bucket_id,name)
 select 'fursona-avatars','c1111111-bbbb-4111-8111-111111111111/stored-'||n||'.png' from generate_series(1,54) n;
set local role authenticated;
select set_config('request.jwt.claim.sub','a1111111-bbbb-4111-8111-111111111111',true);
select throws_ok($$insert into storage.objects(bucket_id,name) values
 ('fursona-avatars','c1111111-bbbb-4111-8111-111111111111/over-storage-budget.png')$$,'54000',null,'per-account storage capped even with direct inserts');
reset role;
update core.accounts set status = 'suspended' where id = 'b1111111-bbbb-4111-8111-111111111111';
set local role authenticated;
select set_config('request.jwt.claim.sub','a1111111-bbbb-4111-8111-111111111111',true);
select throws_ok($$select social.sync_member_presence('c1111111-bbbb-4111-8111-111111111111')$$,'42501',null,'suspended heartbeat denied');
select throws_ok($$select social.conversation_page('c1111111-bbbb-4111-8111-111111111111')$$,'42501',null,'suspended conversation reads denied');
select set_config('request.jwt.claim.sub','a2222222-bbbb-4222-8222-222222222222',true);
select is(jsonb_array_length(social.mutual_friends_page('c2222222-bbbb-4222-8222-222222222222',
 'c1111111-bbbb-4111-8111-111111111111')->'items'),0,'suspended target relationships remain hidden');
reset role;
select * from finish();
rollback;
