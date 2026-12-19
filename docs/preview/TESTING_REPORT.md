# Testing report

_Run date: 12 December 2026 · build: production (`next build` + `next start`) · browser: Chrome (Playwright) · timezone Asia/Kolkata_

## Static checks

| Check | Command | Result |
|---|---|---|
| TypeScript (strict) | `npm run typecheck` | ✅ 0 errors |
| ESLint | `npm run lint` | ✅ 0 errors, 0 warnings |
| Production build | `npm run build` | ✅ compiled; 17 routes statically prerendered |

## Automated logic & workflow tests (Vitest) — 22 / 22 ✅

`tests/domain.test.ts`: IST ↔ UTC conversion · derived overdue · progress from checklist / manual / completed (no random values) · approval transition rules · recurrence (daily, weekdays, monthly, end date) · follow-up buckets incl. snoozed · overnight quiet hours.

`tests/workflows.test.ts` (real store, no UI):

| Brief journey | Covered by |
|---|---|
| Test 1 — Task management | admin creates & assigns → employee timer, checklist, submits → admin approves; revision loop keeps versions; one active timer |
| Test 2 — Kanban/status | status change writes activity; recurring completion creates an independent next occurrence |
| Test 3 — Scheduled follow-up | engine fires once (no duplicates) → snooze → fires again → completed with history; rescheduling makes old reminders obsolete |
| Test 4 — Private query | only employee + Super Admin can view; only Super Admin notified; reply both ways |
| Test 5 — Delegation | confidential task visible to assignee only; query, employee name and content never leak via notifications; managers can't see it; completion notifies admin but doesn't close; admin resolves, employee confirms; Option A shares only selected fields |
| Test 6 — Private notes | no notifications created; non-admins can't add; query follow-ups private to admin |

## Browser tests on the production build — 26 / 26 ✅

| Check | Result |
|---|---|
| Kanban drag To Do → In Progress updates status | ✅ |
| Drag recorded in activity history | ✅ |
| Approval-required task cannot be dragged to Completed (error toast) | ✅ |
| Create task via minimal form (title + assignee + default deadline) | ✅ |
| Data persists after refresh (task + note) — Test 7 | ✅ |
| Admin search finds private query | ✅ |
| Delegate search does **not** find the private query | ✅ |
| Delegate help desk shows no other employees' queries | ✅ |
| Delegate sees only the shared item (Option A), never admin notes | ✅ |
| Resolution task drawer hides query link / code / employee for assignee | ✅ |
| Manager has no automatic access to others' queries | ✅ |
| Manager dashboard has no Private Help Desk preview | ✅ |
| Employee submits query → ID + confirmation | ✅ |
| Only the Super Admin is notified of the new query | ✅ |
| Employee sees admin reply but not the private note — Test 6 | ✅ |
| Due follow-up popup appears, non-blocking — Test 3 | ✅ |
| Snooze from popup records `snoozedUntil` + history | ✅ |
| Exactly one due notification (no duplicates) | ✅ |
| No horizontal overflow on 12 pages at 1920 / 1440 / 1280 / 1024 / 768 / 390 / 320 px — Test 8 | ✅ (7 checks) |
| No runtime errors in console across the run | ✅ |

## Visual review — Test 9

Screenshots in `docs/screenshots/` were reviewed for: pastel task cards, rounded Kanban columns, clean sidebar, Google Sans (Flex) typography, red / black / white branding, consistent spacing and icons, clear hierarchy, light and dark modes, and mobile layouts.

Issues found and fixed during testing:

- Metric numbers lost their size when coloured (class-merge conflict) → taught `tailwind-merge` the custom font-size tokens.
- Task drawer auto-focused an icon button, showing a stray tooltip and needing two Escapes → the drawer now focuses its own panel.
- Dragging could scroll the page and select text → the board now has a fixed height with column-level scrolling and `select-none` while dragging.
- The follow-up list showed "Missed" twice when overdue and completed items were interleaved → missed items are sorted first.
- Seed queries repeated the description as the first message → removed.
- Mobile help desk header truncated the title → actions wrap below the title on small screens.

## Not tested / limitations

- Real push, email and WhatsApp delivery (backend required).
- Multi-device or multi-user concurrency (single-browser demo).
- Screen-reader walkthrough. Semantic roles, labels, focus states and keyboard drag (Space / arrows) are implemented but weren't audited with assistive technology.
