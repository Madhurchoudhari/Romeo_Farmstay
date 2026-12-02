# Romeo Farmstay — Deployment Guide (Single Linux VPS in India)

## 1. Architecture Overview

- **OS:** Ubuntu 24.04 LTS (Mumbai / Bangalore region VPS, e.g. 2–4 vCPU, 4–8 GB RAM).
- **Reverse Proxy:** Nginx + Let's Encrypt (`certbot`) terminating TLS and routing:
  - `romeofarmstay.in` -> `127.0.0.1:3000` (`romeo-web`, Next.js)
  - `admin.romeofarmstay.in` -> `/var/www/romeo-farmstay/apps/admin/dist` (static Vite bundle)
  - `api.romeofarmstay.in` -> `127.0.0.1:4000` (`romeo-api`, Express)
- **Process Manager (PM2):** Defined in [ecosystem.config.cjs](file:///e:/Romeofarmstay/deploy/ecosystem.config.cjs):
  - `romeo-api` (`RUN_INPROCESS_WORKERS=false`, cluster mode)
  - `romeo-worker` (`apps/api/dist/worker.js`, standalone BullMQ worker process)
  - `romeo-web` (`next start -p 3000`)
- **Database (PostgreSQL 16+):** Local or managed PostgreSQL with `btree_gist` extension enabled.
  - Use a dedicated migration role for `prisma migrate deploy`, and a least-privilege app role (`SELECT, INSERT, UPDATE, DELETE` on app tables only) for `DATABASE_URL` in runtime `.env`.
- **Redis 7+:** Bound to `127.0.0.1`, `requirepass` configured, AOF persistence enabled (`appendonly yes`).

---

## 2. Initial VPS Provisioning Steps

```bash
# 1. Install Node 22, pnpm 9, pm2, nginx, certbot, postgresql-16, redis-server
sudo apt update && sudo apt install -y nginx certbot python3-certbot-nginx postgresql postgresql-contrib redis-server
npm install -g pnpm@9 pm2

# 2. Configure PostgreSQL least-privilege app user & btree_gist
sudo -u postgres psql -c "CREATE DATABASE romeo_farmstay;"
sudo -u postgres psql -d romeo_farmstay -c "CREATE EXTENSION IF NOT EXISTS btree_gist;"

# 3. Configure Redis password & AOF in /etc/redis/redis.conf
# requirepass <STRONG_REDIS_PASSWORD>
# appendonly yes
# bind 127.0.0.1 ::1
sudo systemctl restart redis-server

# 4. Clone repo to /var/www/romeo-farmstay, create .env files, install & build
cd /var/www/romeo-farmstay
pnpm install --frozen-lockfile
pnpm --filter @romeo/shared build
pnpm --filter @romeo/api db:generate
pnpm --filter @romeo/api db:migrate
pnpm --filter @romeo/api build
pnpm --filter @romeo/admin build
pnpm --filter @romeo/web build

# 5. Start processes & configure Nginx + SSL
pm2 start deploy/ecosystem.config.cjs
pm2 save
sudo cp deploy/nginx/romeo-farmstay.conf /etc/nginx/sites-available/romeo-farmstay
sudo ln -s /etc/nginx/sites-available/romeo-farmstay /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d romeofarmstay.in -d www.romeofarmstay.in -d admin.romeofarmstay.in -d api.romeofarmstay.in
```

---

## 3. Automated Backups & Smoke Tests

- **Daily Backup Cron (02:30 IST):**
  ```cron
  30 2 * * * DATABASE_URL="postgresql://..." /var/www/romeo-farmstay/scripts/backup-db.sh >> /var/log/romeo-backup.log 2>&1
  ```
- **Post-Deploy Smoke Test:**
  ```bash
  API_URL=https://api.romeofarmstay.in WEB_URL=https://romeofarmstay.in ADMIN_URL=https://admin.romeofarmstay.in ./scripts/smoke-test.sh
  ```

---

## 4. Razorpay LIVE-Mode & External Services Checklist

1. **Razorpay LIVE Switch:**
   - Complete Razorpay KYC and activate LIVE mode.
   - Set `PAYMENT_GATEWAY=razorpay`, `RAZORPAY_KEY_ID=rzp_live_...`, `RAZORPAY_KEY_SECRET=...`, `RAZORPAY_WEBHOOK_SECRET=...` in `apps/api/.env` and `NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_live_...` in `apps/web/.env`.
   - Register `https://api.romeofarmstay.in/api/v1/webhooks/razorpay` in Razorpay Dashboard -> Webhooks for `payment.captured`, `payment.failed`, `refund.processed`, `refund.failed`.
   - Run a ₹1 live test booking and full refund end-to-end.
2. **SMS (MSG91) & Email (SMTP):**
   - Set `SMS_PROVIDER=msg91`, `MSG91_AUTH_KEY`, and DLT-approved `MSG91_TEMPLATE_ID`.
   - Verify OTP delivery on Jio, Airtel, and Vi numbers.
3. **Push Notifications (Expo / FCM / APNs):**
   - Upload FCM v1 service account key & APNs `.p8` key in Expo EAS (`eas credentials`).
4. **DNS, SSL & Monitoring:**
   - Verify A records for `@`, `www`, `admin`, `api` point to VPS IP.
   - Configure uptime monitor (BetterStack / UptimeRobot) on `https://api.romeofarmstay.in/api/v1/health/ready` (1-min interval) and set `SENTRY_DSN` + `ALERT_WEBHOOK_URL`.
