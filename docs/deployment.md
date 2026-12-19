# TeamFlow ko deploy karna

Is build ko Node.js 22.22+, npm, MongoDB Atlas ya MongoDB replica set aur ek public HTTPS domain chahiye. Ek hi server par Next.js aur Node API dono chalte hain. Server ko background processes aur long-lived connections support karne chahiye.

## Production archive se

Source project ki root mein `npm ci` aur `npm run package:deploy` chalane se `build/teamflow-production.tar.gz` banti hai. Is step ke liye `tar` installed hona chahiye. Hosting par archive ko ek nayi release directory mein extract karein.

```sh
mkdir teamflow-release
tar -xzf teamflow-production.tar.gz -C teamflow-release
cd teamflow-release
npm ci --omit=dev --legacy-peer-deps
```

Archive mein compiled frontend aur MongoDB API hain. Database, logins, uploads, secrets, tests aur development cache alag rehte hain. Archive se seedha start karein. Rebuild karne ke liye original source project use karein.

## Super Admin password reset

Trusted server terminal mein release directory se `npm run admin:reset-password` chalayein. Pehle verify karein ki terminal aur running API ka `MONGO_URL` ek hi workspace ka hai. Super Admin ka email enter karein, phir hidden prompts mein naya password do baar dein. Password ke liye kam se kam 10 characters, ek letter aur ek number zaroori hain. Password command line par na likhein. Reset us admin ke sabhi sessions hata deta hai. `/admin/login` par dobara login karein.

## Server settings

Hosting ke environment variables ya server par `backend/.env.local` use karein. File banane ke liye `backend/.env.example` ki copy le sakte hain.

| Variable               | Kya set karein                                                                                                                                                                                                                                                                                                      |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MONGO_URL`            | MongoDB Atlas ya replica set ka URI. Database ko URL mein specify karein, jaise `mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/teamflow`. Password ke special characters URL-encode karein. Server IP ko Atlas mein allow karein. Database user ko read, write, index creation aur change streams ka access dein. |
| `JWT_SECRET`           | Required. `openssl rand -hex 32` se generate karke sabhi API instances par ek hi secret rakhein. Badalne par sabhi users ko dobara login karna padega.                                                                                                                                                              |
| `APP_ORIGIN`           | Public site ka exact HTTPS origin, jaise `https://tasks.example.com`. Path ya `/dashboard` na lagayein.                                                                                                                                                                                                             |
| `TEAMFLOW_SETUP_KEY`   | Naye database mein pehle Super Admin ke liye ek private random key. `openssl rand -hex 32` se generate kar sakte hain. Setup ke baad is key ko hata sakte hain.                                                                                                                                                     |
| `PORT`                 | Next.js ka public-facing port. Default 3000 hai. Hosting panel ya process environment mein set karein.                                                                                                                                                                                                              |
| `API_HOST`, `API_PORT` | Same server par defaults `127.0.0.1` aur `4000` rakhein. Frontend aur API ke ports alag hone chahiye.                                                                                                                                                                                                               |
| `API_ORIGIN`           | Alag API host ya custom port ho to Next.js ke environment ya `frontend/.env.local` mein uska private origin set karein. Default `http://127.0.0.1:4000` hai.                                                                                                                                                        |

`MONGO_URL` zaroori hai. Agar URI missing hai ya database se connection fail hota hai, to `/api/health` HTTP 503 dega. Atlas ka username, password aur network access check karke backend restart karein.

Secrets ko `NEXT_PUBLIC_` variables ya public files mein na rakhein. Server par local testing ki `.teamflow/` directory upload na karein.

## Start aur verification

```sh
npm start
```

Source se seedha deploy karne par project root mein pehle `npm ci --include=dev` aur `npm run build` chalayein. Phir wahi `npm start` command chalegi. Dono processes ke liye host ka restart policy enable karein.

- HTTPS proxy ko Next.js port par point karein. API private rakhein. Host aur protocol forward karein. `/api/*` cache na karein. `/api/events` par buffering band rakhein aur 20 second ke heartbeat se lamba timeout use karein. Upload ke liye kam se kam 11 MB request limit rakhein.
- Public domain par `/api/health` par `{"ok":true,"database":"mongodb"}` check karein. MongoDB par task save karne ke baad Atlas Data Explorer mein `teamflow.tf_tasks` refresh karein. `npm run mongo:check` se server ke database mein record counts verify kar sakte hain.
- `/admin/login` par Super Admin setup ya existing login khulega. `/admin/team` se **Copy registration URL** karke `/employee/register` share karein. Employee se request confirm karke **Review → Approve registration** karein. Employee apne password se `/employee/login` par login karega. Purani password ke bina aayi requests ke liye **Approve & create link** se activation link privately bhejein.
- Default URL employee login kholta hai. Ek hi browser ke alag tabs mein `/admin/dashboard` aur `/employee/dashboard` kholkar check karein. Update ke baad purane users ko apne account mein ek baar dobara sign in karna hoga. Dono sessions mein **Live** dikhega.
- Server har 10 second mein reminders check karta hai. App band hone par device push ke liye `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` aur `VAPID_CONTACT` set karein. Ek baar `npx web-push generate-vapid-keys` chala kar keys privately save karein. `VAPID_CONTACT` ko `mailto:admin@example.com` jaise contact ya HTTPS URL par set karein. Har account aur device par dashboard se **Enable notifications** dabakar permission allow karein. **Settings → Notifications → Web Push → Test push** se check karein. Sign out par alerts band hote hain. Dobara sign in karne par usi browser mein pichhli permission se reconnect hota hai. Email aur WhatsApp delivery connected nahi hain.

