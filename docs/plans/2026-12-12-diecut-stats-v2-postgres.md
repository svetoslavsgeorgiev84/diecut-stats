# DieCut Stats v2.0 PostgreSQL Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the v1.6 browser archive with a PostgreSQL-backed application that preserves its production analytics and planning behavior, protects order numbers on the server, and can move between Supabase PostgreSQL 17 and the Impress internal server through configuration plus database backup and restore.

**Architecture:** Keep React/Vite as the web client, add a TypeScript Fastify API, and use portable PostgreSQL 17 SQL migrations in `db/migrations/`. The API authenticates guest/admin roles, applies the corresponding PostgreSQL role and row policies per transaction, and returns a guest projection that has no `order_number` field. Docker Compose runs `db`, `api`, and Nginx `web`; the API connects through `DATABASE_URL` in either environment.

**Tech Stack:** React 19, TypeScript, Vite, Fastify, `pg`, PostgreSQL 17, Docker Compose, Nginx, Vitest, PapaParse.

**Spec:** Requirements from the user's 2026-12-12 request, captured in the Design Decisions and Global Constraints below.

## Design Decisions

- **API:** Use Fastify with a PostgreSQL driver. The existing app has no API layer; one API keeps PIN verification, role assignment, request validation, and response shaping consistent across hosted and self-hosted PostgreSQL. PostgREST is not selected because the existing PIN-based guest/admin behavior needs a role-aware authentication boundary in front of the database.
- **Schema delivery:** Use plain SQL migrations in `db/migrations/`, runnable against a direct PostgreSQL connection. Keep migrations free of Supabase-only functions and extensions so they also run on vanilla `postgres:17`.
- **Role behavior:** Preserve the two roles and login gate, but verify credentials in the API and replace the browser-held PIN with a short-lived bearer session. Store only configured, slow password hashes and token-signing secrets in environment secrets; never embed them in Vite assets.
- **Order number:** Enforce guest/admin access in PostgreSQL and in API response types. Guest queries and DTOs omit `order_number`; admin queries include it. RLS controls row access, while column privileges / role-specific views control the sensitive column.
- **Historical unknowns:** Old CSV rows do not contain operator, shift, `is_new_die`, or `has_pertinax`. Import those values as `NULL` and display/filter them as unknown; never turn missing historical values into `false`, zero, or a guessed operator/shift.
- **v1.6 fields omitted from the requested column list:** Also persist the raw run number and reported run count because v1.6 uses them in the table/search and reported-runs KPI. Keep computed items and row speed derived from source values, following v1.6 formulas.
- **Planning indicators:** Keep the existing new-die setup percentile behavior (P75 new / P30 existing with at least three observations; otherwise the current median multiplier), and use known `is_new_die` historical setup flags as a stronger match before the existing fallback. Include `has_pertinax` in the planner's exact speed match; when fewer than three known matches exist, fall back through the existing match levels without treating unknown as false. Show a pertinax input in the planning form.
- **CSV/legacy compatibility:** Reuse the current `parseProductionCsv` behavior for CSV input. The one-off importer also decrypts version-1 `tiraji.enc` with a PIN read interactively, then sends its CSV through that same parser. Keep raw source row and validation warnings linked to an import batch for reconciliation.
- **OCR preparation:** Add `ocr_scans` metadata, verification status, confidence and extracted JSON fields now. Store the original scan bytes in PostgreSQL (`bytea`) so a database dump carries the records and scans together; constrain upload size in the future API.
- **v1.6 behavior to preserve:** Skip CSV rows with a blank date; keep nonblank invalid dates as records with warnings; a setup-only row has a valid date, blank sheets cell, and null sheets; checkmark flags are true only for the exact accepted checkmark; setup time is reported duration minus run duration (or reported/run duration for setup-only rows); KPI weighted speed is total production sheets / positive production run hours; planning retains items-per-sheet buckets, minimum sample size 3, fallback levels, P30/P75 setup estimates, and upward rounding to five-minute increments.

## Global Constraints

