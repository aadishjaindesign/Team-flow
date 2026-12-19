# TeamFlow — Project Status

_Last updated: 12 December 2026 · Frontend demonstration build_

## Summary

The complete frontend is implemented, typechecked, linted, tested and built for production. All modules from the brief work end-to-end against persisted demo data. Backend-dependent capabilities are labelled as such in the UI and documented in `docs/BACKEND_INTEGRATION.md`.

| Check | Result |
|---|---|
| `npm run typecheck` | ✅ 0 errors |
| `npm run lint` | ✅ 0 errors, 0 warnings |
| `npm test` (Vitest) | ✅ 22 / 22 passing |
| Browser checks (Playwright, production build) | ✅ 26 / 26 passing |
| `npm run build` | ✅ 17 routes, all statically prerendered |

## Completed modules

- **Design system:** centralised tokens (brand red / black / white, neutrals, 8 pastels, semantic colours, radii, shadows, motion), light and dark themes, reduced-motion support, Google Sans stack.
- **App shell:** collapsible sidebar with grouped navigation and live counts, top bar (workspace switcher, greeting, search, Quick Create, notifications, theme, profile), demo role switcher, mobile top bar and bottom navigation with Create and More sheets.
- **Roles & permissions:** Super Admin, Manager and Employee experiences. Workspace scoping. Record-level visibility for tasks, follow-ups, queries, notes, projects and profiles.
- **Admin dashboard:** welcome summary, 5 clickable metrics (each opens a filtered page), Today's Attention Centre with inline actions, follow-up timeline with a "Now" marker, team overview using only self-reported activity, help desk preview (Super Admin only), quick notes.
- **Employee dashboard:** today's tasks (list), running timer, upcoming deadlines, pending revisions, my follow-ups, my queries, notifications, prominent Ask Admin button, Submit Work / Report an Issue / Reminder / Quick Note, voluntary "what I'm working on" status.
- **Task management:** Kanban (primary team view), List (default personal view), Calendar, People and Department views. View preference is remembered. Filters cover search, assignee, department, priority, status (incl. overdue), project and archived. Pastel cards show category, overdue/urgent badges, image preview, checklist, segmented progress, comments, attachments, follow-up count and recurrence. Drag-and-drop works with mouse, touch and keyboard. A minimal create form keeps advanced options collapsed. The detail drawer (full-screen on mobile) covers status, priority, reassignment, deadline, checklist, manual progress, time tracker, attachments, follow-ups, reminders, comments with @mentions, activity history and approval history. Actions: create, edit, duplicate, archive, delete with confirmation.
- **Approval workflow:** submit work (notes, links, files) → approve / request revision (feedback + revision deadline) → resubmit. Versions are kept. Approvals inbox (waiting / in revision / decisions). Approval-required tasks can't skip review through drag-and-drop, the status menu or list toggles.
- **Follow-ups:** standalone or linked to an employee, task, project, private query, client or person. Today / Upcoming / Overdue / Completed / All, timeline and calendar views, filters by employee / priority / date, search. Actions: complete, snooze 5/15/30/60 min or custom, reschedule with reason, add update, create next, open related item, cancel, reopen. Full history. Missed follow-ups stay visible. Multiple follow-ups per task. When a task is completed, you're asked whether to keep or cancel its remaining follow-ups.
- **Reminders & alerts:** reminder engine with offsets (at time, 5/10/15/30/60 min, 1 day, custom, multiple). Non-blocking due popups. Escalation rules (configurable). Missed reminders are reconciled after the app was closed. No duplicates. Obsolete reminders are cancelled on date or status change. Sound (Web Audio), browser notifications (permission flow), quiet hours, categories, test notification. Notification centre with tabs and mark-all-read.
- **Private Help Desk:** employee Ask Admin form with privacy message, query ID and confirmation. My Queries list with a conversation view, progress tracker, reply / add details / upload, confirm resolution, reopen with reason. Super Admin three-panel inbox (folders, searchable list, detail) that becomes list→detail on small screens. Status, priority and resolution deadline controls. A two-mode composer (Reply to employee vs Private admin note) styled very differently, with the audience always shown. Delegation: **Option A** shares only ticked fields, with an exact preview. **Option B** creates a confidential resolution task that reveals nothing about the query. Resolution tasks are tracked inside the query. Completing one notifies the admin but never auto-closes the query. Query follow-ups, convert to task, archive. Query analytics (Super Admin only).
- **Time tracking:** start / pause / resume / stop, manual time, estimated vs tracked, entry history. Uses real timestamps and survives refresh. Only one timer runs at a time. No surveillance.
- **Recurring tasks & follow-ups:** daily, weekdays, weekly, monthly, selected days, custom interval, optional end date. Each occurrence is independent.
- **Calendar:** Day / Week / Month / Agenda. Shows task deadlines, follow-ups, personal reminders, revision deadlines, query resolution deadlines (admin) and upcoming recurring occurrences. Click to open or reschedule. Reminders update automatically.
- **Team:** grid and list views, workload indicators, add / edit / change role & department / deactivate, assign task, create follow-up. Profiles with Overview, Tasks, Follow-Ups, Time Logs, Activity, Performance and Private Admin Notes (Super Admin only).
- **Workspaces:** Jains Computer, Kreach Media and All Workspaces. Every list is filtered by workspace.
- **Projects:** minimal cards with a progress ring, plus a project page with a task board, follow-ups, edit and delete.
- **Quick Notes:** create, edit, pin, archive, search, reminder, convert to task or follow-up, pastel colours, private by default. Personal reminders tab.
- **Global search:** <kbd>Ctrl/⌘ K</kbd> command menu with grouped results built only from permission-filtered data.
- **Reports:** today / week / month / custom range, employee and department filters, totals, on-time rate, overdue, follow-up completion, estimated vs tracked, department workload, pending approvals, help desk statistics (authorised only), CSV export. No employee rankings.
- **Settings:** profile, notifications and channels, reminder preferences, working and quiet hours, theme, organisation, workspaces, departments (card colours), roles & permissions, timezone & formats, branding (logo, accent colour), task defaults, help desk categories, escalation rules, data (export JSON, reset demo data with confirmation).
- **PWA:** manifest, icons (incl. maskable), installable configuration, minimal service worker that handles notification clicks.

