# Pawpals repository instructions

Use [AGENTS.md](../AGENTS.md) for repository conventions and
[apps/web/AGENTS.md](../apps/web/AGENTS.md) for Next.js and authentication
boundaries. Preserve the framework-managed blocks in both files.

- Reuse shared UI and Supabase helpers. Check access by the acting fursona at the
  database boundary and validate route inputs before calling RPCs.
- Follow the [database runbook](../supabase/migrations/README.md) for additive
  migrations, compatibility and SQL tests.
- Run the [verification commands](../README.md#verify-changes) for the affected
  workspaces. Exercise user-facing behavior end to end when changing a workflow.
