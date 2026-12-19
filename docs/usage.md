# TeamFlow user guide

## Choose your sign-in page

Open `/admin/login` for Super Admin or `/employee/login` for employees and managers. The home page opens employee sign-in. Each portal has its own session, so both can run in separate tabs in one browser. Sign out of each account individually.

## Request access as an employee

Open `/employee/register`. Enter your name and work email. Choose and confirm a password of at least 10 characters including a letter and a number. Select **Request access**. After your Super Admin approves, sign in at `/employee/login` with the same email and password. Submitting another request does not reset your password.

## Review requests as Super Admin

Use **Team Members → Copy registration URL** to share the public form. Open a request from your bell, dashboard or `/admin/team`. Select **Review** and confirm directly with the employee that they submitted it. The form does not verify email ownership. Check department, workspace and permissions. **Approve registration** enables their chosen password. **Decline** removes the request and its password hash. Requests from the older form have no password. For those, choose **Approve & create link** and send the single-use link privately.

## Invite a colleague directly

The Super Admin signs in at `/admin/login` and opens `/admin/team`. Employees activate through a private `/employee/register#invite=…` link. After activation they sign in at `/employee/login` and see their own dashboard and `/employee/my-tasks`.

1. In **Team Members**, select **Add employee**. Enter the name, email and workspace. Leave the role as **Employee** to grant individual sections.
2. Under **Additional admin access**, select only the sections needed. Save and copy the single-use invite. Send the link privately to the intended address. The app does not send email. The recipient enters that exact email and chooses a password within the configured invite period (48 hours by default).
3. For an unactivated account use **Actions → Create invite link** to replace the current link. Use **Edit & access** to grant or revoke privileges. Changing the email signs out existing sessions and requires activation again. Deactivation ends access and preserves history.
4. Choose **Assign task** from the member menu. Set a deadline. **Advanced options** includes approval, checklist, repeat, file, reminder and follow-up controls. Employees can report progress, track time, comment, attach work and submit. Reviewers can approve or request revisions.

| Employee grant | Added access within the employee's workspaces |
| --- | --- |
| Team Tasks | View, assign and edit ordinary team tasks |
| Approvals | Review submitted work from others when eligible |
| Team Members | Read profiles and contact details |
| Team follow-ups | Schedule follow-ups for colleagues |
| Projects | Create projects and manage projects they lead |
| Reports | Analyze and export the work already visible to them |

Managers have department-based access. Only the Super Admin manages logins, access grants and organisation settings. Private queries can be shared individually using selected fields or converted into a separate resolution task. Personal notes and reminders remain private.

## Android and production

Run `npm run build` and `npm start` at the project root. Both Node processes must stay running. Set `APP_ORIGIN` in `backend/.env.local` to the public HTTPS origin. If the API runs on another host, set `API_ORIGIN` in `frontend/.env.local` to its private address. For a new public deployment set a private `TEAMFLOW_SETUP_KEY` before first access. Serve over HTTPS, preserve the original host and protocol, and allow unbuffered event streams on `/api/events`. Use a MongoDB Atlas or replica set URI in `MONGO_URL`. Confirm the selected database at `/api/health`.

On Android, open the HTTPS address in Chrome and sign in. Use the install icon when offered or select **Install app** in the browser menu. A link containing localhost works on the host computer only. The service worker caches an offline page. Viewing or editing private data requires a connection.

Open tabs receive live updates automatically. Optional closed-app notifications require the three VAPID variables shown in [backend/.env.example](../backend/.env.example). Run `npx web-push generate-vapid-keys` once for the deployment and store the pair securely. Set `VAPID_CONTACT` to the operator's mailto address or HTTPS contact URL. Restart the app. Each user selects **Enable notifications** on the dashboard and grants browser permission. Use **Settings → Notifications → Web Push → Test push** to verify the device. Use a regular browser profile. Sign-out disconnects the device. Signing in again restores the opt-in for that account on the same browser. To disable it, turn off Web Push in Settings. Push delivery is best effort and tied to a valid session. Alerts use generic text. Email and WhatsApp delivery are not connected.

