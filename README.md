# MS StoneLine

**Marble & Tile Business Manager** — an offline Android app for stone and tile dealers. Customers, job sites, stock, billing, quotations, purchases, staff, expenses and reports, all stored on the phone. No account, no internet.

Built on the RetailX CRM stack and structure: Expo SDK 58 · React Native 0.88 · TypeScript (strict) · expo-router · expo-sqlite · Ed25519 offline licensing.

## What it does
| Area | Features |
|---|---|
| **Sales** | Bills with search or barcode scan, stock deducted automatically, partial payments, due dates, discount and tax, PDF invoices and WhatsApp share. Quotations (draft → sent → accepted) that convert to a bill in one tap. |
| **Customers** | Ledger statement (PDF), lump-sum payment settles the oldest bills first (extra stays as credit), WhatsApp payment reminder. |
| **Sites** | Per-job stages (measurement → handover), before/after photos, **job profit** = billed − material cost − attended labour − site expenses. |
| **Stock** | Materials and services, units (sq ft, box, slab…), cost/price/margin, low-stock alerts, stock history, barcodes. |
| **Tile calculator** | Areas, door/column deductions, wastage %, tile size → sq ft, pieces and boxes. Works inside bills and sites. |
| **Operations** | Suppliers and purchases (stock up, cost price updates, what you owe), staff attendance calendar, daily/monthly wages, advances. |
| **Money** | Expenses (linkable to sites), receivables with aging (not due / 1–30 / 31–60 / 60+), reports with profit, trends, top customers. |
| **Data** | Encrypted backup/restore (merge or replace), CSV export/import, **import of the old StoneLine web-app backup**. PIN + biometric lock, screenshot protection. |

## Licensing (same system as RetailX CRM)
- `src/license/config.ts` holds `PROJECT_CODE = "ms-stoneline"` and `PUBLIC_KEY_HEX`.
- **Before building a release you must paste the Ed25519 *public* key of the `ms-stoneline` project** (create the project in your License Hub with `src/license/permissions.json`). While it is empty the app shows “license not configured” and never opens — by design. Never commit the private key.
- Device ID format: `MSStoneLine-XXXX-XXXX-XXXX`. A RetailX CRM license is rejected (different project code).
- Feature flags (`quotations.manage`, `sites.tracker`, `billing.scanner`, `purchases.manage`, `employees.manage`, `tools.calculator`, `reports.view`, `print.pdf`, `data.importExport`, `data.backup`) are all on by default and can be turned off per license.

## Run / build
```bash
npm install --legacy-peer-deps
npm run typecheck   # tsc
npm test            # repo, backup + legacy import, license, analytics, csv, theme
npx expo start --android
```
APK: push to GitHub — `.github/workflows/apk-build.yml` generates icons, typechecks, tests, runs `expo prebuild` and `gradle assembleRelease`, and publishes the APK. Package id: `com.retailx.stoneline`.

## Importing the old StoneLine web app
In the old app export its data as JSON, then in the new app: **More → Backup & restore → Choose backup file**. Customers, sites, items, bills + items + payments, quotations, suppliers, purchases, staff ledgers and expenses are added (nothing is deleted). Bills are renumbered `INV-0001…`; old “contracts” become accepted quotations with their terms in the notes.

## Layout
```
src/app/        screens (expo-router): (tabs)/ Home · Customers · Sales · Stock · More, plus bill, quotation, site, supplier, employee, reports…
src/db/         schema.ts (migrations), repo.ts (all SQL), backupCore.ts (backup + legacy import), types.ts
src/lib/        analytics (pure, tested), pdf, csv, theme, notify, files, lock, backupCrypto
src/license/    Ed25519 verification, device ID, gate, permissions
src/ui/         kit + domain components, pickers, scanner, calculator
tests/          node:sqlite based tests (no emulator needed)
```

Built by RetailX Solution · 03286575000
