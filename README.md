# DieCut Stats v2.2.1

An internal application for analyzing die-cutting production and planning work. The stack includes a React 19 client, a Fastify API, and PostgreSQL 17.

## DieCut Stats v2.2.1 highlights

- **Admin entry and CSV import:** The separate admin module at `#/entry` supports manual production entry and CSV imports. Duration fields use `HH:MM` clock inputs, run numbers are assigned automatically when a record is saved, and the active operator catalog contains `С.Г.` and `Г.И.`.
- **Die tool parameters:** `Die #` and an extensible `Complexity` level (`Standard` / `Complex`) are stored in the database, shown in the data table, included in SH-1060SE complexity analysis, and used by the planning engine.
- **Node.js native ESM:** Server API types are isolated under `server/src`, so the backend does not need runtime imports from client-side type modules.

## Access and data

`guest` users see aggregate analytics. `admin` users can also access the detailed records table, order numbers, reference historical runs, CSV imports, and manual entry. These details are not exposed to guests.

Missing historical values for `is_new_die`, `has_pertinax`, `die_number`, and `die_complexity` remain `NULL`; they are not treated as `false` or zero. The available indicators support analysis by process, machine, new die, pertinax, and shifts 1 and 2. Having an indicator available does not mean production records for a given year have been entered.

## Development with Supabase

The API loads `.env.test` and then `.env`; environment variables already set in the process take precedence. Configure `DATABASE_URL` for PostgreSQL 17 in Supabase, along with `GUEST_PIN_HASH`, `ADMIN_PIN_HASH` (scrypt), `SESSION_TOKEN_SECRET` (at least 32 bytes), and `ALLOWED_ORIGIN` (usually `http://localhost:5173`). Do not commit files containing secrets.

```bash
npm ci
npm run db:migrate
```

Start the API and Vite in separate terminals:

```bash
npm run dev:api
npm run dev
```

Import a CSV file or a `tiraji.enc` archive:

```bash
npm run db:import -- --source "<path-to-file>" --dry-run
npm run db:import -- --source "<path-to-file>"
```

Review the `--dry-run` result first. For an archive, enter the PIN interactively; do not pass it as a command-line argument.

## Production server

Copy `.env.example` to `.env`, replace all example values with the organization's settings and secrets, then run:

```bash
docker compose up -d --build
```

Compose starts PostgreSQL 17 with a persistent volume, the API with migrations on startup, and Nginx for the frontend and `/api/` proxy. The database port is not published to the host.

See the [deployment guide](docs/deployment.md), [data migration and recovery guide](docs/data-migration.md), and [security guide](docs/security.md) for details.

## Verification

```bash
npm test
npm run typecheck:server
npm run build
```

PostgreSQL integration tests use `TEST_DATABASE_URL` when it is set.

## Authors

Svetoslav Georgiev, Gemini Hydrogen, and GPT Luna.
