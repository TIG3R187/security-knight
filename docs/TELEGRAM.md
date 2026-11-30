# Connect your Telegram bot

Create a dedicated bot for your own installation. Its token stays on your manager.

1. In Telegram, open the verified **@BotFather** account and send `/newbot`.
2. Choose the display name and bot username. Store the returned token in local `.env`:

```dotenv
TELEGRAM_BOT_TOKEN=123456:YOUR_PRIVATE_TOKEN
TELEGRAM_CHAT_ID=
```

3. Open your new bot’s chat and send `/start`. Bots cannot begin a private conversation with a user who has not started them.
4. For a group destination, add the bot to your group and send a command such as `/start@your_bot_username` in that group. Give it permission to send messages. A private chat or group is easiest for the first test.
5. In the manager repository, run:

```sh
npm run telegram:chats
```

The helper reads the token locally, requests recent updates, and prints chat names, types, and numeric IDs. It does not print the bot token or consume updates with an offset. Choose the intended destination; a group’s ID may be negative.

6. Set the chosen `TELEGRAM_CHAT_ID` in `.env`, restart the manager, and click **Test Telegram** in **Integrations**.

## Troubleshooting

- No chat listed: send a fresh `/start` to the bot and retry. Updates are temporary; very old chats may not appear.
- Existing webhook or another poller: use a dedicated bot. Telegram `getUpdates` is unavailable while a webhook is configured. Changing an existing bot’s webhook can disrupt another application, so do not reuse it casually.
- Forbidden/chat not found: confirm the numeric ID, group membership, and permission to send. Preserve the leading minus sign.
- Channel destinations: the bot generally needs to be a channel administrator. First verify a private chat, then consult Telegram’s channel permissions.
- Configuration changed: restart the manager before retesting. Existing incidents stay in SQLite; failed jobs can be retried in the dashboard.

Never send your token to the Pages demo or publish it in Git. If it leaks, use BotFather to revoke it and update your local configuration.

Official references: [Bot creation](https://core.telegram.org/bots/features#creating-a-new-bot), [getUpdates](https://core.telegram.org/bots/api#getupdates), [sendMessage](https://core.telegram.org/bots/api#sendmessage).