- PostgreSQL target is major version `17`; Docker database image is `postgres:17`.
- Docker Compose services are named `db`, `api`, and `web`.
- `production_runs.shift_number` is `1`, `2`, or `NULL` when unknown.
- `production_runs.source_type` is `csv_import`, `manual`, or `ocr`.
- Processes include `die_cutting` initially and allow `offset`, `laminate`, and `hot_foil` later.
- Machines are linked to processes and carry `supports_pallet_loading`, `supports_waste`, and `sort_order` configuration.
- Guests can use analytics and view production rows, but must never receive `order_number`; admins can see/search it and import or edit records.
- Do not log PINs, session tokens, database credentials, order numbers, or full production payloads.
- Database migrations and application queries must not depend on Supabase-only services; deployment environment configuration may supply different connection strings and secrets.
- Preserve v1.6 calculations and import validation. Historical missing facts remain unknown.
- The versioned import path must accept `.csv` and the existing version-1 `tiraji.enc` archive and be safe to run twice on the same input.

## Review Focus

- Guest traffic, including direct API calls and search/filter combinations, never includes `order_number`; test the guest SQL role and serialized JSON, not only column visibility.
- Null historical fields (`operator_id`, `shift_number`, `is_new_die`, `has_pertinax`) remain unknown and do not silently become zero/false; test import and planner fallback.
- CSV date/number/duration anomalies and setup-only rows preserve parser warnings and v1.6 metric behavior; test against characterization fixtures.
- Duplicate or interrupted import does not duplicate runs or leave a partial batch; test same-checksum rerun and rollback on a bad row.
- Hosted and Docker PostgreSQL 17 use the same migrations, constraints, grants, and restore procedure; run schema and access integration checks against both connection targets before cutover.

## File Map

- `db/migrations/`: versioned, vanilla PostgreSQL DDL, seed data, constraints, grants, RLS policies and role-specific views.
- `server/src/`: Fastify entry point, configuration, authentication, PostgreSQL transaction/role binding, repositories, route schemas and DTOs.
- `server/test/`: API, authorization, repository and migration integration tests.
- `scripts/import-production.ts`: one-off CSV/encrypted-archive importer and reconciliation output.
- `src/api/`: typed browser API client and guest/admin DTO mapping.
- `src/types/production.ts`, `src/App.tsx`, `src/components/`, `src/utils/`: v1.6 UI and calculations adapted to API-fed records and new indicators.
- `docker-compose.yml`, `web/nginx.conf`, `Dockerfile.api`, `Dockerfile.web`, `.env.example`: portable deployment wiring; secrets remain in ignored local `.env` or deployment secret storage.
- `docs/`: operating, migration, backup/restore and cutover instructions.

---

### Task 1: Add v1.6 characterization coverage and a test runner

**Files:**
- Modify: `package.json`
- Create: `vitest.config.ts`
- Create: `src/utils/csvParser.test.ts`
- Create: `src/utils/metrics.test.ts`
- Create: `src/utils/planningEngine.test.ts`
- Create: `src/test/fixtures/production-v1.csv`

**Interfaces:**
- Produces test fixtures and executable v1.6 behavior baselines used by later import and UI tasks.

- [ ] **Step 1: Add characterization tests for CSV normalization** asserting blank-date rows are skipped, invalid nonblank dates are retained with `INVALID_DATE`, comma/dot number formats parse as today, duration formats retain current rules, exact checkmarks alone set flags, and setup-only classification matches the current parser.
- [ ] **Step 2: Run the CSV characterization tests** with `npm test -- src/utils/csvParser.test.ts`; confirm they pass against the unchanged parser.
- [ ] **Step 3: Add metric characterization tests** for production/setup-only counts, weighted sheet speed, reported-run count, setup duration extraction, and factor comparison inputs.
- [ ] **Step 4: Add planning characterization tests** for the three items-per-sheet buckets, minimum sample size 3, fallback order, P30/P75 setup estimates, and five-minute upward rounding.
- [ ] **Step 5: Run all characterization tests** with `npm test`; confirm the baseline passes before the data-source refactor.

### Task 2: Create PostgreSQL 17 migrations and seed catalogs

**Files:**
- Create: `db/migrations/001_core_schema.sql`
- Create: `db/migrations/002_roles_and_access.sql`
- Create: `db/migrations/003_initial_catalogs.sql`
- Create: `server/src/db/migrate.ts`
- Modify: `package.json`
- Create: `server/test/db/schema.integration.test.ts`

