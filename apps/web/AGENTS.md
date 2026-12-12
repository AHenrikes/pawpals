<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->


## Application boundaries

- Use local Next.js documentation for the installed version and the
  [root instructions](../../AGENTS.md) for product design and verification.
- Pages are server components by default. Keep browser state and interactivity
  in client components and use a fresh server Supabase client per request.
- Profiles and member features require authentication. The Supabase proxy owns
  the public allowlist. The web proxy handles the `/@username` route alias.
- Resolve conversation access and participant details from the authenticated API.
  Keep private responses out of shared caches.
- Link to routes that exist. Use approved product and policy copy.
