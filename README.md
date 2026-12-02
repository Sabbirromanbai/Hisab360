# HISAB360

Personal business management software for a single owner, covering three
modules:

- **2026 Shamiti Management** — share records, installments, ACC, manual
  fines, bank & cash entries, Excel export, backup/restore.
- **JAHANGIR Trading** — products, purchases, sales, customers/suppliers,
  expenses and payments (stock = opening + purchases − sales; payments are
  never auto-allocated to invoices), backup/restore.
- **BL Ledger** — a simple money-in / money-out ledger, backup/restore.

Plus a dashboard overview, reports inside Trading, and settings with
Bangla/English language, dark/light theme, and an owner display name.

## Tech stack

Next.js (App Router) + TypeScript in a monorepo (`apps/web`, `packages/ui`),
MongoDB (native driver) with Better Auth for the single-owner account, and
LocalStorage as the offline-first working copy with cloud sync (below).

## Environment variables

Set these in `apps/web/.env.local` for local development and in the Vercel
project settings for production. Never commit real values.

| Name | Purpose |
| --- | --- |
| `MONGODB_URI` | MongoDB connection string (database name in code is `hisab360`). |
| `BETTER_AUTH_SECRET` | Secret used by Better Auth to sign sessions. |
| `BETTER_AUTH_URL` | Public base URL of the deployment. |

Without `MONGODB_URI` the app runs in local-only mode: no sign-in is
required and nothing syncs.

## Single-owner sign-up rule

HISAB360 has exactly **one** owner account. Registration is open only
while no user exists: on a fresh deployment, `/login` shows the
"Create the owner account" form (see `GET /api/auth/bootstrap`). As soon
as the account exists, sign-up is closed — the login page shows sign-in
only, and the server rejects further registrations
(`lib/auth-rules.ts`, enforced in the Better Auth sign-up hook).

## LocalStorage and cloud sync

The app is **offline-first**: each module keeps its working copy in
LocalStorage (`hisab360:shamiti:2026:v1`, `hisab360:jahangir:v1`,
`hisab360:ledger:v1`) and behaves exactly as before when signed out or
offline.

When the owner is signed in:

- On load, every module is reconciled with its server copy
  (`GET /api/data/<module>`, one document per user + module in the
  `module_data` collection, validated server-side with the same
  validators the LocalStorage layer uses).
- **Migration:** if the server has no copy yet and local data exists, the
  local data is uploaded — existing on-device records move to the cloud
  on first sign-in.
- Every local save is pushed to the server (debounced).
- **Conflict rule — newest wins:** each side carries a timestamp (local
  last-save time vs the server document's `updatedAt`). The newer copy
  wins; before a server copy replaces local data, the previous local
  value is kept under a `hisab360:sync:pre-sync-backup:<module>` key.
  See `apps/web/lib/sync/decide.ts` and `engine.ts`.

This removes the old limitation that records lived only on one device /
browser: sign in on another device and the same records appear. Per-module
JSON backup/restore remains available on each module page as an extra
safety net.

## Android app (personal use — no Play Store)

HISAB360 is a **personal app for the owner only**. It is not published
to the Play Store; use one of these two ways to put it on a phone:

> The launcher icon and native splash are vector drawables
> (`apps/web/android/.../res/drawable/ic_launcher_foreground.xml`), so
> the Android project needs no PNG assets. The web PNG icons in
> `apps/web/public/icons/` are generated from the SVG mark with
> `python3 apps/web/scripts/generate-icons.py` (needs Pillow).

### Option 1 — Install the PWA (easiest)

1. Open the live site in Chrome on the Android phone.
2. Menu → **Install app** (or "Add to Home screen").
3. The HISAB360 icon appears on the home screen and the app opens
   full-screen with the animated splash, just like a native app.

### Option 2 — APK from GitHub Actions

1. On GitHub, open **Actions → Android APK (debug) → Run workflow**
   (it also runs automatically when `apps/web/android/**` changes on
   `main`).
2. When the run finishes, download the **HISAB360-debug-apk** artifact.
3. Copy `app-debug.apk` to the phone and install it (allow "install
   from unknown sources" for your file manager when Android asks).
   The project lives in `apps/web/android` (Capacitor, app id
   `com.sabbir.hisab360`) and loads the live web app, so login and
   cloud sync work exactly as on the website.

### Offline behaviour

- A service worker (`apps/web/public/sw.js`) caches the app shell and
  every visited page, so the app opens and previously used screens
  work with no connection; a branded offline page appears for
  anything not cached yet.
- Records are LocalStorage-first: data entry works fully offline and
  saves on the device. A banner tells you when you are offline, and
  when the connection returns the app syncs to the cloud immediately.
- `/api/auth` is never cached; `/api/data` is network-only by design —
  LocalStorage is the single offline copy of the records.

## Development

```bash
npm install        # from the repository root (workspaces)
npm run dev        # turbo dev
npm run typecheck  # TypeScript across workspaces
npm run lint
npm --workspace=web test   # node test suite in apps/web
npm run build
```