**Interfaces:**
- Produces migration command `npm run db:migrate` and tables `processes`, `machines`, `operators`, `materials`, `import_batches`, `import_row_issues`, `production_runs`, `ocr_scans`.
- `production_runs` includes the requested fields plus `run_number`, `reported_run_count`, `source_row_number`, `import_batch_id`, and timestamps for v1.6 compatibility and traceability.

- [ ] **Step 1: Write a failing schema integration test** that applies migrations to a clean PostgreSQL 17 database and asserts tables, foreign keys, unique constraints, checks, indexes, and migration history exist.
- [ ] **Step 2: Run that test against a clean PostgreSQL 17 instance**; confirm failure identifies missing migrations/schema objects.
- [ ] **Step 3: Implement migrations** with: process code and measurement unit; process-linked machines with feature flags and sort order; operators with nullable `default_shift`; unique normalized material names; import batches unique by source SHA-256; `import_row_issues` linked to batch and source row; production fields and foreign keys; nullable historical indicators; `shift_number IN (1,2)`; source type check; confidence range check; and OCR scan status, `bytea` document, checksum, extraction JSON, verification actor and timestamps.
- [ ] **Step 4: Seed initial die-cutting process and known machine names** from the v1.6 dataset (including `SH-1060SE`, `МТ`, and `ГТ` when present) plus operator codes `С.Г.` and `Г.И.`; leave unknown feature settings/default shifts explicit or nullable rather than guessing.
- [ ] **Step 5: Implement idempotent migration runner** that reads `DATABASE_URL`, refuses a non-PostgreSQL-17 server, applies each SQL migration once in a transaction, and reports the applied migration names.
- [ ] **Step 6: Run migration and schema tests**; confirm a second migration run is a no-op and all catalog codes are unique.

### Task 3: Enforce guest/admin database access

**Files:**
- Modify: `db/migrations/002_roles_and_access.sql`
- Create: `server/test/db/production-run-access.integration.test.ts`
- Create: `server/src/db/withDatabaseRole.ts`

**Interfaces:**
- `withDatabaseRole<T>(role: 'guest' | 'admin', work: (client: PoolClient) => Promise<T>): Promise<T>` starts one transaction, applies the matching database role for that transaction, runs `work`, and always commits/rolls back and releases the client.
- Guest database projection omits `order_number`; admin projection includes it.

- [ ] **Step 1: Write failing tests** proving guest cannot select `production_runs.order_number`, guest RLS permits intended production rows, admin can read order numbers, and role state does not leak between pooled transactions.
- [ ] **Step 2: Run the tests**; confirm the unconfigured schema/role fails the guest privilege assertions.
- [ ] **Step 3: Add least-privilege PostgreSQL roles, RLS policies, and invoker-secure role-specific views**; grant guest only the required non-sensitive columns and grant admin the complete production projection.
- [ ] **Step 4: Implement transaction-scoped role binding** with a fixed allowlist (`guest`, `admin`) and transaction-local role setting; reject any role outside the allowlist and do not interpolate client-controlled role names.
- [ ] **Step 5: Run access tests using real PostgreSQL roles**; assert guest JSON/projection has no `order_number` property and no direct SQL path can select the protected column.

### Task 4: Build API configuration, authentication and route contracts

**Files:**
- Create: `server/src/config.ts`
- Create: `server/src/auth/session.ts`
- Create: `server/src/auth/routes.ts`
- Create: `server/src/app.ts`
- Create: `server/src/index.ts`
- Create: `server/src/routes/productionRuns.ts`
- Create: `server/src/routes/catalogs.ts`
- Create: `server/src/routes/adminImport.ts`
- Create: `server/src/types/api.ts`
- Create: `server/test/auth.test.ts`
- Create: `server/test/routes/productionRuns.test.ts`
- Modify: `package.json`