## Hostinger Node.js app (sirf backend, GitHub se)

hPanel mein GitHub repo connect karein aur yeh settings rakhein:

| Setting         | Value                             |
| --------------- | --------------------------------- |
| Node.js version | 22.x ya naya                      |
| Root directory  | repo ki root (`/`)                |
| Build command   | `npm ci && npm run build:backend` |
| Start command   | `npm run start:backend`           |

Environment variables mein `MONGO_URL`, `JWT_SECRET`, `APP_ORIGIN`, `TEAMFLOW_SETUP_KEY` aur teeno `VAPID_*` dein. `API_HOST` aur `API_PORT` mat dein: Hostinger ka diya `PORT` apne aap use hota hai aur API `0.0.0.0` par sunta hai. Backend build ko TypeScript ki zaroorat nahi hai, isliye production install (`--omit=dev`) mein bhi chalta hai. Atlas **Network Access** mein Hostinger server ka IP allow karein. Deploy ke baad `https://<backend-domain>/api/health` par `{"ok":true,"database":"mongodb"}` aana chahiye.

## Alag `backend` aur `frontend` repos

Hosting panel ko sirf ek app ka repo dena ho to `npm run export:backend` aur `npm run export:frontend` chalayein. Ye `build/backend-repo` aur `build/frontend-repo` mein shared code samet self-contained copies banate hain. Inhe apne `backend` / `frontend` GitHub repos mein copy karke push karein. Code hamesha is monorepo mein badlein, phir dobara export karein.

Frontend repo ke liye: Next.js app ke roop mein build `npm run build`, start `npm start` aur env `API_ORIGIN=<backend URL>`; ya static ke liye build `npm run build:static`, output `out` aur env `NEXT_PUBLIC_API_ORIGIN=<backend URL>`. Backend ka `APP_ORIGIN` frontend ka address hona chahiye.

## Static `out` folder (frontend alag hosting par)

Agar frontend ko static hosting par upload karna hai, to `out` folder banayein. API (backend) phir bhi ek Node.js server par chalegi, kyunki login, data, reminders aur push wahi sambhalti hai.

1. Backend ko kisi Node.js server par chalayein, jaise `https://api.example.com`. Wahan `backend/.env.local` mein:
   - `APP_ORIGIN=https://app.example.com` (jahan `out` upload hoga)
   - `API_HOST=0.0.0.0` (ya HTTPS proxy ke peeche `127.0.0.1`)
   - `TEAMFLOW_SETUP_KEY` set karein. Pehla Super Admin setup isi key se hoga.
   - Frontend aur API alag domain par hon (jaise `app.com` aur `api-host.com`), tabhi `COOKIE_SAME_SITE=none` rakhein. Ek hi domain ke subdomain (`app.example.com` + `api.example.com`) ke liye ise khaali chhodein. Safari alag-domain cookies block karta hai, isliye subdomain wala tareeka behtar hai.
2. `npm run build:static` chalayein. `frontend/out` folder banega.
3. `out/config.json` mein API ka address likhein:
   ```json
   { "apiOrigin": "https://api.example.com" }
   ```
   Ise khaali chhodne par app apni hi site ke `/api` ko call karegi. Tab hosting ko `/api/*` API server tak forward karna hoga (buffering band, `/api/events` ke liye lamba timeout).
4. `out` ki saari files hosting ke public folder (jaise `public_html`) mein upload karein, ya inhe ek Git repo mein push karke Hostinger ke **Git** deploy se `public_html` mein lagayein. `.htaccess` saath jaata hai: 404 page aur `config.json` / `sw.js` ki caching wahi set karta hai.
5. Har page folder ki tarah bana hai (`admin/dashboard/index.html`), isliye kisi rewrite rule ki zaroorat nahi. Galat link par `404.html` dikhta hai.

Backend ka address badle to sirf `config.json` edit karein (GitHub par bhi), dobara build ki zaroorat nahi. Build ke waqt `NEXT_PUBLIC_API_ORIGIN` bhi diya ja sakta hai; `config.json` ka address us par bhaari padta hai. Purane bookmark redirects (jaise `/dashboard`) static build mein nahi hain; `/admin` aur `/` login page par le jaate hain.

`npm run build:static` aur `npm run build` dono `frontend/.next` folder use karte hain. Static build ke baad isi folder se `npm start` chalana ho, to pehle `npm run build` dobara chalayein (`npm run package:deploy` ye khud karta hai).
