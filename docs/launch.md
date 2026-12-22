# Public beta and launch

## Before opening signup

- Publish the welcome page, approved privacy notice and terms. Add a support
  contact and an incident-status link when there is a public destination for each.
- Define message, report and upload retention before offering account deletion
  and data export. Verify persona deletion and ownership transfer with multiple accounts.
- Configure production Auth email delivery and recovery. Verify redirects for
  the production domain. Apply abuse controls to signup and anonymous username
  checks at the gateway and confirm direct Data API requests obey the same limits.
- Assign a report owner and retention period. Give the operator the appropriate
  platform role and rehearse reporting and reviewing a message in
  **Settings → Messages** with separate member and administrator accounts.

## Operate the beta

- Add error monitoring, uptime and latency alerts. Keep credentials, cookies,
  profile private details and message content out of diagnostic logs.
- Test restoring database and Storage backups into an isolated environment.
  Keep a separate backup of Storage objects, including `conversation-media`.
- Test verified signup, recovery, persona switching and messaging with multiple
  authenticated accounts. Include reconnects, expired sessions, repeated
  requests, narrow screens, keyboard navigation and a screen reader.
- Verify message settings, unread alerts, group invitations, image uploads,
  recording and playback, and attachment access after leaving a group. Check
  browser push permission, delivery, and notification navigation on staging
  using the [web setup guide](../apps/web/README.md#message-uploads-and-push-alerts).
- Confirm that DMs, groups and the inbox refresh over private Realtime, including
  after a disconnect. Verify an open thread loses access when its member is
  removed. Record inbox and thread latency, refresh requests per active session,
  and Storage egress with representative group sizes and long threads.
- Record baseline inbox and image latency, Storage egress and messages requests
  per active session. Use those measurements to decide whether to generate
  common avatar and banner variants at upload time.

## Grow the community

Track aggregate conversion from verified signup to a completed profile and a
first meaningful interaction such as a mutual follow or an accepted conversation.
Track how quickly members discover and answer message requests before increasing invite volume.
Confirm billing, entitlement reconciliation and customer support before offering
paid subscriptions. Posts, galleries, and calls remain roadmap items.
