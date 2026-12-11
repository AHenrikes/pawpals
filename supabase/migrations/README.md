# Pawpals database baseline

This directory is the active, from-scratch database baseline for a new Supabase project.
The previous 18 migration files and a redundant profile-theme SQL snippet are
retained under `../archive/pre-consolidation-20261030/` for reference. They are
not applied by the Supabase CLI. The baseline represents the final schema after
those migrations,
including authentication, accounts, profiles, discovery, follows, and media.

## Migration order

1. `20261030010001_core.sql` defines account and profile data, private details,
   ownership helpers, search limits, triggers, and core access rules.
2. `20261030010002_social.sql` defines follow data, profile visibility, and social RPCs.
3. `20261030010003_api.sql` exposes the intentionally available public RPC wrappers.
4. `20261030010004_media.sql` creates private media buckets and Storage policies.
5. `20261030010006_atomic_profile_save.sql` saves profile fields and username changes in one database transaction.
6. `20261030010007_subscriber_visibility.sql` adds the subscriber-only enum value.
7. `20261030010008_profile_subscriptions.sql` adds trusted subscription entitlements and separates subscriber and follower access.
8. `20261030010009_public_profile_metadata.sql` exposes profile details and media to signed-in users while retaining post visibility rules.
9. `20261031010001_current_profile_media.sql` limits other members' media reads to images currently referenced by active profiles while preserving owner access to uploads.
10. `20261031010002_batch_profile_reads.sql` loads follow-list profiles in one database request.
11. `20261031010003_active_profile_readers.sql` enforces active or at-risk viewer status for profile RPCs and profile media, including direct Data API calls.
12. `20261031010004_active_social_readers.sql` applies the same viewer-status rule to direct follow and profile-stat reads.
13. `20261031010005_connections.sql` provides owner-only subscription lists and follower removal for the connections view.
14. `20261031010006_connection_search.sql` searches complete connection lists while preserving private-list ownership checks.
15. `20261101010001_direct_messages.sql` and `20261101010002_unstarted_conversations.sql` add private mutual-follow messaging.
16. `20261113010001_direct_message_rate_limit.sql` limits each account to 30 sent messages per minute, including direct RPC calls.
17. `20261115010001_message_requests_groups.sql` adds recipient-approved message requests and mutual-only group conversations with membership-checked RPCs.
18. `20261113010002_profile_theme_app.sql` lets a fursona follow each visitor's app theme.

Add future schema changes as new, dated migrations. Do not edit these baseline
files after a project has applied them. A database that already applied the old
18-file history cannot accept this baseline through `db push` as an additive
upgrade. Back up that database and make a separate migration-history cutover plan.
This includes the existing local database: do not reset it without preserving any
data you need.

Only `core`, `social`, and `public` are exposed through the Data API. Sensitive
account details remain in the unexposed `private` schema.
Profile RPCs, search, and media require an active or at-risk account. Anonymous access
is limited to Auth flows and username availability during sign-up. Future public
pages should use explicit routes and separate, intentionally public data.
The web proxy keeps an explicit public URL allowlist; placing a page in a
Next.js `(public)` route group alone does not bypass the app's auth guard.

`private.account_details` is the stored record. `core.account_private_details` is
its API view, with the same owner-only RLS and the UI's `firstname`, `lastname`,
and `dob` names. Authenticated users may update only those three view columns.
`age_verified_at` records a completed verification; a database trigger then locks
the legal name and date of birth. A future verification service must compare
submitted identity details with the account before setting this timestamp.
Account `updated_at` is null until a real change, including a change to private
details. A real edit on the creation day can legitimately have that same date.
`at_risk` is a warning status and retains ordinary account access.

Email and phone edits go through Supabase Auth. Pending values stay out of the
account record; an Auth database trigger copies the contact method only after
confirmation. The email flow uses secure email change, which is already enabled
in `config.toml`. Phone changes require a configured SMS provider in local and
hosted Supabase Auth. Keep the phone provider disabled until delivery credentials
are available, then enable it and test an OTP end to end. Phone numbers must be
entered in international format. A database trigger rejects a phone number that
is already pending verification on another user.