**Interfaces:**
- `POST /api/auth/session` accepts `{ pin: string }` and returns `{ token: string, role: 'guest' | 'admin', expiresAt: string }` or a generic 401.
- `GET /api/auth/session` validates a bearer token and returns `{ role, expiresAt }`.
- `GET /api/production-runs` accepts `startDate`, `endDate`, `machineId`, `materialId`, `isNewDie`, `hasPertinax`, and `search`; returns `{ records, totalRows, minDateIso, maxDateIso, warnings }` using role-specific DTOs. `warnings` are mapped from persisted import issues and retain the current `WarningsPanel` shape.
- `GET /api/catalogs` returns authorized process, machine, material and operator options without sensitive fields.
- `POST /api/admin/imports/csv` accepts an admin-only CSV upload; mutations are authenticated and validated server-side.
- `GuestProductionRunDto` deliberately has no `orderNumber`; `AdminProductionRunDto` extends the guest DTO with `orderNumber: string | null`.

- [ ] **Step 1: Write failing auth tests** for guest/admin configured PIN hashes, invalid input, token expiry, role claim integrity, rate limiting, and generic failure responses.
- [ ] **Step 2: Run auth tests**; confirm missing API/auth behavior fails as expected.
- [ ] **Step 3: Add Fastify app and validated environment configuration** including `DATABASE_URL`, guest/admin PIN hashes, token secret, allowed origin, and upload limit; refuse startup when required secrets or PG17 connection validation fail.
- [ ] **Step 4: Implement backend PIN verification and short-lived signed sessions**; hashes and signing key must be read only by the API, use constant-time hash comparison, apply rate limiting, and never persist the PIN in browser storage.
- [ ] **Step 5: Implement run/catalog/import route schemas and role-specific serialization**; admin mutations require admin session on every request.
- [ ] **Step 6: Write/run API route tests** asserting guest request/search/filter results have no order number, admin results do, and guest mutation attempts return 403 without database changes.

### Task 5: Implement PostgreSQL repositories with v1.6-compatible records

**Files:**
- Create: `server/src/repositories/productionRuns.ts`
- Create: `server/src/repositories/catalogs.ts`
- Create: `server/src/mappers/productionRunDto.ts`
- Create: `server/test/repositories/productionRuns.integration.test.ts`

**Interfaces:**
- `listProductionRuns(filters: ProductionRunFilters, role: UserRole): Promise<GuestProductionRunDto[] | AdminProductionRunDto[]>` runs through `withDatabaseRole` and applies date, machine, material, indicator, and text filters.
- `createProductionRuns(batchId: string, rows: readonly ParsedProductionRow[]): Promise<{ inserted: number; skipped: number }>` is transactional and preserves nullable inputs.

- [ ] **Step 1: Write repository integration tests** for date/machine/material/text filters, tri-state indicator filters, date-null rows, setup-only records and role-based order-number projection.
- [ ] **Step 2: Run tests** and confirm the repository is absent.
- [ ] **Step 3: Implement queries with explicit selected columns**; do not use `SELECT *`; use parameterized values and stable ordering by date, source row and id.
- [ ] **Step 4: Map database rows to the existing normalized record shape**: ISO date/month keys, computed items when both inputs are known, row speed only for positive run duration, and all current source fields including run number and reported count.
- [ ] **Step 5: Implement atomic batch inserts and catalog upserts**; preserve empty or invalid values as `NULL` plus recorded validation issues, never coerce missing values to zero.
- [ ] **Step 6: Run repository integration tests**; compare mapper outputs with characterization fixture expectations.

### Task 6: Create idempotent CSV and `tiraji.enc` importer

**Files:**
- Create: `scripts/import-production.ts`
- Create: `scripts/legacyArchive.ts`
- Create: `scripts/import-production.test.ts`
- Modify: `package.json`
- Modify: `server/src/repositories/productionRuns.ts`

**Interfaces:**
- Command: `npm run db:import -- --source <path> [--dry-run]`.
- `readLegacyArchive(serialized: string, pin: string): Promise<{ csvText: string; fileName: string }>` supports archive envelope version 1 and rejects malformed/unsupported envelopes.
- `importProductionFile(sourcePath: string, options: { dryRun: boolean }): Promise<ImportSummary>` reports file hash, parsed row count, inserted/skipped counts, warnings and reconciliation totals without printing source values. Archive PIN is requested only through a non-echoing prompt.

