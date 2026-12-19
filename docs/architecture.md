# TeamFlow implementation notes

## Application

Next.js serves the user interface. The standalone Node.js API uses Hono. Set `MONGO_URL` to connect to MongoDB. Browser requests to `/api/*` pass through `frontend/src/proxy.ts`. The API has no Next.js dependency. The UI keeps Google Sans Flex locally and uses Phosphor filled icons. The app includes both dashboards, My Tasks, Team Tasks, Follow-Ups, Calendar, Projects, Team Members, Approvals, Private Help Desk, Notifications, Quick Notes, Reports and Settings.

- `backend/src/routes/session.ts` handles setup, login, activation, invitations and logout. Passwords use salted scrypt. The Super Admin API at `/api/admin/*` and employee API at `/api/*` use separate HttpOnly cookies. Each contains an HS256 JWT signed using `JWT_SECRET` and bound to its own portal. Managers use employee sign-in. The UI routes live under `frontend/src/app/[portal]`. The API verifies its signature, issuer, audience, expiry and subject, then checks the session hash and active account in MongoDB. Logout and account revocation invalidate sessions immediately. Sessions expire after 14 days.
- Registration stores the pending password hash in `tf_registrationPasswords`, outside the workspace records. A matching Super Admin approval moves it into `tf_credentials` in the account creation transaction. Decline or a separate direct invite removes the pending hash. Older requests still require a one-time invitation.
- `backend/src/schema.ts`, `backend/src/authorize.ts` and `backend/src/commands.ts` validate actions, check the signed-in actor and apply the same domain reducers used by the client. The UI has no identity switcher. The simulated user switch exists only in the in-memory workflow tests.
- `backend/src/view.ts` filters records, notes, notifications, uploads and shared query details by account before sending them. `backend/src/routes/files.ts` stores files up to 10 MB each in MongoDB and checks access on download.
- `frontend/src/stores/app-store.ts` applies optimistic changes and submits commands in order via Axios. Form submissions wait for a save acknowledgement and reuse the operation ID when retrying the same draft. MongoDB records that ID once. The module type in `shared/package.json` keeps the development loader from creating separate copies of the ID generator for aliases and relative imports. Failed changes are reconciled with the last confirmed state.
- `backend/src/live.ts` subscribes to MongoDB change streams and starts reminder checks at API startup and repeats them every ten seconds. SSE carries a revision only. The client requests a filtered delta, including removals. A full snapshot is used after a cache miss. If all workers restart, the reminder scheduler resumes before any dashboard opens.
- `frontend/src/lib/indexes.ts`, data hooks and memoized calculations reuse person, task, follow-up and tracked-time lookups across views.

## Persistence

[`config/db.mjs`](../backend/src/config/db.mjs) connects to MongoDB. [`database/setup.ts`](../backend/src/database/setup.ts) shares the connection pool and initializes indexes. [`database/transaction.ts`](../backend/src/database/transaction.ts) runs the operations from `workspace.ts`, `accounts.ts` and `files.ts` in one session. MongoDB uses transactions with snapshot reads and majority writes. This requires Atlas or a replica set. The driver retries write conflicts on the shared revision. Workspace metadata, ordering and configuration live in `tf_meta`. Collections such as `tf_users`, `tf_tasks` and `tf_notifications` contain one document per record. Credentials live separately in `tf_credentials`. Expiring sessions hold device subscriptions. Attachments are stored in `tf_files`.

The MongoDB browser test uses a temporary replica set. It checks the task title, completion status, note count, user count and uploaded bytes directly in MongoDB after restarting both the database and the API. The browser test always overrides the configured connection string with the test replica set URI.

## Verification and limits

The test suite covers the original business workflows plus data filtering, permission revocation, review rules, command validation and lookup indexes. The production browser checks cover fresh setup, registration, employee login, in-app alerts, reminders after restart, assignments, mobile submissions with files, approvals, private help-desk messages, revocation, 13 mobile routes, service worker registration and offline fallback.

The deployment is designed for a single organisation. Each warm server process keeps up to 24 recent revisions, with unchanged records shared across revisions. The write transaction serializes on the organisation revision. Initial loads, cold cache reads and permission projections still scale with the size of the data. The MongoDB workspace metadata, including ID lists, must fit in one BSON document. For a large rollout, measure concurrent users and record counts, then partition hot data, paginate long histories and move file content to object storage as needed. The local timing results are not a production latency guarantee.

The optional `npm run test:browser -- --web-push` check uses a temporary regular browser profile, a temporary database and fresh VAPID keys. Set `CHROMIUM_PATH` to a full Chromium executable with push support. The test requires network access to the push service. It checks the admin test and registration alerts, employee replies, subscription restoration after login and the service worker receiving a task comment with every TeamFlow page closed. Add `--dev-api` to run the API through the development TypeScript loader.

The terminal command `npm run admin:reset-password` updates an existing active Super Admin only. It stores a salted password hash and revokes that admin's sessions, invitations and login attempt counter in one MongoDB transaction. There is no public reset endpoint.

External hosting, TLS and physical Android installation remain unverified. Self-service password recovery, attachment scanning and cleanup of unlinked uploads, operational backups, independent security review and concurrent load testing remain deployment work.