Subscriber-only posts use `social.profile_subscriptions` as an access entitlement.
Only a trusted service role can grant, renew, or revoke it. It must be connected to
a verified billing lifecycle before subscriptions can be purchased. The interface
currently explains that subscriptions are unavailable. Existing `followers_only`
profiles become `private` during migration so they retain follower-based access.
The legacy enum value remains in PostgreSQL for compatibility but is rejected by
the new constraint.
All signed-in users can view profile details, including the bio, avatar, banner,
and social links. The `can_view_content` RPC field is reserved for post access:
public posts are available to signed-in users, subscriber-only posts require an
active entitlement, and private posts require an accepted follow. Posts are not
implemented yet. No profile metadata should be gated by this field.

## Profile search

Profile search requires an active or at-risk account. Terms are trimmed and must
contain 3–50 characters. `%` and `_` are literal characters. The database limits
each account to 20 searches in a one-minute window, including direct RPC
calls, and the web route returns HTTP 429 with `Retry-After: 60` when the limit is
reached. Trigram GIN indexes support substring matching on usernames and display
names. The rate-limit table keeps one counter per account and is private.

## Acting fursona

`core.accounts.default_fursona_id` is only a fallback. The acting identity is
device/session state, not a global database flag. Requests that act as a fursona
must send its UUID explicitly to an RPC. Future reads of private posts may
send `x-acting-fursona-id`; ownership is still verified by the database.

## Media paths

- Avatar/banner object names: `{fursona_id}/{file_name}`
- Avatar and banner buckets are private. Rows store application media paths such as
  `/api/media/fursona-avatars/{fursona_id}/{file_name}`. The media route reads
  through the request's Supabase session. Storage policies allow active or
  at-risk members to read images currently referenced by active profiles.

## Applying to a new project

```bash
supabase db reset --local
supabase test db --local
```

`db push` applies migrations; it is not a backup command. For an existing project,
create a backup and cutover plan instead of treating this baseline as additive.

## Member experience improvements (2026-12-07)

`20261207010001_member_experience.sql` is an additive migration for existing
projects. Apply it alongside the matching web changes; the new messaging API
requires its RPCs. Validation during development uses rolled-back transactions,
not a database reset or an automatic production deployment.

- Presence is server-stamped, expires after 150 seconds, and is shared only with
  mutual followers. Nonmutual or unavailable activity is shown as unknown.
- Chat lists use 50-item cursor pages; message history uses 100-item pages.
  Both use timestamp plus ID cursors so tied timestamps do not lose records.
- Mutual-friend intersections are computed over the full follow graph, with
  20-item pages, rather than intersecting two first-page lists in the browser.
- Profile media uploads are limited to 10/minute and 64 stored objects/account
  across both buckets. The existing 5 MiB/object limit still applies. Successful
  profile replacement removes its old upload; failed saves clean up new uploads.
  Any leftover unreferenced objects must be removed through the Storage API,
  never by deleting Storage metadata directly.
- Web thumbnails use static WebP (including GIF uploads), a 16-megapixel input
  limit, at most four concurrent transforms/process, and a bounded 16 MiB
  per-process derivative cache. Storage authorization precedes cache lookup.
  Original downloads retain their original format.

## Media search hardening (2026-12-10)

Apply [20261210010002_media_search_rate_limit.sql](./20261210010002_media_search_rate_limit.sql)
before deploying the matching web routes. Both GIF and sticker searches require
its `public.check_media_search_rate_limit()` RPC for a shared limit. During rollout,
a missing RPC uses a bounded per-process fallback rather than breaking media search.
Other database errors still fail closed. The fallback is not a distributed limiter.
The shared limit is 60 searches per authenticated user per minute across personas
and application instances. The private counter is deleted with the auth user.

The web routes validate pages (1–100), bound upstream requests to eight seconds,
prefer small previews, and omit upstream errors from logs because they may
contain the API key. Run [the rate-limit test](../tests/media_search_rate_limit.sql)
with the existing database test suite before deploying.

## Clear chat history (2026-12-10)

Apply [20261210010003_clear_message_history.sql](./20261210010003_clear_message_history.sql)
to enable **Clear chat for me**. It stores a visibility cutoff per persona and
conversation, not a global deletion. Paginated and legacy readers, previews, and
unread counts exclude cleared messages; other participants retain their history.
New messages remain visible. Missing RPCs return an actionable HTTP 503 rather
than claiming that history was cleared.

Run [clear-message-history tests](../tests/clear_message_history.sql) with the
database suite before deploying. No live database is modified by web builds.

## Required tests before production

- concurrent fifth-fursona creation
- suspended-account writes through direct Data API calls
- acting with another account's fursona ID
- authenticated profile reads and public, subscriber-only, and private post access checks
- follow request and unfollow behavior
- username uniqueness and cooldown enforcement
