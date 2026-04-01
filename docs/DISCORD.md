# Discord Setup

Use one private Discord destination per Security Knight workspace.

## Production rule

Do **not** send multiple customers into one shared channel.

The recommended production model is:

1. the customer invites the Security Knight bot into **their own Discord server**
2. the customer creates one private alert channel, such as `#security-alerts`
3. only that customer's team can view that channel
4. the customer copies that channel ID into the Security Knight customer app

If you host the Discord server yourself, create one locked channel per customer and restrict access carefully. A customer-owned server is cleaner.

## What happens after you save the channel

The channel ID is stored on the workspace.

That means:

- all servers inside the same workspace use that destination
- other workspaces do not use it
- if two customers save the same channel ID, their alerts will mix

## How to get the Discord channel ID

1. Turn on Discord Developer Mode.
2. Open the customer's Discord server.
3. Right-click the private alert channel.
4. Click `Copy Channel ID`.
5. Paste that value into the Security Knight customer app.

## Good production checklist

1. Create a private channel for alerts.
2. Confirm the Security Knight bot can view and send messages there.
3. Confirm only the customer's team can see the channel.
4. Save that channel ID in the customer app.
5. Trigger one test event and confirm the alert appears only in that channel.
