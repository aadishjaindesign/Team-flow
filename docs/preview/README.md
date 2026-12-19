# TeamFlow

TeamFlow is an internal team-management web app for **Jains Computer** and **Kreach Media**. It covers tasks, exact-time follow-ups, reminders, approvals, time tracking, projects and a **confidential Private Help Desk ("Ask Admin")**.

This repository is the **complete frontend demonstration**. Everything works in the browser using realistic demo data saved in LocalStorage. No paid API or backend is needed to run it.

> ⚠️ **Demo security notice.** Role checks in this build only control what the UI shows. All data sits in the browser's LocalStorage. **Do not enter real confidential employee information** until the production backend (authentication + server-side authorisation) is in place. See [Backend guide](BACKEND_INTEGRATION.md).

![Admin dashboard](docs/screenshots/admin-dashboard.png)

## Quick start

Requirements: **Node.js 20.9+** (tested on Node 22) and npm.

```bash
npm install
npm run dev          # http://localhost:3000  (redirects to /dashboard)
```

Production build:

```bash
npm run build
npm start            # serves the optimised build on :3000
```

Quality checks:

```bash
npm run typecheck    # TypeScript (strict)
npm run lint         # ESLint (next/core-web-vitals + typescript)
npm test             # Vitest: business rules, permissions and full workflows
```

## Trying the demo

- **Switch identity:** use the amber **"Demo: …"** button in the top bar. It lets you act as the Super Admin (Aadish), the Manager (Kanishka) or any Employee. This switcher is demo-only. Real sign-in comes from the backend.
- **Switch workspace:** Jains Computer, Kreach Media or All Workspaces (Super Admin).
- **See a live reminder:** about **2 minutes after the demo data is created** (first load, or *Settings → Data settings → Reset demo data*), the follow-up "Confirm Meta Ads budget with Rownak" pops up with Complete / Snooze / Reschedule / Details.
- **Search:** <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>K</kbd>.
- **Reset:** *Settings → Data settings → Reset demo data*. Demo dates are always generated around "today".

### Suggested walkthrough

1. **Aadish (Super Admin)**: on the Dashboard, check the attention centre, follow-up timeline, team overview and help desk preview.
2. **Team Tasks**: drag cards between columns. Try dragging *Review website mobile responsiveness* to **Completed**. It's blocked because the task needs approval.
3. **Private Help Desk**: open *Premiere Pro crashes during export* to see the confidential resolution task, the private admin note and the scheduled follow-up. Press **Delegate** to compare Option A (share selected details) with Option B (confidential task).
4. Switch to **Akhil**. He sees only the resolution task, with no query, no employee name and no conversation. Under *Ask Admin → Shared with me* he sees just the fields that were shared with him.
5. Switch to **Kanishka (Manager)**. She has no access to other employees' queries.
6. Switch to **Bhavesh (Employee)**. Press **Ask Admin**, submit a query, then switch back to Aadish to reply.

## Tech stack

| Area | Choice |
|---|---|
| Framework | Next.js 16 (App Router, Turbopack), React 19, TypeScript (strict) |
| Styling | Tailwind CSS 4 with centralised CSS-variable design tokens (`src/app/globals.css`) |
| UI primitives | shadcn/ui-style components built on Radix UI (`src/components/ui`) |
| Icons | Lucide React |
| State | Zustand + Immer, persisted to LocalStorage |
| Forms | React Hook Form + Zod |
| Dates | date-fns + `Intl` (organisation timezone, default **Asia/Kolkata**, 12-hour) |
| Drag & drop | dnd-kit (mouse, touch and keyboard sensors) |
| Charts | Recharts (Reports and Help Desk analytics only) |
| Search | cmdk command menu |
| Toasts | Sonner |
| Tests | Vitest (logic & workflows) + Playwright browser checks (see testing report) |

### Typography: Google Sans

The font stack lists **"Google Sans"** first. The project ships with **Google Sans Flex**, Google's openly licensed (SIL OFL 1.1) variable version of Google Sans, installed from npm (`@fontsource-variable/google-sans-flex`) and served locally. If you hold a licence for the original Google Sans files, drop them into `public/fonts/google-sans/` and uncomment the block in `src/styles/fonts.css`. No component changes are needed.

## Project structure

```
src/
  app/                    Routes (App Router). (app)/ holds every signed-in page
    (app)/dashboard       Admin/manager vs employee dashboard
    (app)/my-tasks        Personal tasks (list default)
    (app)/tasks           Team Tasks (Kanban default) — managers & admin
    (app)/follow-ups      Today / Upcoming / Overdue / Completed / All, timeline & calendar
    (app)/calendar        Day / Week / Month / Agenda
    (app)/projects        Project cards; ?id= shows the project board
    (app)/team            Directory; ?member= shows a profile
    (app)/approvals       Review inbox
    (app)/help-desk       Super Admin inbox / employee "Ask Admin"
    (app)/notifications   Notification centre
    (app)/notes           Notes, reminders, archive
    (app)/reports         Metrics, charts, CSV export
    (app)/settings        Personal + organisation settings
    manifest.ts           PWA manifest
  components/
    ui/                   Design-system primitives (button, form, overlay, controls, display, date-time)
    layout/               App shell, sidebar, top bar, mobile navigation
    shared/               Logo, page header, search command, confirm dialog
  features/               Feature modules (UI + feature hooks)
    tasks/ follow-ups/ help-desk/ dashboard/ calendar/ notifications/ notes/ projects/
  hooks/use-data.ts       Permission-filtered data hooks (single source for visibility)
  lib/                    Pure logic: domain rules, dates/timezone, reminder engine, constants
  permissions/            Role, workspace and record-level visibility rules
  services/               Replaceable service contracts + demo implementation
  stores/                 Zustand store (slices: tasks, follow-ups, help desk, general) + UI store
  mock-data/seed.ts       Relative-date demo data
  styles/fonts.css        Centralised font configuration
  types/                  Domain model (TypeScript interfaces)
tests/                    Vitest suites
public/                   Icons, service worker
docs/                     Backend guide, testing report, screenshots
```

**Architecture in one paragraph:** pages are thin. They compose feature components. Feature components read data **only** through the permission-filtered hooks in `hooks/use-data.ts` and change it through store actions. Business rules (overdue, progress, approval transitions, recurrence, follow-up buckets) live in `lib/domain.ts`. Reminder logic lives in `lib/reminder-engine.ts`. Both are pure and unit-tested. `services/contracts.ts` defines the backend boundary.

## What's implemented vs backend-dependent

See [`PROJECT_STATUS.md`](PROJECT_STATUS.md) for the full list. In short, everything in the brief works in the browser. These need the backend to become production-real: authentication, server-side authorisation and privacy, reminders while the app is closed, push / email / WhatsApp delivery, secure file storage, real-time sync and multi-user data.

## Documentation

- [`PROJECT_STATUS.md`](PROJECT_STATUS.md): modules, decisions, known issues, backend dependencies
- [Backend guide](BACKEND_INTEGRATION.md)
- [`docs/TESTING_REPORT.md`](docs/TESTING_REPORT.md): what was tested and the results
