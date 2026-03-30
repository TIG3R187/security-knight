# Plans and Entitlements

Security Knight now enforces three plans at the manager layer.

## Squire

- Price: `$0/month`
- Servers: `1`
- Alert mode: raw log text
- Channels: Discord only
- Protection feed: none
- Support: community
- Signup flow: instant portal signup, no hosted checkout

## Knight

- Price: `$19/month`
- Servers: up to `5`
- Alert mode: AI security stories
- Channels: Discord + Telegram
- Protection feed: account-local protection only
- Support: email
- Signup flow: hosted Lemon Squeezy checkout, then automatic portal activation

## Guardian

- Price: `$49/month`
- Servers: up to `20`
- Alert mode: AI security stories
- Channels: Discord + Telegram
- Protection feed: account-local protection plus shared global blacklist
- Support: 1-on-1 setup call
- Signup flow: hosted Lemon Squeezy checkout, then automatic portal activation

## Billing Notes

- `Squire` is the only public plan that can be created directly with `POST /api/v1/customer/signup`.
- `Knight` and `Guardian` should be created with `POST /api/v1/billing/checkout`, then activated by the Lemon Squeezy webhook.
- `PARTNER_API_KEYS` is not part of customer billing or customer onboarding. It is optional and only exists for future wholesale/API export of the shared blacklist.

## How To Model A Customer

Each monitored server still gets its own row in `public.clients`.

Important columns:

- `api_key`: unique per server / agent
- `plan`: `squire`, `knight`, or `guardian`
- `account_code`: shared value across servers that belong to the same paid customer
- `enabled`: whether that server is allowed to report and receive protection updates

Example:

```sql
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
  ('Acme Web 1', 'sk-acme-web-1', 'DISCORD_ID', 'TELEGRAM_ID', 'knight', 'acct_acme', true),
  ('Acme Web 2', 'sk-acme-web-2', 'DISCORD_ID', 'TELEGRAM_ID', 'knight', 'acct_acme', true);
```

## Enforcement Rules

- If `enabled=false`, the agent is rejected.
- If the number of enabled rows with the same `account_code` exceeds the plan limit, ingestion is rejected for that account.
- Telegram delivery only works for `knight` and `guardian`.
- The `GET /api/v1/global-blacklist/updates` feed is plan-aware:
  - `squire`: no protection updates
  - `knight`: account-local bad IP feed
  - `guardian`: account-local bad IP feed plus shared global blacklist entries
