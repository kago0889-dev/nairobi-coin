# 🇰🇪 Hosting NAIROBI COIN FX on HostPinnacle (hostpinnacle.co.ke)

## ⚠️ Read this first — two facts about HostPinnacle shared hosting

HostPinnacle **shared cPanel** plans give you:
- ✅ **Node.js** (via cPanel → "Setup Node.js App" / Passenger)
- ❌ **MySQL only — NO PostgreSQL**

This app REQUIRES **PostgreSQL**. So on shared hosting you must use an
**external free PostgreSQL database** (Neon). The Node app runs on HostPinnacle,
the database lives on Neon. This is a common, fully-supported setup.

> If instead you buy a **HostPinnacle VPS** (root/SSH), you can install Postgres
> locally — follow `DEPLOYMENT.md` Section 2 instead, it's simpler and more robust.

---

## ✅ RECOMMENDED PATH (shared hosting + Neon Postgres)

### Step 1 — Create a free PostgreSQL database (Neon)
1. Go to https://neon.tech → sign up (free).
2. Create a project → copy the **connection string**, looks like:
   `postgresql://user:pass@ep-xxxx.aws.neon.tech/neondb?sslmode=require`
3. Keep it — this is your `DATABASE_URL`.

### Step 2 — Push the database schema (from your computer)
On your local machine, in the project folder:
```bash
echo 'DATABASE_URL=postgresql://...neon...?sslmode=require' > .env
npm install
npx drizzle-kit push      # creates all tables on Neon
```

### Step 3 — Upload the app to HostPinnacle
1. Build locally: `npm run build`
2. In cPanel → **File Manager**, create a folder e.g. `ncfx` (outside `public_html`).
3. Upload the whole project **except** `node_modules` and `.next/cache`
   (or upload a zip and extract).

### Step 4 — Create the Node.js app in cPanel
1. cPanel → **Setup Node.js App** → **Create Application**.
2. Node version: **20+**. Application mode: **Production**.
3. Application root: `ncfx` (the folder you uploaded).
4. Application startup file: `server.js`  *(this project builds a standalone
   `.next/standalone/server.js`; copy it to the app root — see Step 5)*.
5. Add **Environment Variables**:
   - `DATABASE_URL` = your Neon string
   - `NODE_ENV` = `production`
   - `PAYSTACK_SECRET_KEY` = (optional)
   - `OPENAI_API_KEY` = (optional)

### Step 5 — Wire up the standalone server
After `npm run build`, Next.js creates `.next/standalone/`. Copy these into your
app root so Passenger can run it:
```
.next/standalone/server.js     -> ncfx/server.js
.next/standalone/node_modules  -> ncfx/node_modules
.next/standalone/.next         -> ncfx/.next   (merge)
.next/static                   -> ncfx/.next/static
public                         -> ncfx/public
```
Then in cPanel Node.js App: **Run NPM Install** → **Restart**.

### Step 6 — Point your domain
cPanel Node.js App lets you attach a domain/subdomain. Use your free `.co.ke`
domain. Enable the free SSL (AutoSSL) in cPanel.

### Step 7 — Verify
Visit `https://yourdomain.co.ke/api/health` → should return `{"ok":true}`.

---

## 🟢 EASIER ALTERNATIVE (most reliable for Next.js)

Next.js App Router on cPanel/Passenger can be fiddly. The smoothest option that
STILL keeps your HostPinnacle `.co.ke` domain:

1. Deploy the app on **Vercel** (free) or **Railway** (free) — see `DEPLOYMENT.md`.
2. In HostPinnacle cPanel → **Zone Editor / DNS**, point your domain to the host:
   - Vercel: add their `A` record `76.76.21.21` and `CNAME` `cname.vercel-dns.com`
     (Vercel shows exact values when you add the domain).
3. Your site is live on your Kenyan domain, but runs on infrastructure built for
   Next.js. Database = Neon (free) as above.

This avoids all Passenger/standalone headaches and is what I recommend if Step 4
gives you trouble.

---

## Post-deploy checklist
- [ ] `https://yourdomain.co.ke/api/health` returns `{"ok":true}`
- [ ] Change Super Admin password (login → Admin → edit account)
- [ ] Remove demo-credentials box in `src/app/login/page.tsx`
- [ ] Set Paystack webhook → `https://yourdomain.co.ke/api/payments/paystack/webhook`

## Default logins (CHANGE THESE)
- Admin: `admin@nairobicoinfx.com` / `Admin@12345`
- User:  `demo@nairobicoinfx.com` / `Demo@12345`
