# 🚀 NAIROBI COIN FX — Deployment Guide

This is a **Next.js (App Router) + PostgreSQL** full-stack app. It is a **server
application**, not static HTML, so it MUST be hosted somewhere that provides:

- **Node.js 20+**
- **A PostgreSQL database**

It will NOT run on plain shared/cPanel hosting that only serves static files/PHP.

---

## 0) Required environment variables

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | ✅ Yes | `postgresql://USER:PASS@HOST:5432/DBNAME` |
| `NODE_ENV` | ✅ Yes | set to `production` |
| `PAYSTACK_SECRET_KEY` | optional | enables real card/mobile payments |
| `OPENAI_API_KEY` | optional | upgrades the AI assistant |

---

## 1) Universal build & run commands

```bash
npm install
npm run build
npm run start      # serves on PORT (default 3000)
```

Apply the database schema ONCE against your production DB:

```bash
npx drizzle-kit push
```

---

## 2) Deploy on a VPS (Ubuntu) — works for ANY root-access server ("Pinnacle" VPS, Hostinger VPS, DigitalOcean, etc.)

```bash
# --- a. System packages ---
sudo apt update && sudo apt upgrade -y
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs postgresql postgresql-contrib nginx
sudo npm install -g pm2

# --- b. Database ---
sudo -u postgres psql -c "CREATE DATABASE app_db;"
sudo -u postgres psql -c "CREATE USER ncfx WITH PASSWORD 'STRONG_PASSWORD';"
sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE app_db TO ncfx;"

# --- c. App ---
cd /var/www && git clone <YOUR_REPO_URL> ncfx && cd ncfx
printf 'DATABASE_URL=postgresql://ncfx:STRONG_PASSWORD@127.0.0.1:5432/app_db\nNODE_ENV=production\n' > .env
npm install
npx drizzle-kit push        # create tables
npm run build

# --- d. Run with PM2 (auto-restart, survives reboot) ---
pm2 start "npm run start" --name ncfx
pm2 save && pm2 startup
```

### Nginx reverse proxy + HTTPS
```nginx
server {
  listen 80;
  server_name yourdomain.com;
  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```
```bash
sudo ln -s /etc/nginx/sites-available/ncfx /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d yourdomain.com      # free SSL
```

---

## 3) Easiest managed options (no server admin needed)

### A) Vercel + Neon (recommended for Next.js)
1. Push this repo to GitHub.
2. Create a free Postgres at https://neon.tech → copy its `DATABASE_URL`.
3. Import the repo at https://vercel.com → add env vars (`DATABASE_URL`, `NODE_ENV=production`).
4. Deploy. Then run `npx drizzle-kit push` locally pointed at the Neon URL.

### B) Railway (Node + Postgres in one place)
1. https://railway.app → New Project → Deploy from GitHub.
2. Add a **PostgreSQL** plugin → it provides `DATABASE_URL` automatically.
3. Set `NODE_ENV=production`. Build `npm run build`, start `npm run start`.
4. Run `npx drizzle-kit push` from Railway shell.

### C) Render
1. https://render.com → New **Web Service** from GitHub.
2. New **PostgreSQL** → copy Internal `DATABASE_URL` into the web service env.
3. Build `npm install && npm run build`, Start `npm run start`.

---

## 4) Post-deploy checklist (IMPORTANT before real users)

- [ ] Change the Super Admin password (login → Admin → edit your account).
- [ ] Remove the demo-credentials box from `src/app/login/page.tsx`.
- [ ] Set a strong `DATABASE_URL` password.
- [ ] Add `PAYSTACK_SECRET_KEY` and set the webhook URL in Paystack to
      `https://yourdomain.com/api/payments/paystack/webhook`.
- [ ] Confirm `https://yourdomain.com/api/health` returns `{"ok":true}`.

---

## Default demo logins (CHANGE THESE)
- Admin: `admin@nairobicoinfx.com` / `Admin@12345`
- User:  `demo@nairobicoinfx.com` / `Demo@12345`
