# Telegram Setup

Telegram support is configured at the workspace level. The manager needs one global bot token, and each workspace saves its own Telegram chat ID.

Plan note:

- `squire`: Telegram is ignored even if a chat ID is present
- `knight` and `guardian`: Telegram is active when both the bot token and `telegram_chat_id` are set

## 1. Create the Bot

1. Open Telegram and message `@BotFather`.
2. Run `/newbot`.
3. Choose a bot name and username.
4. Copy the bot token.

Put the token into manager `.env`:

```env
TELEGRAM_BOT_TOKEN=123456:example-token
```

## 2. Get the Chat ID

For a direct chat:

1. Start a conversation with your bot.
2. Send any message.
3. Visit:

```text
https://api.telegram.org/bot<YOUR_BOT_TOKEN>/getUpdates
```

4. Find `chat.id` in the response.

For a group:

1. Add the bot to the group.
2. Send a message in the group.
3. Use `getUpdates` and find the group `chat.id`.

## 3. Attach the Chat to the Workspace

Save the chat ID in the customer app, or update the account/client rows in Supabase if you are onboarding manually.

Example:

```sql
update public.customer_accounts
set telegram_chat_id = '123456789'
where account_code = 'acct_example';
```

If a workspace has both `discord_channel_id` and `telegram_chat_id`, Security Knight sends the alert to both destinations.

## Production rule

Use one private Telegram destination per customer workspace.

- direct chat is fine for one operator
- a private team group is better for production teams
- never reuse the same Telegram group across different customers