## Pending / out of scope for the frontend phase

- Real authentication, sessions and logout (the logout button explains this).
- Server-side authorisation, workspace isolation and audit logs.
- Closed-app reminders, push / email / WhatsApp delivery, Google Calendar sync.
- Secure file storage. The demo keeps small image previews (< 350 KB) as data URLs and only metadata for other files.
- Real-time multi-user sync.

## Technical decisions

1. **Next.js 16 + Tailwind 4** (current stable). Cache Components / PPR are disabled on purpose: all demo data is client-side, so there's nothing to cache on the server.
2. **Single persisted Zustand store split into slices** (`tasks`, `followups`, `helpdesk`, `general`). Business rules live in pure modules (`lib/domain.ts`, `lib/reminder-engine.ts`) so they can move server-side unchanged.
3. **One source of truth for visibility:** UI components never read raw collections. They use `hooks/use-data.ts`, which applies `permissions/`.
4. **Confidential data is stored separately:** `PrivateAdminNote` is its own collection, never mixed into `Query.messages`. Delegation grants (`QueryAccessGrant`) hold explicit field-level shares. Delegates get a redacted projection (`sharedQueryView`).
5. **Deterministic reminder keys** (`source:id:offset:targetTime`) prevent duplicates and make rescheduled or snoozed reminders supersede old ones automatically.
6. **Overdue is always derived**, never stored.
7. **Timezone:** all timestamps are UTC ISO strings, displayed in the organisation timezone (default Asia/Kolkata) using `Intl`. Calendar grid maths uses day keys.
8. **shadcn/ui approach:** components are written in-repo on Radix primitives (the shadcn CLI needs network access that wasn't available). The API and style match shadcn conventions.
9. **Kanban columns** group statuses: To Do = to do / on hold / blocked; In Progress = in progress / revision required; In Review = submitted; Completed. Every other status is reachable from task controls and filters.
10. **Option B is the recommended default for sensitive queries.** Option A defaults to sharing only the title and category.

## Assumptions

- The demo Manager is **Kanishka** (UI/UX, Graphic Design and Video Editing departments). **Akhil** also handles IT support, so he receives the confidential workstation task.
- Managers can submit their own private queries to the Super Admin, the same way employees do.
- "Submit work" always sends the task for review (status *Submitted for Review*). For tasks without required approval, reviewers can also complete them directly.
- A follow-up's advance reminders are based on its planned time. After a snooze, it alerts again at the snoozed time.
- Employees can create tasks only for themselves.

## Known issues / limitations

- LocalStorage holds about 5 MB. Large image attachments are stored as metadata only.
- Browser notifications appear only while TeamFlow is open (a background tab is fine). Closed-app delivery needs Web Push via the backend.
- The demo role switcher shares one browser profile, so all demo users see the same device's data. That's expected for a demo.
- The Kanban board scrolls horizontally on narrow screens (intentional). The List view is the mobile-friendly alternative.

## Backend dependencies

See the [current backend guide](BACKEND_INTEGRATION.md) for MongoDB and deployment details.

## Testing results

See `docs/TESTING_REPORT.md`. All 9 journeys from the brief were verified (unit / workflow tests plus browser tests on the production build).
