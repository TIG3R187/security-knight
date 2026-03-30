# Telegram Setup

Telegram support is per client. The manager needs a global bot token, and each client row needs the chat ID where alerts should be sent.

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

## 3. Attach the Chat to a Client

Update the client row in Supabase:

```sql
update public.clients
set telegram_chat_id = '123456789'
where api_key = 'sk-live-my-vps-001';
```

If a client row has both `discord_channel_id` and `telegram_chat_id`, Security Knight sends the alert to both destinations.
