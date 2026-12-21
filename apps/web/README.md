# Pawpals web app

The app offers sign-up, sign-in, account recovery and email confirmation.
Profiles, search, settings and messaging are available to signed-in members.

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

## Verification

Use the [repository checks](../../README.md#verify-changes). For messaging
changes, test with two accounts and distinct active personas.
