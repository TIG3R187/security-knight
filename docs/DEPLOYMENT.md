# Deployment Notes

## Platform Recommendation

### Recommended for the current product

Use an always-on host for the manager:

- Railway
- Render
- Fly.io
- a small Linux VPS

Security Knight's manager keeps a Discord bot connection open and serves webhook traffic, portal routes, dashboard routes, and API traffic. That fits a long-running Node service better than a request-only frontend host.

### Not recommended for the current manager

Do not use Vercel for the current manager process.

Vercel is fine later for a separate marketing frontend or a split frontend app, but the current manager is not just a static site or short-lived API route. It behaves like a long-running backend service.

## What Goes Where

### Railway hosts the manager

Deploy the **manager service** to Railway.

That single Railway service includes:

- the Express API
- the public site at `/`
- the customer app at `/app/`
- the operator dashboard at `/ops/`
- Lemon Squeezy webhook handling
- Discord and Telegram delivery
- the shared blacklist API

### Customer servers run the agent

Do **not** deploy the agent to Railway.

The agent belongs on each monitored Linux VPS because it needs local access to:

- `/var/log/nginx/access.log`
- `/var/log/fail2ban.log`
- `/var/log/auth.log`
- `/var/log/syslog`

### Supabase stays external

Supabase remains your managed database. Railway does not replace it in this setup.

## Railway

Use one Railway service for the repo root.

Railway should run:

```text
npm start
```

The app already respects Railway's injected `PORT`.

Recommended Railway healthcheck:

```text
/healthz
```

Recommended public URL shape:

```text
https://security-knight-production.up.railway.app
```

Or use your own custom domains and set:

```env
MANAGER_BASE_URL=https://app.your-domain.com
PUBLIC_SITE_URL=https://your-domain.com
```

If `MANAGER_BASE_URL` is not set, the manager can fall back to `RAILWAY_PUBLIC_DOMAIN`.

## Manager

The manager should run on a publicly reachable Linux host behind HTTPS.

Recommended production shape:

1. Linux VPS or VM
2. Node 20+
3. `pm2` or `systemd`
4. Reverse proxy such as Nginx or Caddy
5. Supabase configured
6. Discord and/or Telegram credentials configured

The operator dashboard is served directly by the manager at:

```text
https://manager.example.com/ops/
```

Required manager env:

```env
PORT=4000
MANAGER_BASE_URL=https://app.your-domain.com
PUBLIC_SITE_URL=https://your-domain.com
MANAGER_ADMIN_KEY=change-me
PARTNER_API_KEYS=
SUPABASE_URL=...
SUPABASE_SERVICE_ROLE_KEY=...
GEMINI_API_KEY=...
DISCORD_BOT_TOKEN=...
TELEGRAM_BOT_TOKEN=...
TELEGRAM_BOT_USERNAME=your_bot_username
LEMON_SQUEEZY_API_KEY=...
LEMON_SQUEEZY_STORE_ID=...
LEMON_SQUEEZY_KNIGHT_VARIANT_ID=...
LEMON_SQUEEZY_GUARDIAN_VARIANT_ID=...
LEMON_SQUEEZY_WEBHOOK_SECRET=...
GLOBAL_THREAT_MIN_DISTINCT_CLIENTS=5
GLOBAL_THREAT_WINDOW_HOURS=24
```

`PARTNER_API_KEYS` is optional. Leave it empty unless you later expose the shared blacklist to outside partners.

## Railway Setup Order

1. Push this repo to GitHub.
2. Create a new Railway project from that repo.
3. Set the service start command to `npm start` if Railway does not detect it automatically.
4. Add the env vars listed above.
5. Deploy once.
6. Open `/healthz` on the Railway URL and confirm the manager is live.
7. Point your Lemon Squeezy webhook to:

```text
https://your-domain.com/api/v1/webhooks/lemonsqueezy
```

8. Re-run `supabase/schema.sql` against Supabase.
9. Test `/`, `/app/`, and `/ops/`.

## Agent

The agent runs on each monitored Linux server and polls the manager for protection updates.

You can install it from the repo checkout with:

```bash
sudo bash scripts/linux/install-agent.sh \
  --manager-url https://manager.example.com \
  --api-key sk-live-server-001 \
  --sensors nginx,fail2ban,authlog,syslog
```

## Local Firewall Hooks

The agent can invoke a local block helper after it fetches new protection entries.

Examples:

```env
LOCAL_BLOCK_SCRIPT=/opt/security-knight/scripts/linux/block-ip-ufw.sh
```

or

```env
LOCAL_BLOCK_SCRIPT=/opt/security-knight/scripts/linux/block-ip-ipset.sh
```

## Protection Feed Behavior

- `squire`: the agent receives no protection entries
- `knight`: the agent receives IPs seen inside its own `account_code`
- `guardian`: the agent receives both local-account IPs and shared global blacklist IPs
