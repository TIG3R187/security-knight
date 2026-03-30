# Getting Started

Security Knight has two moving parts:

- The **manager** accepts events, writes data to Supabase, scores bad IPs, and sends alerts.
- The **agent** runs on each Linux server and tails enabled sensors.

## The Operator Flow

1. Choose a plan: `squire`, `knight`, or `guardian`.
2. Create or onboard the customer in `/portal/` or via `customer_accounts`.
3. Create one `public.clients` row per monitored server.
4. Reuse the same `account_code` across all servers owned by the same customer.
5. Install the agent on each Linux server with that row's `api_key`.
6. Watch alerts land in the customer's own Discord and, for paid tiers, Telegram.
7. Inspect `public.threat_events`, `public.global_blacklist`, `/portal/`, and `/dashboard/`.

## Current Sensors

- `nginx`
- `fail2ban`
- `authlog`
- `syslog`

Default enabled sensors:

```env
ENABLED_SENSORS=nginx,fail2ban
```

Full sensor set:

```env
ENABLED_SENSORS=nginx,fail2ban,authlog,syslog
```

## Current Destinations

- Discord
- Telegram

Slack is intentionally deferred for a later pass.

## Real-Time Plan Behavior

- `squire`
  - receives raw alerts
  - no protection feed

- `knight`
  - receives AI stories
  - receives account-local protection updates

- `guardian`
  - receives AI stories
  - receives account-local protection updates
  - receives shared global blacklist updates

## Shared Shield Logic

- Every IP-based event updates `public.global_blacklist`.
- `GLOBAL_THREAT_MIN_DISTINCT_CLIENTS` and `GLOBAL_THREAT_WINDOW_HOURS` decide when an IP becomes a shared global threat.
- `squire` gets no protection feed.
- `knight` gets account-local protection only.
- `guardian` gets account-local protection plus the shared global blacklist.

## Safety Note

The agent does not probe the customer's website or SSH service. It tails local logs and reports outbound to the manager. That is why local Fail2Ban on the customer server should not classify the agent itself as an attacker.
