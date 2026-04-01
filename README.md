# Security Knight

Security Knight turns server security events into operator-readable alerts and shared IP intelligence.

Today the platform includes:

- Linux agents for `nginx`, `fail2ban`, `authlog`, and `syslog`
- a Node/Express manager
- a production entrypoint via `npm start` for Railway or any Node host
- a public landing site at `/`
- a customer app served by the manager at `/app/`
- an operator dashboard served by the manager at `/ops/`
- Discord and Telegram delivery
- Supabase-backed threat history and blacklist storage
- plan-aware protection tiers: `squire`, `knight`, and `guardian`

## Product Tiers

| Plan | Price | Servers | Alert Mode | Channels | Protection Feed |
| --- | --- | --- | --- | --- | --- |
| Squire | `$0/month` | 1 | Raw log text | Discord | None |
| Knight | `$19/month` | Up to 5 | AI Security Stories | Discord + Telegram | Account-local protection |
| Guardian | `$49/month` | Up to 20 | AI Security Stories | Discord + Telegram | Account-local protection + shared global blacklist |

## Core Components

- `apps/agent`: tails enabled sensors and posts normalized events to the manager
- `apps/manager`: accepts events, scores bad IPs, stores data, and sends notifications
- `supabase/schema.sql`: schema and migration-safe alterations
- `scripts/linux`: installer and firewall helper scripts
- `docs/`: user-facing setup, plans, data visibility, and deployment notes

## Main Endpoints

- `POST /api/v1/logs`
- `GET /api/v1/global-blacklist/updates`
- `GET /api/v1/global-blacklist`
- `POST /api/v1/global-blacklist/manual-block`
- `GET /api/v1/partner/global-blacklist`
- `GET /api/v1/plans`
- `POST /api/v1/customer/signup`
- `GET /api/v1/customer/overview`
- `PATCH /api/v1/customer/settings`
- `POST /api/v1/customer/servers`
- `GET /api/v1/dashboard/summary`
- `GET /api/v1/threat-events`
- `GET /api/v1/clients`

## Quick Start

1. Copy [.env.example](c:/Users/USER/Documents/security knight/.env.example) to `.env`
2. Apply [schema.sql](c:/Users/USER/Documents/security knight/supabase/schema.sql) in Supabase
3. Start the manager with `npm run dev:manager`
4. Create `public.clients` rows with `plan`, `account_code`, and API keys
5. Install the agent on each Linux VPS
6. Validate that events appear in Discord / Telegram and in `public.threat_events`
7. Open `/` for the public site, `/app/` for customer onboarding, or `/ops/` for operator oversight

## Docs

- [Getting Started](c:/Users/USER/Documents/security knight/docs/GETTING_STARTED.md)
- [Customer App](c:/Users/USER/Documents/security knight/docs/CUSTOMER_PORTAL.md)
- [Discord Setup](c:/Users/USER/Documents/security knight/docs/DISCORD.md)
- [Plans and Entitlements](c:/Users/USER/Documents/security knight/docs/PLANS.md)
- [Installation Guide](c:/Users/USER/Documents/security knight/docs/INSTALLATION.md)
- [Deployment Notes](c:/Users/USER/Documents/security knight/docs/DEPLOYMENT.md)
- [Acquire Listing Package](c:/Users/USER/Documents/security knight/docs/ACQUIRE_LISTING_PACKAGE.md)
- [Acquire Data Room Checklist](c:/Users/USER/Documents/security knight/docs/ACQUIRE_DATA_ROOM_CHECKLIST.md)
- [Telegram Setup](c:/Users/USER/Documents/security knight/docs/TELEGRAM.md)
- [Blacklist and Data Visibility](c:/Users/USER/Documents/security knight/docs/DATA_VISIBILITY.md)
- [Partner API](c:/Users/USER/Documents/security knight/docs/PARTNER_API.md)
