# Pawpals

Pawpals is a Next.js community app for creating fursonas, finding other members,
managing follows and sending direct or group messages.

## Start here

1. Use Node.js 22.22.2 or a later Node.js 22 release to match CI. Use npm 12.2.1, the version pinned in `package.json`, and install dependencies with `npm ci`.
2. Start the local Supabase stack and configure the web environment. Follow the
   [database runbook](supabase/migrations/README.md) and [web setup](apps/web/README.md).
3. From the repository root, run `npm run dev` and open `http://localhost:3000`.

| Path                                   | Owns                                                    |
| -------------------------------------- | ------------------------------------------------------- |
| [apps/web](apps/web)                   | Next.js routes, features and web tests                  |
| [packages/ui](packages/ui)             | Shared UI primitives                                    |
| [packages/supabase](packages/supabase) | Supabase server, browser and proxy clients              |
| [supabase](supabase)                   | Migration history, database configuration and SQL tests |
| [docs/roadmap.md](docs/roadmap.md)     | Product vision, current state and milestone checklists  |
| [docs/launch.md](docs/launch.md)       | Beta release and operations checklist                   |

## Verify changes

```sh
npm run lint
npm run check-types
npm run test --workspace=@pawpals/web
npx supabase test db
npm run build --workspace=@pawpals/web -- --webpack
```

The [CI workflow](.github/workflows/ci.yml) runs these checks with a local
Supabase stack. See [AGENTS.md](AGENTS.md) for repo conventions.
