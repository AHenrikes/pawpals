# Pawpals product roadmap

## The product

Pawpals is a community-driven social app for furries. One account can create and switch between several fursonas, each with its own profile, connections and conversations. Over time, each fursona should also have its own posts, gallery and community memberships. Keep the active fursona visible wherever members post, reply or send a message so they can tell which identity other people will see.

Launch as a responsive website. On phones, use TikTok as a reference for quick navigation and a full-height Reels experience. On larger screens, use Discord as a reference for persistent navigation, workspace-style panes and rich profile cards. Use Telegram's inbox and conversation flow, Instagram's gallery browsing, Twitter's compact posts and Reddit's topic-based threads as interaction references. Give them one Pawpals visual language and a consistent set of controls.

Start the invite beta with profiles, discovery and chat. Add text and image sharing next, then pilot Reels. Grow into communities, art commissions, fursuit sales and creator subscriptions as members show what they use. Revisit installable web, desktop and mobile clients once there is a specific need the website struggles to meet.

## Current state

Snapshot from the repository on December 21, 2026. **In code** means the flow exists in this checkout. Hosting, production configuration and the deployed database still need release verification.

| Area                           | State   | What exists today                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Website and account access     | In code | Email signup, confirmation, sign-in and recovery. The signed-in web app has a mobile bottom bar and desktop sidebar. The [home dashboard](<../apps/web/app/(private)/(app)/page.tsx>) shows profile, search and settings shortcuts. Public welcome and policy pages still need to be wired up.                                                                                                   |
| Fursonas and discovery         | In code | Create, edit and switch fursonas. Profiles have avatars, banners, bios, links, themes, member search, follows and follow requests. Profiles are currently behind sign-in. See the [fursona routes](../apps/web/app/api/core/fursonas) and [profile components](../apps/web/components/pages/profile).                                                                                            |
| Messaging                      | In code | Direct requests, group chats, unread state, drafts, presence, replies, edit/delete, personal pins, clear history and conversation blocking/reporting. Direct chat uses Realtime and group chat polls. GIF and sticker search depends on a server-side Klipy key. See the [message UI](../apps/web/components/pages/messages) and [database runbook](../supabase/migrations/README.md#messaging). |
| Notifications and moderation   | Partial | The [notification bell](../apps/web/components/navigations/NotificationBell.tsx) handles follow requests. Message reports are stored privately. Broader notifications and a staffed review workflow are beta work.                                                                                                                                                                               |
| Profile cards and achievements | Partial | [Chat profile cards](../apps/web/components/pages/messages/ProfilePreviewCard.tsx) and [selectable profile badges](../apps/web/hooks/useAchievement.ts) exist. Achievements still need award rules and verification. The [reputation count](../supabase/migrations/20261031010004_active_social_readers.sql) is a constant zero.                                                                 |
| Publishing and discovery feed  | Planned | The [profile content tabs](../apps/web/components/pages/profile/ProfileContent.tsx) are placeholders. The app still needs publishing, galleries, a feed, threaded communities and Reels.                                                                                                                                                                                                         |
| Creator tools and funding      | Partial | The database has [subscription access records](../supabase/migrations/20261030010008_profile_subscriptions.sql), while profile settings say subscriptions are unavailable. Commissions, marketplace listings, creator billing, supporter recognition and member-published themes are future work.                                                                                                |
| Desktop and mobile clients     | Planned | The responsive browser app is the current client.                                                                                                                                                                                                                                                                                                                                                |

The baseline lint and type checks passed. Six of seven web test files passed. The [theme contrast tests](../apps/web/tests/themeContrast.test.mjs) failed for the destructive text color in light and dark themes. The local production build stopped at TypeScript configuration parsing, and the SQL tests could not connect to a local Supabase database. See the [launch checklist](launch.md) for deployment and operating work.

## Milestones

Use each unchecked item as a GitHub issue when it reaches the active milestone. Start with **invite access**, **report review** and **beta smoke tests**. Close issues after testing the stated behavior through the app. For changes to access rules, include a direct Data API or RPC regression check.

### M0 · Invite-only web beta

Let a small group create fursonas, find each other and start conversations on phones and desktops.

- [ ] **Invite access and public pages.** Publish a welcome page, community rules, approved privacy notice and terms, and a working support contact. Enforce invitations at signup, including direct signup attempts. Fix the placeholder footer links and hide unfinished profile tabs and the component showcase from beta navigation.
- [ ] **Identity and onboarding.** Guide a new member from email confirmation through their first fursona, search, follow and message request. Test creating and switching between two fursonas, including with another tab open. Verify the displayed identity and isolation of drafts, conversations and other private state. Provide a clear account and persona removal request path and verify group ownership transfer.
- [ ] **Report review and contact safety.** Name an owner, set a review schedule and rehearse a report from submission through resolution. Decide the beta age policy, content rules and appeals process. Verify request, block and report behavior across fursonas. Check that the account-wide DM block applies to new fursonas on the same account.
- [ ] **Beta smoke tests.** Fix the light and dark destructive-color contrast failures. Test verified signup, recovery, persona switching, follows, direct and group messages with two accounts. Include reconnects, expired sessions, retries, iOS Safari, Android Chrome, desktop keyboard and screen reader use.
- [ ] **Release and recovery.** Run the repository checks on the CI runtime and a disposable Supabase stack. Verify production Auth email and redirects, targeted migrations, signup abuse limits, error alerts and a backup restore in an isolated environment. Check the [launch checklist](launch.md) and [database runbook](../supabase/migrations/README.md#develop-and-release) before sending invites.
- [ ] **Seed the first cohort.** Invite a small group who already share an interest. Offer an introduction prompt and one place for feedback. Track verified signups, first fursonas, mutual follows or accepted conversations, return visits and report response time. Ask members what brought them back and what got in their way.

**Ready to invite** when signup is gated, two test accounts complete the core flows on mobile and desktop, and someone can handle support and reports. Expand in waves once the first group starts interacting and the team can keep up with moderation.

### M1 · Posts, galleries and wider beta

Give members something to share and a reason to return between chats. Start with text and images, a chronological home feed and a gallery on each fursona.

- [ ] **Publish as a fursona.** Ship text and image posts with a visible author, edit/delete, accessible image descriptions and a clear audience. Define which visibility options work for this release. Enforce access on the feed, profile and direct media reads. Test audience changes, deletion and attempts to read as another persona.
- [ ] **Home feed and profile gallery.** Show posts from followed fursonas, with a discovery path for empty feeds. Render the same image posts in the author's gallery. Add replies and likes once the basic publish and read flows work. Stage bookmarks and reposts after that.
- [ ] **Notifications.** Extend the existing follow-request bell with message requests, unread conversations and post replies. Keep alerts scoped to the intended fursona and honor mute preferences.
- [ ] **Content and account operations.** Extend report review to posts, profiles and media. Publish retention and support workflows for account deletion and data export. Verify deletion and access changes against uploads, feeds, deep links and other members' views. Decide whether any profiles or posts should be viewable while signed out.

**Ready for wider signup** when the cohort reliably publishes and finds posts, moderation can process content reports, and privacy holds across every entry point. Roll out to a larger invite wave before opening public signup.

### M2 · Reels pilot

Make short vertical clips the first major content expansion. Pilot with a few creators who can seed the feed so viewers have something to watch when they arrive.

- [ ] **Clip publishing.** Reuse the post, author, visibility and reporting model. Support an initial set of clip lengths and formats, background processing, thumbnails, captions, retry and deletion. Set upload and viewing budgets before inviting creators.
- [ ] **Mobile Reels view.** Build a vertical player with clear pause, mute, captions and next/previous controls. Provide keyboard and reduced-motion behavior, predictable playback on slow networks and a comfortable desktop view. Start with a simple recent or curated feed.
- [ ] **Measure the pilot.** Watch upload success, playback startup, repeat viewing, creator return rate, moderation load and media cost per active viewer. Set acceptable budgets from the pilot before opening uploads to everyone or building ranked recommendations.

### M3 · Topic communities

- [ ] **Run a few hosted communities.** Recruit volunteer hosts for topics such as art, suit making or local events. Ship membership, rules, threaded discussions, search and moderator roles. Reuse the post and report systems, and give hosts ways to pin, lock and remove threads.
- [ ] **Earned profile badges.** Use the existing profile card and badge display for server-granted milestones tied to verifiable activity. Start with clear criteria such as participation in the founding beta. Give members control over which earned badges appear.
- [ ] **Community feedback.** Let members suggest and discuss features. Publish which suggestions are being considered and the reasons for roadmap decisions.

**Ready for broader community creation** when the first hosts can keep discussions active, enforce their rules and hand off moderation when needed.

### M4 · Commissions, marketplace and reputation

- [ ] **Commission discovery.** Let artists show portfolio work, availability, starting prices, scope and turnaround. Give clients a structured brief that opens a request using the existing inbox. Pilot the workflow with artists and learn where each request stalls.
- [ ] **Commission delivery.** Add quote and acceptance records, revision expectations, delivery status and cancellation support when creators need them. Decide who handles disputes and how report evidence is retained before offering in-app payments.
- [ ] **Fursuit and gear listings.** Start with browsable listings with photos, condition, sizing, price and shipping region. Add seller controls and listing reports. Trial checkout and shipping only after someone owns seller onboarding, buyer support, refunds and disputes.
- [ ] **Reputation from completed work.** Start with feedback linked to completed commissions or orders once those records exist. Explain what each signal measures, prevent accounts from boosting themselves through alternate fursonas and give members a way to challenge abusive reviews. Tie eligibility to the underlying account and let the member-facing feedback appear on the relevant shop or fursona.

### M5 · Project funding and creator subscriptions

- [ ] **Support Pawpals.** An external Patreon page can launch earlier if members ask how to help. The proposed leaderboard would rank donors while keeping exact amounts private and give top donors a feature proposal perk. Rank still reveals relative spending. Start with an opt-in supporter badge on a chosen fursona, keep suggestions open to all members and consider a supporter feedback session as a perk.
- [ ] **Subscribe to a creator.** Pilot one benefit first, such as a subscriber-only gallery or post series. Use the existing account-to-fursona entitlement groundwork. Verify checkout, renewal, cancellation, refund, expiration and reconciliation, including immediate access changes on posts and media when an entitlement is revoked. Set up creator payouts and support before broad rollout.
- [ ] **Creator themes.** Try curated, shareable palettes built from supported theme settings. Preview and validate contrast, text readability and a reset path. Consider paid themes once there is evidence that members want to use or make them.

### M6 · Installable web, desktop and mobile clients

- [ ] **Choose the first client from usage.** Compare mobile and desktop return rates, support requests and repeated browser pain points. Pilot installable web and opt-in notifications where they solve a demonstrated need. Choose desktop if active members need a workspace for conversations and communities. Choose native mobile if regular phone users need better capture, upload or notifications than the web experience can provide.
- [ ] **Carry over the essentials.** Keep account recovery, persona switching, publishing, messaging and moderation consistent. Budget for updates, platform-specific accessibility and ongoing support before committing to another client.
