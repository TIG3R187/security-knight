# Server Setup and Instructions

This guide captures the exact steps we used to test Security Knight end-to-end without touching a real production server. It covers local setup, Discord/Telegram routing, and a clean test workflow for videos.

## 1) Manager prerequisites

Set these environment variables for the manager:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `DISCORD_BOT_TOKEN`
- `TELEGRAM_BOT_TOKEN`

Start the manager:

```bash
node apps/manager/src/server.js
```

Verify it can send:

```
http://127.0.0.1:4000/healthz
```

You should see `"discord": true` and `"telegram": true`. If not, restart the manager after fixing the env.

## 2) Discord channel routing

1. Add the Security Knight bot to the customer's Discord server.
2. Create a private channel for the customer (example: `#test-channel`).
3. Copy the **Channel ID** and save it in the customer workspace settings.
4. Ensure the bot has **View Channel**, **Send Messages**, and **Embed Links** in that channel.

## 3) Telegram routing

Telegram requires a **numeric chat ID** (not a t.me link).

1. Send any message to your bot.
2. Open:

```
https://api.telegram.org/bot<YOUR_BOT_TOKEN>/getUpdates
```

3. Copy the numeric `chat.id` value and save it in the customer workspace settings.

## 4) Create a customer workspace and server

1. Open the customer app and create or open a workspace.
2. Save the Discord Channel ID and Telegram Chat ID.
3. Add a server in the workspace and copy the **server API key** (`sk_live_...`).

## 5) Local agent test (no VPS needed)

Run the agent locally (Windows PowerShell):

```powershell
$env:MANAGER_URL="http://127.0.0.1:4000"
$env:AGENT_API_KEY="sk_live_XXXXXXXXXXXX"
$env:ENABLED_SENSORS="nginx,fail2ban"
$env:NGINX_LOG_PATH=".\tmp\nginx.log"
$env:FAIL2BAN_LOG_PATH=".\tmp\fail2ban.log"
node apps/agent/src/agent.js
```

Create the test log files and trigger alerts:

```powershell
New-Item -ItemType File -Force .\tmp\nginx.log | Out-Null
New-Item -ItemType File -Force .\tmp\fail2ban.log | Out-Null

Add-Content .\tmp\nginx.log '203.0.113.10 - - [05/Apr/2026:10:10:10 +0000] "GET /wp-login.php HTTP/1.1" 404 182 "-" "Mozilla/5.0"'
Add-Content .\tmp\fail2ban.log '2026-04-05 10:11:11,111 fail2ban.actions [123]: NOTICE [sshd] Ban 203.0.113.10'
```

You should see alerts in the configured Discord channel and Telegram chat.

## 6) Direct API test (no agent)

If you want to test without the agent:

```powershell
$body = @{
  source = "nginx"
  ip = "203.0.113.10"
  statusCode = 404
  rawLine = '203.0.113.10 - - [05/Apr/2026:10:10:10 +0000] "GET /wp-login.php HTTP/1.1" 404 182 "-" "Mozilla/5.0"'
  matchedAt = (Get-Date).ToString("o")
  metadata = @{
    sensorId = "nginx"
    eventCategory = "http_error"
    severity = "medium"
    method = "GET"
    path = "/wp-login.php"
  }
} | ConvertTo-Json -Depth 6

Invoke-RestMethod `
  -Uri "http://127.0.0.1:4000/api/v1/logs" `
  -Method Post `
  -Headers @{ "x-api-key" = "sk_live_XXXXXXXXXXXX" } `
  -ContentType "application/json" `
  -Body $body
```

## 7) RLS demo note (Supabase)

If you see `new row violates row-level security policy` errors during demos, you can disable RLS on demo tables:

```sql
alter table public.global_blacklist disable row level security;
alter table public.threat_events disable row level security;
alter table public.customer_accounts disable row level security;
alter table public.clients disable row level security;
alter table public.billing_sessions disable row level security;
alter table public.cancellation_feedback disable row level security;
```

Use this only for demos. For production, add RLS policies instead.

## 8) Video demo tips

- Label the alert as **Simulated** in your captions.
- Show the log line being appended, then cut to the Discord/Telegram alert.
- Keep the focus on the workflow: workspace → channels → alert.
