begin;
select plan(47);

insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at) values
  ('a1111111-aaaa-4111-8111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'launch-a@example.test', now(), now()),
  ('a2222222-aaaa-4222-8222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'launch-b@example.test', now(), now()),
  ('a3333333-aaaa-4333-8333-333333333333', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'launch-admin@example.test', now(), now());
insert into core.accounts (id, user_id, platform_role) values
  ('b1111111-aaaa-4111-8111-111111111111', 'a1111111-aaaa-4111-8111-111111111111', 'user'),
  ('b2222222-aaaa-4222-8222-222222222222', 'a2222222-aaaa-4222-8222-222222222222', 'user'),
  ('b3333333-aaaa-4333-8333-333333333333', 'a3333333-aaaa-4333-8333-333333333333', 'admin');
insert into core.fursonas (id, account_id, username, display_name) values
  ('c1111111-aaaa-4111-8111-111111111111', 'b1111111-aaaa-4111-8111-111111111111', 'launch_a', 'A'),
  ('c2222222-aaaa-4222-8222-222222222222', 'b2222222-aaaa-4222-8222-222222222222', 'launch_b', 'B'),
  ('c3333333-aaaa-4333-8333-333333333333', 'b3333333-aaaa-4333-8333-333333333333', 'launch_admin', 'C');
select set_config('test.actor', 'c1111111-aaaa-4111-8111-111111111111', true);
select set_config('test.peer', 'c2222222-aaaa-4222-8222-222222222222', true);
select set_config('test.outsider', 'c3333333-aaaa-4333-8333-333333333333', true);
select set_config('test.chat', 'd1111111-aaaa-4111-8111-111111111111', true);
select set_config('test.group', 'd2222222-aaaa-4222-8222-222222222222', true);
select set_config('test.message', 'e1111111-aaaa-4111-8111-111111111111', true);
select set_config('test.attachment', 'e2222222-aaaa-4222-8222-222222222222', true);
select set_config('test.path', current_setting('test.actor') || '/' || current_setting('test.chat') || '/' || current_setting('test.attachment') || '.webp', true);
insert into social.conversations(id, fursona_a, fursona_b, created_by, accepted_at) values
  (current_setting('test.chat')::uuid, current_setting('test.actor')::uuid, current_setting('test.peer')::uuid, current_setting('test.actor')::uuid, now());
insert into social.direct_messages(id, conversation_id, sender_fursona_id, body) values
  (current_setting('test.message')::uuid, current_setting('test.chat')::uuid, current_setting('test.actor')::uuid, 'Find this illustration reference');
insert into social.message_groups(id, name, created_by) values (current_setting('test.group')::uuid, 'Sketch group', current_setting('test.actor')::uuid);
insert into social.message_group_members(group_id, fursona_id) values (current_setting('test.group')::uuid, current_setting('test.actor')::uuid);
insert into social.follows(follower_fursona_id, followed_fursona_id, status) values
  (current_setting('test.actor')::uuid, current_setting('test.peer')::uuid, 'accepted'),
  (current_setting('test.peer')::uuid, current_setting('test.actor')::uuid, 'accepted');
insert into storage.objects(bucket_id, name) values ('conversation-media', current_setting('test.path'));

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a2222222-aaaa-4222-8222-222222222222', true);
select is(social.message_preferences(current_setting('test.peer')::uuid)->>'direct_messages', 'requests', 'default keeps message requests');
select is(social.message_preferences(current_setting('test.peer')::uuid, '{"direct_messages":"off","show_previews":false}')->>'show_previews', 'false', 'preferences save for this fursona');
select throws_ok($$select social.message_preferences(current_setting('test.actor')::uuid, '{"alerts":"off"}')$$,
  '42501', null, 'cannot modify another fursona preferences');
select lives_ok($$select social.save_message_push_device(current_setting('test.peer')::uuid, 'https://fcm.googleapis.com/fcm/send/fixture-token', repeat('a',87), repeat('b',22))$$,
  'member can register a push device');
select lives_ok($$select social.set_message_chat_preferences(current_setting('test.peer')::uuid, current_setting('test.chat')::uuid, false, '{"pinned":true,"marked_unread":true}')$$, 'member can mark unread and pin');
select is(social.conversation_page(current_setting('test.peer')::uuid, null, null, null, null, 'unread', null)->'conversations'->0->>'pinned_chat', 'true', 'unread inbox includes the pinned conversation');
select is(social.find_conversation_messages(current_setting('test.peer')::uuid, current_setting('test.chat')::uuid, false, 'search', 'ILLUSTRATION', null, null, null)->'messages'->0->>'id', current_setting('test.message'), 'thread search finds visible text');
select lives_ok($$select social.message_action(current_setting('test.peer')::uuid, current_setting('test.chat')::uuid, false, current_setting('test.message')::uuid, 'pin')$$, 'member pins message');
select is(social.find_conversation_messages(current_setting('test.peer')::uuid, current_setting('test.chat')::uuid, false, 'pins', null, null, null, null)->'messages'->0->>'id', current_setting('test.message'), 'pin browser shows saved message');
select is(social.set_message_reaction(current_setting('test.peer')::uuid, current_setting('test.chat')::uuid, false, current_setting('test.message')::uuid, '👍', true)->0->>'mine', 'true', 'member reaction is applied');
select lives_ok($$select social.report_specific_message(current_setting('test.peer')::uuid, current_setting('test.chat')::uuid, false, current_setting('test.message')::uuid, 'Review this example')$$, 'member can report exact message');
select throws_ok($$select social.review_message_reports()$$, '42501', null, 'reports queue rejects ordinary members');
select throws_ok($$select social.claim_message_push_batch()$$, '42501', null, 'members cannot read delivery credentials or batch health');

select set_config('request.jwt.claim.sub', 'a3333333-aaaa-4333-8333-333333333333', true);
select throws_ok($$select social.open_conversation(current_setting('test.outsider')::uuid, current_setting('test.peer')::uuid)$$, '42501', null, 'Direct API cannot open new chat against privacy setting');
select throws_ok($$select social.find_conversation_messages(current_setting('test.outsider')::uuid, current_setting('test.chat')::uuid, false, 'search', 'illustration', null, null, null)$$, '42501', null, 'nonmember cannot search');
select is(social.review_message_reports()->0->>'message_excerpt', 'Find this illustration reference', 'moderator sees submitted evidence');
select is(jsonb_array_length(social.review_message_reports((social.review_message_reports()->0->>'id')::uuid)), 0, 'moderator can resolve report');
select is(social.can_read_conversation_media(current_setting('test.path')), false, 'nonmember cannot read attachment');

select set_config('request.jwt.claim.sub', 'a1111111-aaaa-4111-8111-111111111111', true);
select lives_ok($$select social.prepare_message_attachment(current_setting('test.actor')::uuid, current_setting('test.chat')::uuid, false)$$, 'sender can prepare upload in established chat despite request privacy');
select is(social.send_message_attachment(current_setting('test.actor')::uuid, current_setting('test.chat')::uuid, false, 'Photo', current_setting('test.attachment')::uuid, null, 'image', 'webp')->>'id', current_setting('test.attachment'), 'attachment atomically linked to sent message');
select is(social.send_message_attachment(current_setting('test.actor')::uuid, current_setting('test.chat')::uuid, false, 'Photo', current_setting('test.attachment')::uuid, null, 'image', 'webp')->>'id', current_setting('test.attachment'), 'attachment send retry keeps same message');
select is(social.find_conversation_messages(current_setting('test.actor')::uuid, current_setting('test.chat')::uuid, false, 'context', null, null, null, current_setting('test.message')::uuid)->'messages'->1->'reactions'->0->>'count', '1', 'jump context includes public reaction counts');
select lives_ok($$select social.manage_message_group_member(current_setting('test.actor')::uuid, current_setting('test.group')::uuid, current_setting('test.peer')::uuid, false)$$, 'group owner invites a mutual');
select is(social.message_group_info(current_setting('test.actor')::uuid, current_setting('test.group')::uuid)->'invitations'->0->>'id', current_setting('test.peer'), 'owner can see a pending invitation');
select lives_ok($$select social.cancel_message_group_invitation(current_setting('test.actor')::uuid, current_setting('test.group')::uuid, current_setting('test.peer')::uuid)$$, 'group owner can cancel pending invitation');
select is(jsonb_array_length(social.message_group_info(current_setting('test.actor')::uuid, current_setting('test.group')::uuid)->'invitations'), 0, 'canceled invitation no longer appears');
select lives_ok($$select social.manage_message_group_member(current_setting('test.actor')::uuid, current_setting('test.group')::uuid, current_setting('test.peer')::uuid, false)$$, 'group owner can send another invitation');


select set_config('request.jwt.claim.sub', 'a2222222-aaaa-4222-8222-222222222222', true);
select is(social.can_read_conversation_media(current_setting('test.path')), true, 'recipient can read attached file');
select is(social.conversation_page(current_setting('test.peer')::uuid, null, null, null, null, 'requests', null)->'groupInvitations'->0->>'name', 'Sketch group', 'inbox shows pending group invitation');
select throws_ok($$select social.find_conversation_messages(current_setting('test.peer')::uuid, current_setting('test.group')::uuid, true, 'pins', null, null, null, null)$$, '42501', null, 'invitation alone does not grant history access');
select lives_ok($$select social.respond_message_group_invitation(current_setting('test.peer')::uuid, current_setting('test.group')::uuid, true)$$, 'recipient accepts group invitation');
select lives_ok($$select social.acknowledge_message(current_setting('test.peer')::uuid, current_setting('test.chat')::uuid, false, current_setting('test.attachment')::uuid)$$, 'acknowledging the newest message clears the manual unread marker');
select is(social.conversation_page(current_setting('test.peer')::uuid, null, null, null, current_setting('test.chat'), null, null)->'conversations'->0->>'marked_unread', 'false', 'manual unread marker is cleared');
select lives_ok($$select social.clear_message_history(current_setting('test.peer')::uuid, current_setting('test.chat')::uuid, false)$$, 'recipient clears their chat');
select is(social.can_read_conversation_media(current_setting('test.path')), false, 'clearing history revokes attachment visibility');

select set_config('request.jwt.claim.sub', 'a1111111-aaaa-4111-8111-111111111111', true);
select lives_ok($$select social.manage_message_group_member(current_setting('test.actor')::uuid, current_setting('test.group')::uuid, current_setting('test.peer')::uuid, true)$$, 'group owner can remove member');
reset role;
set local role service_role;
select is(jsonb_array_length(social.claim_message_push()), 1, 'queued message alert remains claimable, accepted invitation is no longer sent');
reset role;
update private.message_push_queue set attempts = 4, available_at = now() where kind = 'message';
set local role service_role;
create temporary table push_health as select social.claim_message_push_batch() as batch;
select is((select (batch->>'exhausted')::int from push_health), 1, 'batch reports exhausted delivery retries');
select is((select jsonb_array_length(batch->'jobs') from push_health), 0, 'exhausted deliveries are dropped and accepted invitations are still skipped');
select is((select (batch->>'oldest_seconds')::int from push_health), 0, 'empty batch has zero queue age');
reset role;
select set_config('test.video', 'e3333333-aaaa-4333-8333-333333333333', true);
select set_config('test.video_path', current_setting('test.actor') || '/' || current_setting('test.chat') || '/' || current_setting('test.video') || '.video.mp4', true);
insert into storage.objects(bucket_id, name) values ('conversation-media', current_setting('test.video_path'));

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a3333333-aaaa-4333-8333-333333333333', true);
select throws_ok($$select social.send_message_attachment(current_setting('test.actor')::uuid, current_setting('test.chat')::uuid, false, 'Video', current_setting('test.video')::uuid, null, 'video', 'mp4')$$,
  '42501', null, 'video send still requires ownership of the sender');
select set_config('request.jwt.claim.sub', 'a1111111-aaaa-4111-8111-111111111111', true);
select throws_ok($$select social.send_message_attachment(current_setting('test.actor')::uuid, current_setting('test.chat')::uuid, false, 'Video', current_setting('test.video')::uuid, null, 'video', 'ogg')$$,
  '22023', null, 'video send rejects voice-only formats');
select is(social.send_message_attachment(current_setting('test.actor')::uuid, current_setting('test.chat')::uuid, false, 'Video', current_setting('test.video')::uuid, null, 'video', 'mp4')->>'id', current_setting('test.video'), 'video links the private object to the message');
select is(social.send_message_attachment(current_setting('test.actor')::uuid, current_setting('test.chat')::uuid, false, 'Video', current_setting('test.video')::uuid, null, 'video', 'mp4')->>'id', current_setting('test.video'), 'retry returns the same video message');
select is(social.find_conversation_messages(current_setting('test.actor')::uuid, current_setting('test.chat')::uuid, false, 'video', null, null, null, null)->'messages'->0->>'id', current_setting('test.video'), 'video filter includes the recording');
select set_config('request.jwt.claim.sub', 'a2222222-aaaa-4222-8222-222222222222', true);
select is(social.message_attachment_access(current_setting('test.peer')::uuid, current_setting('test.chat')::uuid, false, current_setting('test.video')::uuid)->>'kind', 'video', 'recipient can open the video');
select set_config('request.jwt.claim.sub', 'a3333333-aaaa-4333-8333-333333333333', true);
select is(social.can_read_conversation_media(current_setting('test.video_path')), false, 'nonmember cannot read the stored video');
reset role;
select * from finish();
rollback;
