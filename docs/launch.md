# Public beta and launch

## Before opening signup

- Publish the welcome page, approved privacy notice and terms. Add a support
  contact and an incident-status link when there is a public destination for each.
- Define message, report and upload retention before offering account deletion
  and data export. Verify persona deletion and ownership transfer with multiple accounts.
- Configure production Auth email delivery and recovery. Verify redirects for
  the production domain. Apply abuse controls to signup and anonymous username
  checks at the gateway and confirm direct Data API requests obey the same limits.
- Give the moderation team access to a private review workflow. For an internal
  beta, authorized database operators can review the pending records in
  `private.message_reports` and set `resolved_at` after disposition. Assign an
  owner and retention period before the first external cohort.

## Operate the beta

- Add error monitoring, uptime and latency alerts. Keep credentials, cookies,
  profile private details and message content out of diagnostic logs.
- Test restoring database and Storage backups into an isolated environment.
- Test verified signup, recovery, persona switching and messaging with multiple
  authenticated accounts. Include reconnects, expired sessions, repeated
  requests, narrow screens, keyboard navigation and a screen reader.
- Record baseline inbox and image latency, Storage egress and messages requests
  per active session. Use those measurements to decide whether to generate
  common avatar and banner variants at upload time.

## Grow the community

Track aggregate conversion from verified signup to a completed profile and a
first meaningful interaction such as a mutual follow or an accepted conversation.
Add useful request and unread notifications before increasing invite volume.
Confirm billing, entitlement reconciliation and customer support before offering
paid subscriptions. Posts, galleries, attachments and calls remain roadmap items.
