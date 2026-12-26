# TwiggyGenie

AI-powered food ordering platform with a Twiggy Commerce API, a Streamable HTTP MCP server (`/mcp`), and the Genie web agent.

## Monorepo Layout
- `apps/api`: Express + Drizzle ORM (`node:sqlite`) Commerce API & MCP Server (`/mcp`).
- `apps/genie`: Next.js + Vercel AI SDK streaming chat UI with inline tool traces, live cart panel, and SSE order tracking.
- `packages/shared`: Shared Zod schemas and TypeScript types.
- `evals/`: End-to-end evaluation harness (`evals/run.ts`) and results (`evals/results.md`).

## Setup
```bash
cp .env.example .env
npm install
npm run seed
```

Run the API + MCP server (port 4000):
```bash
npm run dev --workspace apps/api
```

Run Genie web app (port 3000):
```bash
npm run dev --workspace apps/genie
```

Run tests:
```bash
npm test --workspace apps/api
```

## Getting a Test Token
```bash
curl -X POST http://127.0.0.1:4000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```
Use the returned `token` as `Authorization: Bearer <token>` for `/api/*` and `/mcp`.

## Connecting to MCP (`/mcp`)
In **MCP Inspector** or **Claude Desktop** (Streamable HTTP):
- URL: `http://127.0.0.1:4000/mcp`
- Header: `Authorization: Bearer <token>`

## Evals
Run `npx tsx evals/run.ts` with the API server running. See [evals/results.md](evals/results.md) for the latest numbers.
