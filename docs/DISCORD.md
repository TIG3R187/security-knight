# Connect your Discord channel

Security Knight uses an incoming channel webhook. You do not need a Discord developer application, gateway connection, bot token, or privileged intents.

1. In a server you administer, create a private channel for alerts.
2. Open **Edit Channel → Integrations → Webhooks**. You need permission to manage webhooks.
3. Create a webhook named **Security Knight** and copy its URL. You can upload the repository’s helmet logo as the webhook avatar.
4. Put the URL in the manager’s local `.env`:

```dotenv
DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/ID/PRIVATE_TOKEN
```

5. Restart the manager (`npm start`, or `docker compose up -d --force-recreate` for Compose).
6. Sign into your private dashboard, open **Integrations**, and click **Test Discord**. Confirm the message arrives in the intended channel.

The manager deliberately waits for Discord to confirm the send and disables mentions. Untrusted log content cannot ping `@everyone` through this integration. It does not add global-block buttons to channel messages; protection review belongs in your authenticated dashboard.

## If the test fails

- Check that the URL points to `https://discord.com/api/webhooks/...`, without an old copied query or a trailing slash.
- Confirm the webhook still exists and targets the right channel. Create a replacement if it was deleted or leaked.
- Check outbound HTTPS connectivity. Never put a webhook secret in a browser URL, screenshot, or issue report.
- Restart after editing `.env`; configuration is read at startup.
- Incidents remain in SQLite if delivery fails. After fixing credentials, click **Retry failed deliveries**. Pending jobs retry automatically with backoff, up to eight failed attempts.

A provider acknowledgement followed by a process crash before the local checkpoint can produce a duplicate notification. Delivery is at least once across that crash boundary.

Official reference: [Discord Execute Webhook](https://discord.com/developers/docs/resources/webhook#execute-webhook).
