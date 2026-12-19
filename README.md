# TeamFlow

## Local run

Node.js 22.22+ aur npm chahiye. Pehle `backend/.env` mein `MONGO_URL` aur `JWT_SECRET` set karein. Nayi installation ke liye `openssl rand -hex 32` se secret ek baar generate karein. Secret badalne par dobara sign in karna hoga. Phir project root se chalayein.

```sh
npm ci
npm run dev
```

### MongoDB Atlas

1. Atlas ke **Connect → Drivers** se URI lekar `backend/.env` mein `MONGO_URL` set karein. Format `mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/teamflow` hai. Atlas database user ka password use karein. Special characters ko URL-encode karein. Cluster ka asli host aur connection options rakhein.
2. Atlas mein server ke IP ko access dein. Database user ko `teamflow` par read/write access chahiye. Backend restart karein. [API health](http://localhost:3000/api/health) par `{"ok":true,"database":"mongodb"}` verify karein.
3. [Dashboard](http://localhost:3000/dashboard) par pehla Super Admin banakar ek task save karein. Atlas Data Explorer mein **teamflow → tf_tasks** refresh karein. Employees **tf_users** mein milenge. Terminal mein `npm run mongo:check` se database ka revision aur saved record counts seedhe dekh sakte hain. App reload karne par apna task dobara check karein.

API ko `MONGO_URL` chahiye. Connection ka code [backend/src/config/db.mjs](backend/src/config/db.mjs) mein hai. Agar Atlas login fail ho to database username, password aur URI check karein. Server environment aur `backend/.env.local` ki value `backend/.env` par priority leti hai. Database badalne par purane logins aur tasks apne original database mein rehte hain. Koi automatic copy nahi hoti.

### Local testing

- Agar machine par `mongod` installed hai to `npm run build` ke baad `npm run start:mongo:local` chalayein. [Local Super Admin](http://127.0.0.1:3100/admin/login) aur [health](http://127.0.0.1:3100/api/health) ke liye alag MongoDB replica set use hota hai. Naya task save karne se pehle aur baad mein `npm run mongo:check -- --local` se `tf_tasks` count compare karein. Compass URI `mongodb://127.0.0.1:27019/teamflow?replicaSet=tf_local` hai. Iska data `.teamflow/mongo-local/` mein rehta hai. Yeh loopback par bina database authentication ke sirf development ke liye hai. Web Push ke liye backend ki VAPID settings use hoti hain. Atlas ki settings ya data par koi asar nahi hota.

### Regular dev server

Default link [localhost:3000](http://localhost:3000/) employee login kholta hai. Super Admin ke liye `/admin/login` bookmark karein. Dono accounts ek hi browser ke alag tabs mein chal sakte hain. Ek se sign out karne par doosra login chalta rahega.

| Kaam                         | Local URL                                                                     |
| ---------------------------- | ----------------------------------------------------------------------------- |
| Super Admin setup ya sign in | [localhost:3000/admin/login](http://localhost:3000/admin/login)               |
| Admin dashboard              | [localhost:3000/admin/dashboard](http://localhost:3000/admin/dashboard)       |
| Employee requests aur access | [localhost:3000/admin/team](http://localhost:3000/admin/team)                 |
| Employee registration        | [localhost:3000/employee/register](http://localhost:3000/employee/register)   |
| Employee aur manager login   | [localhost:3000/employee/login](http://localhost:3000/employee/login)         |
| Employee dashboard           | [localhost:3000/employee/dashboard](http://localhost:3000/employee/dashboard) |
| Employee ke tasks            | [localhost:3000/employee/my-tasks](http://localhost:3000/employee/my-tasks)   |

## Super Admin ka password reset

Project root ke terminal mein `npm run admin:reset-password` chalayein. Command backend ke configured `MONGO_URL` wale workspace par kaam karti hai. Pehle sahi workspace check karein.

Active Super Admin ka email aur naya password do baar enter karein. Password type karte waqt screen par kuch nahi dikhega. Kam se kam 10 characters, ek letter aur ek number chahiye. Password command mein ya chat mein na likhein. Cancel karne ke liye confirmation se pehle Ctrl+C dabayein.

Reset se us admin ke sabhi purane sessions band ho jaate hain. [Super Admin login](http://localhost:3000/admin/login) par naye password se sign in karein. Agar is browser par pehle Web Push on tha, toh login ke baad [Notification settings](http://localhost:3000/admin/settings?section=notifications) mein **Test push** se check kar sakte hain. Employee logins aur tasks par koi asar nahi padta.

## Employee registration

Agar `npm run start:mongo:local` chal raha hai, [Super Admin](http://127.0.0.1:3100/admin/login), [Team Members](http://127.0.0.1:3100/admin/team), [registration](http://127.0.0.1:3100/employee/register) aur [employee login](http://127.0.0.1:3100/employee/login) ke liye port 3100 use karein.

1. Khali database par pehla Super Admin `/admin/login` se organisation aur apna login set kare. Existing database mein pehle wala login use karein.
2. **Team Members → Copy registration URL** se `/employee/register` share karein. Employee naam, work email aur kam se kam 10 characters ka password (letter aur number ke saath) dekar **Request access** dabaye. Password confirm karna hoga.
3. Super Admin ko bell, dashboard aur **Team Members → Registration requests** mein request dikhegi. **Review** kholein. Employee se confirm karein ki usne khud request ki thi. Email ki automatic verification nahi hoti. Department, workspace aur permissions check karke **Approve registration** ya **Decline** karein.
4. Approval ke baad employee `/employee/login` par apne email aur password se sign in kare. Dobara request bhejne se password change nahi hota.
5. Purani requests jinmein password nahi liya tha, unke liye **Approve & create link** chunein. **Add employee** se seedha invite bhi de sakte hain. Poora `/employee/register#invite=…` link employee ko privately bhejein. Link ek baar, 48 ghante tak valid hai. Employee isse password set karega. Automatic email nahi jata.
6. Doosre device ke liye public HTTPS domain se links banayein. `localhost` aur `127.0.0.1` sirf usi computer par kaam karte hain.

### Notifications

Employee **Ask Admin** se query bheje. Admin [Private Help Desk](http://localhost:3000/admin/help-desk) mein **Reply to employee** chune aur **Send** dabaye. **Private admin note** sirf admin ko dikhta hai. Employee ko uska alert nahi jaata. Dono log [employee help desk](http://localhost:3000/employee/help-desk) aur admin inbox mein apni taraf ke replies dekh sakte hain.

Bell mein alerts apne aap dikhte hain. Dashboard par **Enable notifications** dabayein aur browser mein **Allow** chunein. Admin aur employee dono ke liye har device par ye alag se karna hai. Device push ke liye backend mein `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` aur `VAPID_CONTACT` (jaise `mailto:admin@example.com`) set karein. Regular browser mein [Admin settings](http://localhost:3000/admin/settings?section=notifications) ya [Employee settings](http://localhost:3000/employee/settings?section=notifications) kholkar **Web Push** on karein, permission allow karein aur **Test push** dabayein. Sign out par push band ho jaata hai. Usi browser mein usi account se dobara login karne par pehle ki permission se reconnect hota hai. Phone par HTTPS use karein. iPhone par pehle Home Screen se app kholein.

## Code kahan milega

| Kaam                                    | Path                                                                                                                                          |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Pages, routes aur layouts               | [frontend/src/app](frontend/src/app)                                                                                                          |
| Forms, dashboard, tasks aur employee UI | [frontend/src/features](frontend/src/features)                                                                                                |
| Shared UI aur navigation                | [frontend/src/components](frontend/src/components)                                                                                            |
| API calls, session aur live updates     | [frontend/src/api](frontend/src/api), [hooks](frontend/src/hooks), [stores](frontend/src/stores)                                              |
| Node API aur registration               | [backend/src/app.ts](backend/src/app.ts), [routes/session.ts](backend/src/routes/session.ts)                                                  |
| MongoDB connection                      | [backend/src/config/db.mjs](backend/src/config/db.mjs)                                                                                        |
| MongoDB indexes aur transactions        | [setup.ts](backend/src/database/setup.ts), [transaction.ts](backend/src/database/transaction.ts)                                              |
| Accounts, tasks aur uploads             | [accounts.ts](backend/src/database/accounts.ts), [workspace.ts](backend/src/database/workspace.ts), [files.ts](backend/src/database/files.ts) |
| Permissions aur validation              | [backend/src/authorize.ts](backend/src/authorize.ts), [schema.ts](backend/src/schema.ts)                                                      |
| Workspaces, departments aur defaults    | [shared/src/config](shared/src/config)                                                                                                        |
| Business rules aur actions              | [shared/src/actions](shared/src/actions), [permissions.ts](shared/src/permissions.ts)                                                         |

Existing organisation ka naam **Settings → Organization** mein change karein. Workspace labels [organization.ts](shared/src/config/organization.ts) mein hain. Pehle se saved records ke liye workspace aur department IDs stable rakhein.

## Build, deploy aur tests

- Source se production run ke liye root mein `npm run build` aur `npm start` chalayein.
- Upload ke liye `npm run package:deploy` chalayein. [Deployment guide](docs/deployment.md) mein archive, database, domain aur push setup ke steps hain.
- TypeScript, lint aur tests ke liye `npm run check` chalayein. Alag workspaces ke liye `npm run check:frontend` aur `npm run check:backend` available hain.
- Frontend aur backend ko alag terminals mein `npm run dev:frontend` aur `npm run dev:backend` se chala sakte hain.
- Defaults badalne ke liye [backend/.env.example](backend/.env.example) aur [frontend/.env.example](frontend/.env.example) ko usi folder mein `.env.local` ke naam se copy karein.

Browser tests alag temporary database aur ports 3137 aur 4137 use karte hain. Local MongoDB test ke liye `mongod` aur port 27137 chahiye. Existing Chromium binary ke liye `CHROMIUM_PATH` set kar sakte hain.

```sh
npm run build
npx playwright install chromium
npm run test:browser
```

[Invites aur access](docs/usage.md) · [Architecture aur limitations](docs/architecture.md)
