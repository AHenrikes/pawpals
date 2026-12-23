# Pawpals web app

The app offers sign-up, sign-in, account recovery and email confirmation.
Profiles, search, settings and messaging are available to signed-in members.

## Source layout

| Path                | Contents                                                                 |
| ------------------- | ------------------------------------------------------------------------ |
| `app/`              | Next.js pages, layouts, and API routes                                   |
| `components/pages/` | Feature UI for messaging, profiles, settings, and auth                   |
| `components/ui/`    | App-wide compositions built from primitives in `packages/ui`             |
| `hooks/`            | Shared React hooks and feature hooks, including `hooks/social/messages/` |
| `lib/`              | API clients, configuration, and logic independent of React               |
| `types/`            | Data shapes shared by multiple modules                                   |

Within messaging, `components/pages/messages/composer/` owns drafting and its
controls, and `components/pages/messages/conversation-info/` owns the details
panel, group controls, and shared-content tabs.

## Local setup

1. From the repository root, install dependencies with `npm ci`.
2. Start Supabase and use the schema from the
   [database runbook](../../supabase/migrations/README.md).
3. Copy `.env.example` to `.env` in this directory and set
   `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_OR_ANON_KEY`.
   Set the server-only `KLIPY_API_KEY` to enable GIF and sticker search.
4. Run `npm run dev --workspace=@pawpals/web` from the repository root.

## Test on another device

The web UI targets Chrome and Edge 111+, Safari 16.4+, and Firefox 128+.
Fullscreen appears where the browser supports fullscreen for the page.

Set `NEXT_PUBLIC_SUPABASE_URL` to
`http://<development-machine-LAN-IP>:54321` and restart the web server. The
browser connects directly to Supabase, so both ports 3000 and 54321 must be
reachable from the device.

Add the LAN web URL and the `/confirm` and `/new-password` paths to
`[auth].additional_redirect_urls` in
[config.toml](../../supabase/config.toml). Restart local Supabase after changing
the configuration. Visit `http://<development-machine-LAN-IP>:3000` on the device.
If sign-in fails, check `http://<development-machine-LAN-IP>:54321/auth/v1/health`
from that device.

Microphone recording and browser push require a secure origin. For voice notes
on a phone, serve both the web app and the browser-facing Supabase API over HTTPS
with certificates trusted by the phone. Point `NEXT_PUBLIC_SUPABASE_URL` at that
HTTPS API, add the HTTPS web URLs to the auth redirect list above and restart
the web app. On the development machine, `http://localhost:3000` can also record.

## Verification

Use the [repository checks](../../README.md#verify-changes). For messaging
changes, test with two accounts and distinct active personas.

## Message uploads and push alerts

Set `SUPABASE_SERVICE_ROLE_KEY` in `apps/web/.env` for local development or in the
deployment's server environment. Use the `SERVICE_ROLE_KEY` from
`npx supabase status -o env` for the local stack or the server key from the hosted
project that matches `NEXT_PUBLIC_SUPABASE_URL`. Keep the key server-only.
Restart the local web server or redeploy after setting it. An unset key causes
both photo and voice uploads to return HTTP 503 with “Message uploads are
unavailable.” Apply the messaging migrations before starting the new web build.
Photos and voice notes accept up to 4 MB per message.

To enable browser push, provision a VAPID key pair with
`npm exec --workspace=@pawpals/web -- web-push generate-vapid-keys`. Set
`WEB_PUSH_PUBLIC_KEY`, `WEB_PUSH_PRIVATE_KEY`, and `WEB_PUSH_SUBJECT`. Use a
contact URL or a `mailto:` address for the subject. Set `CRON_SECRET` on the
web server. In Supabase Vault, store the web HTTPS origin as
`pawpals_web_origin` and the matching secret as `pawpals_message_cron_secret`.
Run the [Supabase Cron setup SQL](../../supabase/snippets/schedule_message_maintenance.sql).
The job runs every minute to retry alerts and remove unreferenced uploads after
a day. Message sends also try immediate delivery.

Check the Cron run and the HTTP result independently. Cron records when pg_net
queues the request. The web route returns an HTTP failure when it cannot process
the batch or clean up uploads. Alert on those failures, missing runs, and
repeated `Message notifications need attention` logs, which include retry and
exhaustion counts and the age of the oldest claimed job.

Enable push from **Settings → Messages** on each device. Push needs a secure
origin. On iOS and iPadOS, add Pawpals to the Home Screen and enable push from
there. The browser permission prompt appears when the member enables push.
