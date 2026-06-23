#!/usr/bin/env bash
# =============================================================================
# NAIROBI COIN FX — one-shot VPS deploy script (Ubuntu 22.04/24.04)
# Run as root on a fresh HostPinnacle SM VPS:
#   bash deploy.sh
# It installs Node, PostgreSQL, Nginx, builds the app, and starts it with PM2.
# Edit the CONFIG block below before running.
# =============================================================================
set -euo pipefail

# ---------- CONFIG (edit these) ----------
REPO_URL="https://github.com/YOUR_USERNAME/YOUR_REPO.git"   # your code repo
APP_DIR="/var/www/ncfx"
DOMAIN="yourdomain.co.ke"                                    # your domain (A record -> this server IP)
DB_NAME="app_db"
DB_USER="ncfx"
DB_PASS="CHANGE_ME_STRONG_DB_PASSWORD"
ADMIN_EMAIL="admin@yourdomain.co.ke"
ADMIN_PASSWORD="CHANGE_ME_STRONG_ADMIN_PASSWORD"
PAYSTACK_SECRET_KEY=""                                       # optional: sk_live_...
OPENAI_API_KEY=""                                            # optional
# -----------------------------------------

echo "==> 1/7 System packages"
apt update && apt upgrade -y
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs postgresql postgresql-contrib nginx git
npm install -g pm2

echo "==> 2/7 Database"
sudo -u postgres psql -tc "SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'" | grep -q 1 || sudo -u postgres psql -c "CREATE DATABASE ${DB_NAME};"
sudo -u postgres psql -c "DO \$\$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='${DB_USER}') THEN CREATE ROLE ${DB_USER} LOGIN PASSWORD '${DB_PASS}'; END IF; END \$\$;"
sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE ${DB_NAME} TO ${DB_USER};"
sudo -u postgres psql -c "ALTER DATABASE ${DB_NAME} OWNER TO ${DB_USER};"

echo "==> 3/7 Get the code"
if [ -d "${APP_DIR}/.git" ]; then
  cd "${APP_DIR}" && git pull
else
  git clone "${REPO_URL}" "${APP_DIR}" && cd "${APP_DIR}"
fi

echo "==> 4/7 Environment file"
cat > "${APP_DIR}/.env" <<EOF
DATABASE_URL=postgresql://${DB_USER}:${DB_PASS}@127.0.0.1:5432/${DB_NAME}
NODE_ENV=production
ADMIN_EMAIL=${ADMIN_EMAIL}
ADMIN_PASSWORD=${ADMIN_PASSWORD}
PAYSTACK_SECRET_KEY=${PAYSTACK_SECRET_KEY}
OPENAI_API_KEY=${OPENAI_API_KEY}
EOF

echo "==> 5/7 Install, migrate, build"
cd "${APP_DIR}"
npm install
npx drizzle-kit push
npm run build

echo "==> 6/7 Start with PM2"
pm2 delete ncfx 2>/dev/null || true
pm2 start "npm run start" --name ncfx
pm2 save
pm2 startup systemd -u root --hp /root | tail -1 | bash || true

echo "==> 7/7 Nginx + reverse proxy"
cat > /etc/nginx/sites-available/ncfx <<EOF
server {
  listen 80;
  server_name ${DOMAIN} www.${DOMAIN};
  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Upgrade \$http_upgrade;
    proxy_set_header Connection 'upgrade';
    proxy_set_header Host \$host;
    proxy_set_header X-Real-IP \$remote_addr;
    proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto \$scheme;
    proxy_cache_bypass \$http_upgrade;
  }
}
EOF
ln -sf /etc/nginx/sites-available/ncfx /etc/nginx/sites-enabled/ncfx
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx

echo ""
echo "============================================================"
echo " App is live on http://${DOMAIN}  (and the server IP:3000)"
echo " Next: enable HTTPS ->  apt install -y certbot python3-certbot-nginx"
echo "                        certbot --nginx -d ${DOMAIN} -d www.${DOMAIN}"
echo " Verify:  curl http://127.0.0.1:3000/api/health"
echo "============================================================"
