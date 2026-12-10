# DieCut Stats v1.6

A client-side web application for visualizing and analyzing production data from automatic and semi-automatic die-cutting machines, exported from Google Sheets (`.csv`). Runs **100% in the browser** with no external server or database.

🔗 **Live App (GitHub Pages):** [svetoslavsgeorgiev84.github.io/diecut-stats](https://svetoslavsgeorgiev84.github.io/diecut-stats/)

---

## Key Features (v1.6)

* **Dual-Role Password Access & Session Lock:**
  * Blurred lock screen (`backdrop-filter: blur`) with SHA-256 password hash verification.
  * Unlocked state persists in `sessionStorage` for the active browser tab (survives page refreshes and locks automatically when the tab is closed).
  * **Guest Role:** View filters, KPI cards, interactive charts, and loaded records; the **Order #** column is hidden.
  * **Admin Role:** Full access to the detailed records table, including **Order #**, `.csv` file uploads, local cache management, and encrypted archive export (`tiraji.enc`).
* **Client-Side Encryption (`Web Crypto API`):**
  * Uses `PBKDF2` + `AES-GCM` (256-bit) with dual key wrapping so a single `public/tiraji.enc` archive can be decrypted automatically by both Guest and Admin roles.
  * Uploading a new `.csv` as an Admin caches the encrypted archive in `localStorage` and allows one-click download of an updated `tiraji.enc` file.
* **Smart CSV Parser:**
  * Full UTF-8 (including BOM) support with automatic column mapping.
  * Automatically skips empty template rows without a date and surfaces validation warnings for malformed entries.
* **Analytics (`#/analytics`):**
  * Eight KPI cards in a 4×2 desktop grid, including the **Setup-to-Run Ratio**, average setup time, total setup time versus run time, and measured setup count.
  * Up to **9 interactive Chart.js charts**, including **Setup Analysis** with monthly trends and machine comparisons.
  * **Speed by Items per Sheet** groups `SH-1060SE` runs into `1–2`, `3–8`, and `9+` items per sheet. It sits beside **Factor Impact on Speed**; both charts hide automatically when machine filters select `МТ` or `ГТ` without `SH-1060SE` runs.
  * **Die-Cut Sheets by Material** appears at the bottom in a full-width, two-column view, with chart height adapted to the number of active materials.
  * Dataset-bounded `From` / `To` date filters initialize to the loaded data range and prevent dates outside that range. An `(i)` tooltip displays the active dataset date range. `SH-1060SE` appears first in the machine filter when available.
  * Interactive filtering by date range, machine, material, and text search; charts omit empty categories and zero-count legend items.
* **Dedicated Data Page (`#/data`):**
  * Header subtitle: **Loaded die-cutting records** (*Заредени записи от щанцоване*); table title: **Die-cutting run log** (*Регистър на тиражите*).
  * Displays 50 records per page with filters synchronized with the Analytics page and an `(i)` tooltip showing the loaded dataset date range.
  * Role-adapted search: Admins can search by order number, run number, material, or machine, and see the **Order #** column. For Guests, the column is hidden and search covers run number, material, or machine.
* **Interactive Credits Lightbox:** Clicking the author names in the footer opens a modal with the `SG_GH_GPTL.webp` photo.
* **Run Planning & Die-Cutting Schedule (`#/planning`):**
  * Estimates counter-bill and nest-preparation setup time from historical setup records and rounds estimates up to 5-minute increments. When the input has an items-per-sheet value, setup selection uses the `1–2`, `3–8`, and `9+` groups with a four-level fallback: machine + material + group, machine + group, machine + material, then all setup records for the machine. Group-specific levels require at least 3 records; existing-die estimates use P30 and new-die estimates use P75 when the sample permits.
  * Forecast speed also accounts for the `1–2`, `3–8`, and `9+` items-per-sheet groups, preferring at least 3 matching runs at each match level before falling back to that level without a group and then to a broader match. Machine comparisons use the same items-per-sheet input. The planner accounts for new dies versus dies already run on a flatbed and builds the **Die-cutting schedule plan**.
* **Bilingual & Responsive UI:**
  * Instant switching between **Bulgarian (BG)** and **English (EN)**.
  * Responsive layout optimized for both desktop and mobile viewports.

---

## Tech Stack

* **React 19** + **TypeScript** + **Vite**
* **Chart.js 4** (`react-chartjs-2`) — interactive data visualizations
* **PapaParse** — local in-browser CSV parsing
* **Web Crypto API** — native browser cryptography with zero third-party crypto dependencies
* **GitHub Actions** — automated build and deployment to GitHub Pages

---

## Local Development

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build
```

---

## Updating Production Data (`public/tiraji.enc`)

1. Open the application and unlock it using the Admin password.
2. Click **Choose CSV file** (or **Replace CSV file**) and select the latest export from Google Sheets.
3. Click **Download encrypted (`tiraji.enc`)** to save the newly encrypted archive.
4. Replace `public/tiraji.enc` in the repository and push to `main` — GitHub Actions will automatically deploy the updated dataset.

---

## Authors

Built by **Svetoslav Georgiev**, **Gemini Hydrogen** & **GPT Luna**.
