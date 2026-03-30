# Customer Portal

Security Knight now has two surfaces:

- `/portal/`: customer-facing signup and account portal
- `/dashboard/`: operator/admin dashboard

## Customer Flow

1. A customer opens `/portal/`
2. They choose `Squire`, `Knight`, or `Guardian`
3. `Squire` signs up instantly and gets a private `portal_access_token`
4. `Knight` and `Guardian` are redirected to hosted Lemon Squeezy checkout
5. After the Lemon Squeezy webhook confirms payment, the customer account is activated automatically
6. The customer provisions one or more server install keys
7. They run the Linux installer on each VPS with that server key
8. They set their own Discord channel ID and/or Telegram chat ID in the portal
9. Alerts are delivered to that customer's own destinations

## Important Model

- `customer_accounts`: the business/customer account
- `clients`: individual agent/server records under that account
- `portal_access_token`: the customer login token for `/portal/`
- `api_key`: the per-server agent key used by the Linux agent

This means Security Knight no longer needs the operator to be the message destination.

## New Customer Endpoints

- `POST /api/v1/customer/signup`
- `POST /api/v1/billing/checkout`
- `GET /api/v1/billing/session`
- `GET /api/v1/customer/overview`
- `PATCH /api/v1/customer/settings`
- `POST /api/v1/customer/servers`

Customer auth uses:

```text
x-customer-access-token
```

## Telegram Delivery

Telegram is still delivered by your single global Security Knight bot, but the destination is the customer's own chat ID.

Customers can use:

- a private 1:1 chat with the bot
- a team group where the bot has been added

The `telegram_chat_id` saved on the customer account is copied to that account's servers so messages go to the customer, not the platform operator.

If you set `TELEGRAM_BOT_USERNAME`, the portal shows a direct `t.me/...` link to your official bot.

## Lemon Squeezy Setup

Paid checkout requires these manager env vars:

- `LEMON_SQUEEZY_API_KEY`
- `LEMON_SQUEEZY_STORE_ID`
- `LEMON_SQUEEZY_KNIGHT_VARIANT_ID`
- `LEMON_SQUEEZY_GUARDIAN_VARIANT_ID`
- `LEMON_SQUEEZY_WEBHOOK_SECRET`

Webhook target:

```text
POST /api/v1/webhooks/lemonsqueezy
```

The manager verifies the `X-Signature` header against the raw request body before activating the paid account.

## About `PARTNER_API_KEYS`

`PARTNER_API_KEYS` is optional.

It does **not** affect the customer portal, signup, checkout, Discord delivery, or Telegram delivery.

It only exists for a future B2B/export scenario where Security Knight sells or exposes the shared blacklist to external partners through the partner API.

## Current Onboarding Boundary

The customer portal provisions real server API keys and install instructions, but the current Linux installer still expects the Security Knight repo to already exist on the VPS.

So the current install experience is:

1. Clone the Security Knight repo onto the server
2. Run the generated `install-agent.sh` command from the portal

The next deployment step can improve this into a full remote bootstrap installer.
