# Render Deployment

`render.yaml` blueprint repo root me hai — poora stack ek saath deploy hota hai.

## Services

| Service | Type | URL pattern | Notes |
|---|---|---|---|
| `romeo-api` | Web (Node) | romeo-api.onrender.com | Express API, health check `/api/v1/health` |
| `romeo-web` | Web (Node) | romeo-web.onrender.com | Next.js customer site |
| `romeo-admin` | Static SPA | romeo-admin.onrender.com | React/Vite admin panel |
| `romeo-db` | PostgreSQL | — | `DATABASE_URL` auto-injected |
| `romeo-redis` | Key Value | — | `REDIS_URL` auto-injected (BullMQ) |

## Deploy steps

1. Render Dashboard → **New → Blueprint** → repo connect karo.
2. Blueprint `render.yaml` detect hoga — **Apply** karo. Pehli baar me
   `romeo-db` migrate + seed nahi hota; migrate `preDeployCommand` se automatic
   hota hai. Seed ke liye Render Shell me:
   `cd apps/api && pnpm db:seed`
3. Dashboard me in services ke env vars set karo (values kabhi commit mat karo):
   - `romeo-api`: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
     (live payments ke liye `PAYMENT_GATEWAY=razorpay` bhi change karo)
   - `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID` + `SMS_PROVIDER=msg91` (real OTP)
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` + `EMAIL_PROVIDER=smtp`
   - `ALERT_WEBHOOK_URL`, `SENTRY_DSN` (optional)

## CORS

- **Web:** same-origin `/api/v1` rewrite use karta hai → CORS ki zaroorat hi nahi.
- **Admin:** cross-origin call karta hai → `CORS_ORIGINS` me
  `https://romeo-admin.onrender.com` already set hai.
- Custom domain lagao to `romeo-api` ke `CORS_ORIGINS` me wo domain add karo.

## Razorpay webhook

Live payments ke liye Razorpay dashboard me webhook URL:
`https://romeo-api.onrender.com/api/v1/webhooks/razorpay`

## Notes

- Free tier pe services 15 min inactivity ke baad sleep karti hain — pehli
  request ~1 min lag sakti hai. Production ke liye `plan: starter` pe upgrade karo.
- `JWT_*_SECRET` auto-generate hote hain — manually set mat karo.
- Mobile app (Expo) ke liye API URL `https://romeo-api.onrender.com` use karo.
