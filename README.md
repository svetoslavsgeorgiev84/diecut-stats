# DieCut Stats v2.7.3

An internal application for analyzing die-cutting production and planning work. The stack includes a React 19 client, a Fastify API, and PostgreSQL 17.

## Сканиране на работен лист SH-1060SE

В раздел „Въвеждане“ администраторът може да снима [бланката V2](public/ocr/SH-1060SE-v2.pdf) и да прегледа до шест реда. Разпознаването става в браузъра. Преди запис проверете годината на ръка. Вижте [инструкциите за печат, сканиране и внедряване](docs/ocr.md).

## Key Features (v2.7.3)

- **Die Complexity Impact (`#/analytics`):** The SH-1060SE chart appears only when the active filters leave at least 100 valid production runs in either the Standard or Complex category. When the threshold is met, the chart shows both categories.

- **Save Confirmation Toasts (`#/entry`):** Successful manual and OCR saves display a toast that closes after four seconds or can be dismissed immediately. OCR confirmations report how many runs were saved. The manual form resets once to its defaults after a successful save, so refreshing the data or dismissing the toast preserves any entries started for the next run. A successful OCR save clears the scanned worksheet.

- **Smart Date Filter Synchronization (`#/analytics`, `#/data`):** Date filter bounds (`fromDate` / `toDate`) automatically synchronize when records are added, edited, imported, or deleted — expanding the end/start date when tracking the dataset edge while preserving manual historical ranges, clamping out-of-range selections on deletion (including shifting single-day selections to the nearest remaining date), and clearing both dates when the dataset becomes empty.

- **Duplicate Run Check (`#/entry`):** Submitting a new production run checks existing records for the same `Date + Order # + Operator` combination (ignoring empty order numbers) and opens a confirmation dialog showing matching run summaries (`Run #`, `Machine`, `Material`, `Sheets` / `Setup only`, `Run time`) with **Cancel** (`Escape`) and **Save anyway** actions.

- **1-Click Admin CSV Export (`#/data`):** Administrators can export the currently filtered records directly from the `#/data` table header (`Export CSV`), producing a `diecut-stats-export-YYYY-MM-DD.csv` file encoded in UTF-8 with BOM (`\uFEFF`) and CRLF (`\r\n`) line endings for direct opening in Windows Excel. The export respects active filters, preserves `NULL` values as empty cells, and includes all core and 2027 columns (`Operator`, `Shift`, `Die #`, `Complexity`, `New Die`, `Pertinax`, `Notes`) for full round-trip import compatibility.

- **Admin record editing and deletion (#/data):** Administrators can edit existing production runs in a prefilled modal and permanently delete a run only after reviewing its key details and confirming the action.

- **Redesigned Admin Entry Module (`#/entry`):** The form is organized into Basic Details, Quantities & Times, and Technical Parameters & Setup. Its date picker uses the localized format (`DD.MM.YYYY` in Bulgarian) while retaining the ISO `YYYY-MM-DD` value. A live header preview shows total pieces and weighted speed in sheets per hour, and all seven indicators use interactive chip toggles. `Order #` now follows Date, with `С.Г.` ordered before `Г.И.`. Hour input accepts two digits before moving focus and pads a single digit on blur; minutes clamp to `00–59`. Non-empty Sheets and Items per Sheet values must be positive integers. CSV import remains available to admins, and run numbers are assigned automatically when records are saved.
- **Shared Filters & Data Table (`#/analytics`, `#/data`):** Date, machine, process, material, operator, and shift filters stay synchronized between analytics and records. Operator choices prioritize `С.Г.` and `Г.И.`, then sort alphabetically. `New Die` and `Pertinax` remain boolean checkbox filters after all dropdowns. Table indicators show `✓` / `—` while preserving nullable historical records. The empty-state notice is left-aligned outside the horizontally scrollable table. Materials are weight-ordered from Paper through Laminated Chipboard, including Kraft Board and corrugated board types, across dropdowns and server catalogs.
- **Analytics & Planning Refinements (`#/analytics`, `#/planning`):** The SH-1060SE Factor Impact on Speed chart requires at least 10 production runs in each group. Die-Cut Sheets by Material sorts by sheet count descending. Indicator KPI cards use middle-dot (`·`) separators, and Planning uses a 70% / 30% desktop split.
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

Интеграционните тестове прилагат миграциите и записват тестови данни. Задайте `TEST_DATABASE_URL` в локалния `.env.test` само за отделна тестова база PostgreSQL 17. При липса на тази променлива тестовете с база се пропускат.

## Authors

Svetoslav Georgiev, Gemini Hydrogen, and GPT Luna.
