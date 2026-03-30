# Installation Guide

## 1. Apply The Schema

Run [schema.sql](c:/Users/USER/Documents/security knight/supabase/schema.sql) in Supabase.

This adds:

- `customer_accounts`
- `clients`
- `global_blacklist`
- `threat_events`
- tier and activity columns: `plan`, `account_code`, `enabled`, `last_seen_at`

## 2. Understand The Two Product Surfaces

- `/portal/`: customer-facing signup and account portal
- `/dashboard/`: operator/admin overview

Customers belong in `customer_accounts`.
Servers/agents belong in `clients`.

Each customer can have multiple servers under one `account_code`.

## 3. Customer Provisioning Model

The best flow is:

1. Create the customer account
2. Assign the plan
3. Create one `clients` row per monitored server
4. Reuse the same `account_code` for every server owned by that customer
5. Save the customer's own Discord and/or Telegram destination

Example for a `guardian` customer with two servers:

```sql
insert into public.customer_accounts (
  account_code,
  company_name,
  contact_email,
  plan,
  discord_channel_id,
  telegram_chat_id,
  portal_access_token,
  billing_status
)
values (
  'acct_acme',
  'Acme Hosting',
  'ops@acme.com',
  'guardian',
  'DISCORD_CHANNEL_ID',
  'TELEGRAM_CHAT_ID',
  'sk_portal_acme_example',
  'manual_active'
);

insert into public.clients (
  name,
  api_key,
  discord_channel_id,
  telegram_chat_id,
  plan,
  account_code,
  enabled
)
values
  ('Acme Edge 1', 'sk-acme-edge-1', 'DISCORD_CHANNEL_ID', 'TELEGRAM_CHAT_ID', 'guardian', 'acct_acme', true),
  ('Acme Edge 2', 'sk-acme-edge-2', 'DISCORD_CHANNEL_ID', 'TELEGRAM_CHAT_ID', 'guardian', 'acct_acme', true);
```

## 4. Configure And Start The Manager

Required manager env:

```env
PORT=4000
PUBLIC_MANAGER_URL=https://manager.example.com
MANAGER_ADMIN_KEY=change-me
SUPABASE_URL=...
SUPABASE_SERVICE_ROLE_KEY=...
GEMINI_API_KEY=...
DISCORD_BOT_TOKEN=...
TELEGRAM_BOT_TOKEN=...
TELEGRAM_BOT_USERNAME=...
PARTNER_API_KEYS=
GLOBAL_THREAT_MIN_DISTINCT_CLIENTS=5
GLOBAL_THREAT_WINDOW_HOURS=24
```

Start it:

```bash
npm install
npm run dev:manager
```

## 5. Install The Agent Safely On The Customer Server

Security Knight should be treated as a log reader plus outbound reporting agent.

Safe deployment rules:

1. Install it on the server you want to monitor
2. Give it read access to logs, not shell access to other systems
3. Run it as a dedicated service user
4. Let it make outbound HTTPS calls to the manager only
5. Use the local block script only if you intentionally want automated firewall changes

The installer now creates a dedicated `security-knight` service user, adds it to common log-reading groups like `adm` when available, and runs the systemd service with basic hardening flags.

Manual env:

```env
MANAGER_URL=https://manager.example.com
AGENT_API_KEY=sk-acme-edge-1
ENABLED_SENSORS=nginx,fail2ban,authlog,syslog
NGINX_LOG_PATH=/var/log/nginx/access.log
FAIL2BAN_LOG_PATH=/var/log/fail2ban.log
AUTH_LOG_PATH=/var/log/auth.log
SYSLOG_PATH=/var/log/syslog
GLOBAL_BLACKLIST_POLL_INTERVAL_MS=60000
GLOBAL_BLACKLIST_SYNC_LIMIT=100
AGENT_USER_AGENT=SecurityKnightAgent/0.1
LOCAL_BLOCK_SCRIPT=/opt/security-knight/scripts/linux/block-ip-ufw.sh
```

Or use the helper installer on Linux:

```bash
sudo bash scripts/linux/install-agent.sh \
  --manager-url https://manager.example.com \
  --api-key sk-acme-edge-1 \
  --sensors nginx,fail2ban,authlog,syslog
```

Important:

- The current installer still expects the Security Knight repo to already exist on the VPS
- The agent does not crawl the customer's website or hit local login forms
- It tails existing log files and sends normalized events to the manager

## 6. Why Fail2Ban Should Not Ban Security Knight

On the customer host, Security Knight is not an inbound attacker.

It does **not**:

- brute-force SSH
- crawl the local website
- probe `/wp-login.php`
- hit local Nginx routes to “test” the site

It only:

- reads existing logs from disk
- posts outbound events to your manager
- polls the manager for protection updates

That means local Fail2Ban should not treat the agent itself as a bot on the customer server.

If you run Fail2Ban on the **manager** host too, exclude or safely handle the manager API paths used by agents:

- `POST /api/v1/logs`
- `GET /api/v1/global-blacklist/updates`

## 7. Real-Time Update Behavior By Plan

- `squire`
  - raw alert delivery
  - Discord only
  - no protection feed

- `knight`
  - AI security stories
  - Discord + Telegram
  - account-local protection feed only
  - agents receive IP updates seen within that customer's own account

- `guardian`
  - AI security stories
  - Discord + Telegram
  - account-local protection plus shared global blacklist
  - agents receive shared fleet intelligence after the configured threshold is met

## 8. Validate

1. Trigger a known bad request or failed SSH login.
2. Confirm the manager accepts the event.
3. Confirm Discord and/or Telegram receives it based on the plan and the customer's own configured destination.
4. Confirm `public.threat_events` has the event.
5. Confirm `public.global_blacklist` updates for IP-based events.
6. Confirm `/portal/` shows the customer's own servers and incidents.
