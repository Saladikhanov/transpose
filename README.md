# Transpose

Rebuild any flow in your design system, including the states the screenshots don't show.

> Work in progress. See [the spec](.sdd/specs/000-mvp.md) for the plan.

## Run it locally

1. Install Node 24 or later, pnpm 12 or later, and Docker.
2. Copy `.env.example` to `.env`. For local AI calls, set `GEMINI_API_KEY`. Tests need no key.
3. Run `pnpm install`.
4. Run `docker compose up -d db`, then `pnpm db:migrate`.
5. Run `pnpm check`.
6. Run `pnpm dev`. The API answers on `http://localhost:4000/api/health`.

## License

MIT
