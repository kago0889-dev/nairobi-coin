# 💻 Run NAIROBI COIN FX locally (test on your own computer)

## What you need first (install once)
1. **Node.js 20 or newer** → https://nodejs.org (download the LTS installer)
2. **PostgreSQL** → https://www.postgresql.org/download/
   - During install, remember the **password** you set for the `postgres` user.

Check they're installed (open a terminal / Command Prompt):
```bash
node -v      # should print v20.x or higher
psql --version
```

---

## Step 1 — Get the code onto your computer
Download/export this project from Arena (or `git clone` your repo), then open a
terminal **inside the project folder** (the folder that has `package.json`).

---

## Step 2 — Create the database
Open a terminal and run (it will ask for your postgres password):
```bash
# Windows (psql shell) / Mac / Linux:
psql -U postgres -c "CREATE DATABASE app_db;"
```
If `psql` isn't found on Windows, open **"SQL Shell (psql)"** from the Start menu
and run: `CREATE DATABASE app_db;`

---

## Step 3 — Configure environment
Copy the example env file and edit it:
```bash
cp .env.example .env
```
Open `.env` and set your `DATABASE_URL` with YOUR postgres password, e.g.:
```
DATABASE_URL=postgresql://postgres:YOURPASSWORD@127.0.0.1:5432/app_db
NODE_ENV=development
```

---

## Step 4 — Install & create tables
```bash
npm install
npx drizzle-kit push      # creates all tables
```

---

## Step 5 — Run it
```bash
npm run dev
```
Open **http://localhost:3000** in your browser. 🎉

The admin + demo accounts and all sample data (bots, traders, signals, news)
are created automatically the first time you open the site.

### Login
- Admin: `admin@nairobicoinfx.com` / `Admin@12345`
- User:  `demo@nairobicoinfx.com` / `Demo@12345`

---

## Troubleshooting
| Problem | Fix |
|---|---|
| `ECONNREFUSED 127.0.0.1:5432` | PostgreSQL isn't running. Start the Postgres service. |
| `password authentication failed` | Wrong password in `.env` `DATABASE_URL`. |
| `database "app_db" does not exist` | Run Step 2 again. |
| Port 3000 in use | Run `npm run dev -- -p 3001` and open :3001 |
| Tables missing / errors | Re-run `npx drizzle-kit push` |

---

## Production build test (optional)
```bash
npm run build
npm run start     # serves the optimized production build on :3000
```
