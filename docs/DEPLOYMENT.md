# Deploying ORBIT for real testing

Goal: course mates, shops, riders and vehicle owners install the app and use it. Payments stay in **test mode**.

## 1. Backend and database (Render)

1. Push this repo to GitHub (done).
2. On render.com choose **New > Blueprint**, select the repo. `render.yaml` creates the API (Docker) and a PostgreSQL database.
3. Fill the values it asks for:
   - `SUPERADMIN_EMAIL`, `SUPERADMIN_PASSWORD`: your login. Pick a strong password, sign in, then change it.
   - `PUBLIC_BASE_URL`: the API's public address, e.g. `https://orbit-api.onrender.com`.
   - `CORS_ORIGINS`: comma-separated app origins: your Netlify address plus `https://localhost,capacitor://localhost` for the Android and iOS apps.
4. Deploy. Migrations run automatically at boot in production. Check `https://<api>/api/health`.

Free tier notes: the API sleeps after inactivity (first request is slow) and the free database expires after a period. Use a paid plan before relying on it.

### Pictures and documents must not live on the API's disk

Hosting disks are wiped on redeploy. Create an S3-compatible bucket pair (Cloudflare R2, Supabase Storage or AWS S3) and set:
`STORAGE_DRIVER=s3`, `S3_ENDPOINT`, `S3_REGION`, `S3_PUBLIC_BUCKET`, `S3_PRIVATE_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_BASE` (public URL of the public bucket). The private bucket holds ID and vehicle documents and must never be public.

### Email (password reset)

Set `SMTP_URL` (for example a Brevo or Resend SMTP URL) and `MAIL_FROM`. Without it, reset links are only logged.

### Neon setup used for ORBIT (project `tiny-tree-53680689`, Frankfurt)

On your own computer, in the repo root:
```bash
npm i -g neon@latest
neon login          # finish the sign-in in the browser
neon deploy         # provisions what neon.ts declares and writes .env.local (git-ignored)
```
Then in the Neon console open the `production` branch > **Connect** > copy the **pooled** connection string, and paste it into Render as `DATABASE_URL`. Never commit it. ORBIT keeps its own sign-in (JWT, roles, PINs), so Neon Auth is not used; and pictures go through the app's S3 storage driver (see below).

### Which database? (recommended for remote testing)

One hosted PostgreSQL that the API connects to; testers never touch it. Pick one:

| Option | Free tier behaviour | Use when |
|---|---|---|
| **Neon** (recommended) | Stays available, scales to zero when idle | Pilot with course mates |
| **Supabase** | Free project pauses after about 7 idle days | You also want its dashboard and storage |
| **Render Postgres** | Free database expires after about 30 days | Quick demo only |

Steps: create the database, copy its connection string, then set on the API host `DB_TYPE=postgres`, `DATABASE_URL=<string>`, `DB_SSL=true` (and remove the `fromDatabase` line in `render.yaml` if you use Neon or Supabase). Migrations create all tables on first boot. Do not set `SEED_ON_BOOT=true` in production, so no fake shops mix with real ones.

Keep a backup habit: Neon and Supabase offer point-in-time restore on paid plans; on free plans run `pg_dump` weekly. Never use SQLite for remote testing: its file lives on the API's disk and is wiped on redeploy.

## 2. Web app (Netlify)

New site from Git, base directory `mobile` (`mobile/netlify.toml` has the rest). Set `VITE_API_URL=https://<api>/api` and deploy. Share the link: testers can also use "Add to home screen".

## 3. Android APK

1. Repo **Settings > Secrets and variables > Actions > Variables**: add `API_URL` = `https://<api>/api`.
2. **Actions > Android APK > Run workflow**. Download `orbit-debug-apk` from the run, send the `.apk` to testers (they allow "install unknown apps").
3. For Play Store later you will need a release keystore; keep it out of git.

## 4. iOS and TestFlight

Needs an Apple Developer account. Create an app record (bundle id `ng.orbit.app`) in App Store Connect, create an App Store Connect API key, then add secrets `APPLE_TEAM_ID`, `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8` and the `API_URL` variable. Run **Actions > iOS TestFlight**. Invite testers in TestFlight. If the workflow's signing step fails, open `mobile/ios/App` in Xcode once (`npx cap add ios && npx cap open ios`) to set up signing, then retry.

## 5. Onboarding real testers

- Customers register themselves. Shops and drivers register, upload documents in the app, and appear in **Verify** on the admin tab; approve them there.
- Create your co-admins in **More > Admin team** (superadmin only).
- Tell testers the app is in test mode: payments are simulated.

## 6. Before real money or a public launch

Hardening list: real payment gateway and signed webhooks, rate limits tuned to traffic, a paid map provider, backups on the database, error monitoring, a privacy policy and terms reviewed by a lawyer, and driver background checks. See `docs/ARCHITECTURE.md`.

## Environment reference

See `backend/.env.example`. Required in production: `JWT_SECRET`, `PIN_SECRET`, `WEBHOOK_SECRET` (32+ characters each), `DATABASE_URL` and `DB_TYPE=postgres`, `CORS_ORIGINS`.

## Pictures

Pictures (profile photos, shop covers, product photos, vehicle photos) are stored in the database by default in production (`STORAGE_DRIVER=db`), so they survive restarts on hosts with a throw-away disk such as Render's free tier. Render supplies `RENDER_EXTERNAL_URL` automatically, which the API uses to build picture links; set `PUBLIC_BASE_URL` only if you use a custom domain. For heavy use, switch to an S3-compatible bucket (`STORAGE_DRIVER=s3`, see above). Pictures are served from `/api/files/...`; private documents are never served.

## Fares, fuel and driver pay

Fares for rides, parcels and freight follow the live petrol price (see `backend/src/common/fare.ts`):

- Each vehicle has a fuel economy (km per litre). The per-km rate is calibrated at `FUEL_REFERENCE_PRICE` (default 900 naira/litre) and moves by `(live price - reference) / km per litre` for every kilometre. Bicycles use no fuel.
- The live price is refreshed automatically every `FUEL_REFRESH_HOURS` (default 6) from `FUEL_PRICE_URLS` (comma-separated; a JSON `{ "price": 1000 }` endpoint or a web page showing a naira price). If every source fails the last good price is kept. An admin can pin a price or switch auto-update off under **More > Fuel & fares**. `FUEL_PRICE` is the starting value, `FUEL_AUTO_UPDATE=false` disables the fetch.
- Minimum driver take-home per job (after the 10% commission): bicycle 1,000, motorbike 1,000, rickshaw 1,500, car 2,000, van 5,000, truck 15,000, lorry 35,000, long-haul 120,000 naira. If the metered fare is lower, the fare is lifted so the driver still gets that amount. Edit `minDriverPay` in `common/catalog.ts`.
- Heavy hauls add a loading and unloading charge by weight (`loading` in the catalogue, e.g. truck 4,000 + 1,500 per tonne).
- The booking screen shows the petrol price used, any loading charge, and what the driver earns.

Shop orders delivered by an ORBIT rider use the same engine: priced as a motorbike trip from the shop to the pin the customer drops (road distance estimated at 1.3x the straight line), with the live petrol price and the rider's minimum take-home. The basket calls `GET /api/orders/delivery-quote` once a location is pinned, and the order is priced the same way on the server. If the shop or the customer has no pin, the flat `ORBIT_DELIVERY_FEE` / `COURIER_PAYOUT` apply.