- [ ] **Step 1: Write importer tests** for plain CSV, a synthetic v1 encrypted archive, incorrect PIN, unsupported archive version, missing required columns, duplicate source checksum and malformed row rollback.
- [ ] **Step 2: Run importer tests** and confirm the importer is not implemented.
- [ ] **Step 3: Implement v1 archive decryption in Node crypto** using the existing version-1 PBKDF2/AES-GCM envelope; read the PIN through a non-echoing prompt and never accept it in process arguments or log output.
- [ ] **Step 4: Pass decrypted/plain CSV through `parseProductionCsv`** and persist the parser's normalized values and validation issues in `import_row_issues`, preserving `source_row_number`, setup-only detection, reported run count and all v1.6 flag semantics.
- [ ] **Step 5: Implement dry-run, checksum deduplication and one-transaction import**; duplicate checksum is a successful no-op, and any failed batch leaves no partial production rows.
- [ ] **Step 6: Print safe reconciliation output**: source filename, checksum, parsed/inserted/skipped counts, warning count, date span, total sheets, total production hours and weighted speed; do not print order numbers or raw rows.
- [ ] **Step 7: Run importer tests** and manually compare dry-run versus committed import summaries on a non-production copy of the source archive/CSV before cutover.

### Task 7: Add browser API client and server-backed session handling

**Files:**
- Create: `src/api/client.ts`
- Create: `src/api/productionRuns.ts`
- Modify: `src/types/production.ts`
- Modify: `src/components/PinGateModal.tsx`
- Modify: `src/utils/cryptoArchive.ts`
- Modify: `src/App.tsx`
- Create: `src/api/client.test.ts`

**Interfaces:**
- `createSession(pin: string): Promise<AuthSession>` calls `POST /api/auth/session`.
- `fetchProductionRuns(filters: ApiProductionFilters, session: AuthSession): Promise<readonly NormalizedProductionRecord[]>` maps server DTOs; guest DTO typing has no order-number property.
- Browser session storage holds `{ token, role, expiresAt }`, never the PIN.

- [ ] **Step 1: Write failing API-client tests** for bearer header, generic 401 handling, guest/admin DTO decoding, and absent guest order number.
- [ ] **Step 2: Implement typed fetch client** with `/api` relative base URL, JSON/error handling, abort support and bearer token attachment.
- [ ] **Step 3: Change PIN gate to call the API** and store only token/role/expiry in `sessionStorage`; clear expired/invalid sessions and return to the existing lock screen.
- [ ] **Step 4: Remove browser authentication from `cryptoArchive.ts`** after the importer is implemented; remove the encrypted local cache, public archive fetch and archive download behavior from `App.tsx` and admin upload controls.
- [ ] **Step 5: Load records and catalogs from the API** while retaining current loading/error/empty states and role-aware planning references.
- [ ] **Step 6: Run client tests** and inspect request/response fixtures to confirm no guest payload contains the protected field.

### Task 8: Preserve filters and analytics with new nullable indicators

**Files:**
- Modify: `src/types/production.ts`
- Modify: `src/utils/metrics.ts`
- Modify: `src/components/FilterBar.tsx`
- Modify: `src/i18n/translations.ts`
- Modify: `src/App.tsx`
- Modify: `src/components/RecordsTable.tsx`
- Modify: `src/components/PlanningPage.tsx`
- Create: `src/utils/metrics-v2.test.ts`

**Interfaces:**
- `FilterState` gains `isNewDie: '' | 'true' | 'false'` and `hasPertinax: '' | 'true' | 'false'` (`''` means no filter).
- `NormalizedProductionRecord` gains `isNewDie: boolean | null`, `hasPertinax: boolean | null`, `shiftNumber: 1 | 2 | null`, nullable operator identity, `sourceType`, `ocrConfidence`, and `notes`.
- `filterRecords` applies a selected boolean only to records with that known value; `NULL` does not match either explicit choice.

- [ ] **Step 1: Write failing tests** for filter-all, true, false and unknown behavior for both indicators, including reset behavior and unchanged v1.6 metric totals when both are null.
- [ ] **Step 2: Add Bulgarian and English labels/options** to `FilterBar` and ensure active filter/reset state includes both indicators.
- [ ] **Step 3: Update table/planning reference rows** to display `is_new_die` and `has_pertinax` as checked, unchecked, or unknown consistently with existing locale formatting.
- [ ] **Step 4: Keep existing KPI formulas unchanged**; add new factor breakdowns only if required by existing factor-comparison UI, and never count null as false for a selected indicator.
- [ ] **Step 5: Run filter/metric/UI tests** and verify all v1.6 aggregate values match the characterization fixtures.

