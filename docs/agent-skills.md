# Pawpall agent skills

## Database

| Skill                                                                                                          | Use in Pawpall                                                                                                                                                                   | Status    |
| -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| [`supabase-postgres-best-practices`](https://skills.sh/supabase/agent-skills/supabase-postgres-best-practices) | Review SQL migrations, indexes, query performance, and row-level security. See the [database runbook](../supabase/migrations/README.md) for Pawpall's account and fursona rules. | Installed |

## Web development

| Skill                                                                                                   | Use in Pawpall                                                                                                                       | Status    |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | --------- |
| [`vercel-react-best-practices`](https://skills.sh/vercel-labs/agent-skills/vercel-react-best-practices) | Review React rendering, Next.js data fetching, and bundle size in `apps/web`.                                                        | Installed |
| [`shadcn`](https://skills.sh/shadcn-ui/ui/shadcn)                                                       | Compose and customize components using the [web configuration](../apps/web/components.json) and [shared UI package](../packages/ui). | Installed |

The upstream shadcn skill includes a directive to run `npx shadcn@latest info --json` when loaded by agents that support shell directives. The [Socket audit](https://www.skills.sh/shadcn-ui/ui/shadcn/security/socket) flags the unpinned CLI version.

## Frontend design

| Skill                                                                                   | Use in Pawpall                                                                                                            | Status    |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | --------- |
| [`frontend-design`](https://skills.sh/anthropics/skills/frontend-design)                | Develop a distinctive visual direction for a new page or a redesign, including typography, palette, and layout.           | Skipped   |
| [`ui-ux-pro-max`](https://skills.sh/nextlevelbuilder/ui-ux-pro-max-skill/ui-ux-pro-max) | Review existing screens for accessibility, responsive behavior, interaction patterns, and consistency with the shared UI. | Installed |

Both skills guide layout, typography, and visual design. Pawpall uses UI/UX Pro Max for its guidance on existing screens.

## Animation

| Skill                                                           | Use in Pawpall                                                                                                                                                                          | Status    |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| [Motion skill for Framer](https://www.framer.com/skills/motion) | Reference for entrance timing and grouping. Its implementation instructions use Framer's site builder.                                                                                  | Reference |
| [Motion AI Kit](https://motion.dev/docs/ai-kit)                 | An option for work with Pawpall's React animation library. The [Codex installer](https://github.com/motiondivision/ai-kit#install) adds the Motion skill and configures its MCP server. | Deferred  |

## Debugging

| Skill                                                                             | Use in Pawpall                                                                              | Status    |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | --------- |
| [`systematic-debugging`](https://skills.sh/obra/superpowers/systematic-debugging) | Reproduce bugs and trace their cause across the UI, API, and database before changing code. | Installed |

## Install for Codex

The project-scoped install uses `.agents/skills/` and records its sources in `skills-lock.json`. Run these commands from the repository root to add the selected skills. See the [Skills CLI reference](https://github.com/vercel-labs/skills/blob/main/docs/commands.md#skills-add) for options.

```bash
npx skills add supabase/agent-skills --skill supabase-postgres-best-practices --agent codex
npx skills add vercel-labs/agent-skills --skill vercel-react-best-practices --agent codex
npx skills add obra/superpowers --skill systematic-debugging --agent codex
npx skills add shadcn-ui/ui --skill shadcn --agent codex
npx skills add nextlevelbuilder/ui-ux-pro-max-skill --skill ui-ux-pro-max --agent codex
```
