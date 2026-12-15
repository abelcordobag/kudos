# kudos

Peer recognition for teams: give kudos with points from a monthly allowance and redeem the points you receive for rewards.

## Setup

Requires Node.js 22 or newer (CI runs on 24) and npm.

```bash
npm install
cp .env.example .env   # then fill in the values; .env is git-ignored
npm run dev            # http://localhost:3000
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run lint` | ESLint, including the architecture boundary of `lib/core` |
| `npm run typecheck` | TypeScript, no emit |
| `npm test` | Vitest unit tests |
| `npm run build` | Production build |

## Environment variables

Listed in [.env.example](.env.example): `DATABASE_PATH` (SQLite file), `LLM_PROVIDER` and `LLM_API_KEY` (monthly recap). Never commit real values.

## Architecture

Hexagonal (Ports & Adapters), enforced by lint. The full contract is in [CLAUDE.md](CLAUDE.md).

```
app/                         entry adapters (pages, server actions, route handlers)
lib/core/shared/             kernel: Result, DomainError, branded ids, IdentityProvider, Clock
lib/core/<context>/          domain, ports, use-cases: pure TypeScript
lib/infra/<context>/         adapters, named <Provider><PortName>.ts
lib/infra/composition/       makeContainer(), the only place adapters are instantiated
```

Contexts: `kudos`, `allowance`, `rewards`, `redemption`, `recap`, `user`.

The database is SQLite with Drizzle. The core does not know that: moving to Postgres means writing new adapters in `lib/infra` and changing the connection in the composition root.