### Task 9: Extend run planning to use the 2027 indicators

**Files:**
- Modify: `src/types/production.ts`
- Modify: `src/utils/planningEngine.ts`
- Modify: `src/components/PlanningPage.tsx`
- Modify: `src/i18n/translations.ts`
- Modify: `src/utils/planningEngine.test.ts`

**Interfaces:**
- `PlanningInput` gains `hasPertinax: boolean`; existing `toolType: 'new' | 'existing'` remains the user-facing selector and maps to new-die setup matching.
- `estimateProductionJob(records, input)` and `compareMachinesForJob(records, input)` preserve current return types and sample/fallback conventions.

- [ ] **Step 1: Add failing planner tests** proving new die selects known matching setup observations when at least 3 exist, falls back to existing machine/material/bucket rules when legacy flags are null or sample is too small, and still uses P75/P30 plus current small-sample multipliers.
- [ ] **Step 2: Add failing pertinax tests** proving known equal pertinax state is included in the exact speed level, unknown history is not treated as false, and insufficient exact sample falls back to the existing levels and confidence behavior.
- [ ] **Step 3: Add `hasPertinax` checkbox to the planning form** and ensure queued estimates retain that input; add the pertinax column to admin reference rows.
- [ ] **Step 4: Update setup and speed matching** with deterministic, documented fallback order while keeping existing bucket thresholds, minimum sample size 3, P30/P75 quantiles and five-minute rounding intact.
- [ ] **Step 5: Run planner tests** including machine comparison and legacy fixture cases; compare baseline estimates for records without the new indicator data.

### Task 10: Add admin record import and controlled manual entry

**Files:**
- Modify: `src/components/FileUploadBar.tsx`
- Create: `src/components/ProductionRunForm.tsx`
- Modify: `src/App.tsx`
- Modify: `server/src/routes/adminImport.ts`
- Modify: `server/src/routes/productionRuns.ts`
- Create: `server/test/routes/admin-mutations.test.ts`

**Interfaces:**
- Admin-only CSV upload submits to `/api/admin/imports/csv` and returns an import summary.
- Admin-only `POST /api/production-runs` accepts validated manual fields, including nullable operator/shift/material, new-die and pertinax indicators, and writes `source_type='manual'`.

- [ ] **Step 1: Write failing authorization and validation tests** for guest CSV/manual writes, admin upload with parser warnings, invalid shift, invalid foreign keys and successful manual insert.
- [ ] **Step 2: Implement admin upload response** with safe summary and no archive generation/download.
- [ ] **Step 3: Implement manual record form and API validation** with catalog-driven machine/material/operator selectors and explicit unknown state for optional historical fields.
- [ ] **Step 4: Run route/UI tests**; assert the database is unchanged on guest or invalid requests and `source_type` values match the source of each row.

### Task 11: Package the three-service Docker deployment

**Files:**
- Create: `docker-compose.yml`
- Create: `Dockerfile.api`
- Create: `Dockerfile.web`
- Create: `web/nginx.conf`
- Create: `.env.example`
- Modify: `.gitignore`
- Modify: `package.json`
- Create: `server/test/deployment/compose.integration.test.ts`

**Interfaces:**
- `docker compose up --build` starts `db` (`postgres:17`), `api` (TypeScript/Node runtime), and `web` (Nginx).
- Nginx serves the SPA and proxies `/api/` to `api`; the browser uses the same relative API path in both environments.
- API reads `DATABASE_URL`; local compose and Supabase deployment supply different values without a frontend rebuild.

- [ ] **Step 1: Write deployment smoke checks** for Compose service names, DB health dependency, API health endpoint, Nginx SPA fallback, and `/api` proxy.
- [ ] **Step 2: Add multi-stage Dockerfiles and Compose health checks**; persist only the PostgreSQL data volume and do not publish the database port to all interfaces by default.
- [ ] **Step 3: Add `.env.example` with names only** and ensure `.env`, secrets, dumps, CSVs and `tiraji.enc` cannot be committed accidentally.
- [ ] **Step 4: Add runtime migration command and health endpoint**; API reports readiness only after DB connection and migrations are valid.
- [ ] **Step 5: Run Docker smoke checks** for local database start, app/API health, guest/admin login, and API reads.

