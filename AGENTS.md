<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": false` in the root `turbo.json` or `turbo.jsonc` to opt out; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.

<!-- END:turborepo-agent-rules -->

## Where changes belong

- Put feature code in `apps/web` and reusable UI primitives in `packages/ui`.
- Use the Supabase clients in `packages/supabase`. Keep authorization and
  persona ownership checks at the database boundary, including direct Data API calls.
- Add database changes as dated migrations. Follow the
  [database runbook](supabase/migrations/README.md) for cleanup, testing and rollout.
- Keep command and environment setup in the relevant README. Use
  [docs/launch.md](docs/launch.md) for product and operations readiness.

## Web UI

- Consult the repository's `modern-web-guidance` skill before changing HTML,
  CSS, accessibility, responsive behavior, forms or client-side interaction.
  Use the [Apple Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/)
  as inspiration for hierarchy, feedback and consistency across platforms.
- Prefer semantic HTML, native browser behavior and existing UI primitives.
  Adapt layouts to the viewport, container, orientation and input method.
- Keep visible keyboard focus and use text or semantics alongside color.
  Aim for 44 CSS pixel touch targets. Handle zoom, text scaling, high contrast,
  reduced motion and safe areas.
- Give controls clear loading, empty, success, error and disabled states where
  applicable. Verify keyboard order, accessible names and announcements, touch
  targets, reflow, contrast and fallbacks in the changed flows.

## Checks

Use the [root verification commands](README.md#verify-changes). For authorization
or schema changes, include a SQL regression check for the policy or RPC. Verify
stateful flows through their normal application entry points.
