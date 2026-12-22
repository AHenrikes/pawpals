# Pawpals database runbook

## Layout

| Path                                             | Purpose                                                            |
| ------------------------------------------------ | ------------------------------------------------------------------ |
| [migrations](.)                                  | Active baseline and additive migrations, applied in filename order |
| [tests](../tests)                                | pgTAP tests with fixture data rolled back after each file          |
| [archive](../archive/pre-consolidation-20261030) | Historical pre-consolidation SQL outside the migration runner      |
| [config.toml](../config.toml)                    | Local Auth, Storage, Realtime and Data API settings                |

The October 30 baseline creates accounts, profiles, follows and media. Later
migrations extend that schema. A project that applied the pre-consolidation
history needs a separate migration-history cutover before using this baseline.

## Develop and release

- Start the local stack with `npx supabase start`. Use a disposable stack for a
  clean install. `npx supabase db reset` destroys the target's local data.
- Add a dated migration with a name that describes the behavior. Keep versions
  that may have been applied immutable. When retiring a feature, find callers,
  migrate existing values if needed, and remove tests for retired contracts or
  redirect them to the replacement.
- Run `npx supabase test db` with the full migration history. Test role and
  persona boundaries through the same SQL functions and policies the app uses.
- Before a shared deployment, review the target's migration list and backup.
  Apply the compatible database migrations before publishing the web changes.
  Verify search, sending, clearing, and group leave against that environment.
  Keep a backup and a tested restore procedure for destructive schema changes.

## Access and identities

- The Data API exposes `core`, `social`, and `public`. Keep sensitive tables in
  `private`. Authorize direct Data API access with grants, RLS or checked RPCs.
- Active and at-risk accounts have ordinary access. An acting fursona is chosen
  per browser session, with the account default as a fallback. Mutations check
  ownership of the supplied actor.
- Profile metadata is visible to signed-in members. The profile RPC's
  `can_view_content` field is for future posts. Private posts require an accepted
  follow, and subscriber-only posts require a trusted subscription entitlement.
- Private account details are stored in `private.account_details`. The
  owner-only API view exposes permitted account fields. Verified legal name and
  date of birth are locked after `age_verified_at` is set. Deliver email and
  phone changes through Supabase Auth and test confirmation in the target
  environment. Phone confirmation requires a configured SMS provider.
- Profile search uses a 3–50 character literal substring, trigram indexes and
  a database limit of 20 searches per account per minute. Anonymous availability
  checks are used by signup. Keep public routes on the explicit proxy allowlist.

## Messaging

- `conversation_page` uses a 50-row timestamp-and-ID cursor. Search matches
  names, usernames and the latest visible preview. `message_thread_page`
  returns the authorized summary with the latest page, older pages or changes
  since a message cursor. The page size is 100 messages.
- The messaging UI uses private Supabase Broadcast topics owned by the active
  persona. Postgres sends refresh signals for inbox and thread changes. The
  UI reloads through the authorized API and polls when Realtime is unavailable.
  Clear history and Delete for me are per persona and leave other participants'
  copies available. Legacy direct table reads and Postgres Changes honor both.
- Direct and group sends share the 30-message per account per minute limit.
  A client message ID allows a retry to return the same message. Reply sends
  validate the target and attach it in the same transaction. Apply
  [the atomic reply migration](20261221010001_atomic_message_replies.sql) before
  deploying the web build that uses it. Read
  acknowledgement identifies a specific message in the conversation.
- Message actions use the actor-checked `message_action` RPC. Authors may edit
  text for one minute after sending or delete their messages for everyone;
  recipients can hide messages for their own persona. Pins are per persona,
  and replies retain a reference to a message in the same conversation.
- Declining a direct request applies a 30-day cooldown from that sender account
  to the recipient account. Direct-message blocks are account-wide and prevent
  new direct messages in both directions. Existing shared groups remain
  accessible. A blocker can unblock from the existing direct conversation.
- Group owners transfer ownership on leave or persona deletion if another member
  remains. A deleted persona's authored group messages are removed by their
  sender foreign key. Other members' group history remains available.
- Conversation reports are stored in `private.message_reports`. The record
  contains the reporter, conversation ID and submitted details. One pending
  report per account and conversation is retained. The [launch runbook](../../docs/launch.md)
  covers review and retention.
- Presence is shared with mutual followers and expires after 150 seconds.
  Unknown activity is shown as unavailable.

- The December 21 messaging migrations add per-fursona preferences, inbox
  filters, group invitations, search, reactions, private attachments, and push.
  Apply `20261221010001` through `20261222010002` in order before deploying
  the matching web build. New group members see history from the time they
  accept. Existing members retain their prior history. The `admin` platform
  role can review message reports from the Messages settings section.
- The `conversation-media` bucket is private. The server validates media
  before upload and message sends link uploads inside a transaction. The
  file reader checks membership and per-fursona history visibility on each
  request. The message maintenance route removes old unreferenced uploads
  through the Storage API.

## Media

- Avatar and banner objects use `{fursona_id}/{file_name}` in private buckets.
  Members can read current media for an active profile. Owners can manage their
  uploads.
- Quotas allow up to 10 uploads per minute and 64 objects per account across
  both buckets. Objects are limited to 5 MiB. Clean up orphaned uploads through
  the Storage API so the object and its metadata are removed together.
- The web route uses statically decoded WebP thumbnails with a 16-megapixel
  input limit, four concurrent transforms and a bounded 16 MiB per-process cache.
  Direct image downloads keep the original format.
- Klipy requires a server-side `KLIPY_API_KEY`. The database limits sticker and
  GIF searches to 60 per account per minute. During deployment, a missing
  rate-limit RPC uses a bounded per-process fallback.

## December 12 migration order

1. [Retire legacy options](20261212010001_retire_legacy_profile_and_message_options.sql).
   Convert saved profile `app` themes to the existing dark default. Keep
   explicit light and dark values. Drop the four legacy inbox and history RPCs
   that the web app replaced.
2. [Preserve message history boundaries](20261212010002_message_history_integrity.sql).
   Apply clear-history cutoffs to direct reads, transfer group ownership when a
   persona is deleted, and add acknowledgement by message ID.
3. [Enforce messaging contact rules](20261212010003_message_contact_and_delivery.sql).
   Add blocking, the decline cooldown, member reports and idempotent sends.
4. [Unify inbox and thread reads](20261212010004_messaging_inbox_and_thread.sql).
   Share the authorized summary across search, pagination and deep links.
5. [Remove the constant reputation field](20261212010005_remove_constant_reputation_preference.sql).
   Reputation was already always visible. The profile RPCs still return
   `show_reputation: true` for compatibility. Older web builds that select the
   physical column need to be drained during this database-and-web rollout.