### Task 12: Document cloud setup, backup/restore and cutover

**Files:**
- Modify: `README.md`
- Create: `docs/deployment.md`
- Create: `docs/data-migration.md`
- Create: `docs/security.md`

**Interfaces:**
- `docs/data-migration.md` is the runbook for import dry-run, import, checksum reconciliation, backup, restore, verification and cutover.
- `docs/deployment.md` describes Supabase PostgreSQL 17 connection setup and internal Docker deployment using the same API image and migrations.

- [ ] **Step 1: Document required environment values and Supabase PostgreSQL 17 preflight** (`SHOW server_version`, SSL connection configuration, migrations and role/grant checks).
- [ ] **Step 2: Document one-time importer use** for CSV and v1 `tiraji.enc`, non-echo PIN prompt, dry-run, warning interpretation, and duplicate protection.
- [ ] **Step 3: Document `pg_dump` / `pg_restore`** using custom-format dump, matching PostgreSQL 17 client tools, role/owner handling, restore verification and rollback point.
- [ ] **Step 4: Document internal cutover**: provision secrets, restore verified dump to `postgres:17`, update `DATABASE_URL`, start Compose, validate guest/admin access and metrics, then retain the source archive/dump according to company retention policy.
- [ ] **Step 5: Document security boundary** and clearly state that the v1.6 client-side encrypted public archive is not the v2 access-control mechanism; never migrate its embedded guest credential into API secrets.
- [ ] **Step 6: Review docs against a fresh empty database and a restored copy**; ensure every command uses placeholders and does not expose real credentials or production rows.

### Task 13: End-to-end compatibility and release gate

**Files:**
- Create: `server/test/e2e/v2-compatibility.test.ts`
- Modify: `package.json`
- Modify: `README.md`

**Interfaces:**
- Release gate covers import-to-database-to-API-to-UI with guest/admin sessions and stable v1.6 analytics/planning outputs.

- [ ] **Step 1: Build a synthetic end-to-end dataset** containing valid and invalid dates, setup-only rows, all existing flags, null historical fields, both new indicators, order numbers, and duplicate source file content.
- [ ] **Step 2: Assert import reconciliation** and expected row counts, date bounds, weighted speed, setup metrics and reported run totals.
- [ ] **Step 3: Assert guest end-to-end view** can filter and calculate analytics/planning while never receiving, searching, or rendering order numbers.
- [ ] **Step 4: Assert admin end-to-end view** can see/search order numbers, import a new CSV, and enter a manual run.
- [ ] **Step 5: Assert restore portability** by dumping the test DB, restoring into a fresh PostgreSQL 17 database, and repeating catalog, RLS, OCR metadata and metric checks.
- [ ] **Step 6: Run the complete verification commands** (`npm test`, `npm run build`, migration integration suite, Compose smoke suite) and resolve all failures before marking v2.0 deployable.

## Self-Review Checklist

- **Spec coverage:** PostgreSQL 17/Supabase portability and Docker services: Tasks 2, 11, 12, 13. Relational process/machine/operator/material/run/OCR schema: Task 2. Guest/admin order-number protection: Tasks 3, 4, 5, 7, 13. New indicators in filtering/planning: Tasks 8 and 9. Historical CSV/archive import: Task 6. Admin uploads/manual records: Task 10. v1.6 compatibility: Tasks 1, 5, 6, 8, 9, 13.
- **Step scan:** Each task has a concrete failing behavior, implementation, and independent verification; integration tasks use actual PostgreSQL 17/Compose.
- **Type consistency:** API DTO names, `UserRole`, `NormalizedProductionRecord`, `FilterState`, and `PlanningInput` are defined before later consumer tasks.
- **Review focus:** All five failure modes have coverage in named integration/characterization tests and release checks.
- **Proportion:** The plan decomposes this cross-cutting migration without prescribing function bodies already determined by interfaces and existing v1.6 behavior.
