# Customer App Guide

The customer app is where you manage your Security Knight workspace after signup or checkout.

## What you can do inside the app

- create or reopen your workspace
- save your Discord and Telegram destinations
- provision a unique key for each server
- copy the install command for Linux
- see recent incidents and threat activity
- review your protection feed if your plan includes it

## How sign-in works today

Security Knight currently uses:

- your work email
- your account access key

Keep that access key private. It is the credential that opens your workspace until full email-based authentication is added.

## Integrations

Inside the app you can save:

- `Discord Channel ID`
- `Telegram Chat ID`

These are **workspace-level** destinations. Every server inside the same workspace uses the same saved destinations unless you change them.

Use private, customer-owned destinations:

- Discord: a private customer channel, ideally inside the customer's own server
- Telegram: the customer's own private bot chat or team group

Do not reuse one shared demo channel or Telegram group across multiple customers.

Plan behavior:

- `Squire`
  - Discord only

- `Knight`
  - Discord and Telegram

- `Guardian`
  - Discord and Telegram

If Telegram is not included on your plan, the field stays visible but locked.

## Servers

The `Servers` section is where you:

1. add a new VPS or server
2. receive a unique install key
3. copy the install command for that machine

Every monitored server should have its own server key.

## Threat radar

The radar gives you a quick visual read on where recent activity is coming from across your workspace.

Use it to spot:

- repeated attacks against one server
- a burst of activity across multiple sensors
- whether incidents are mostly network-facing or system-facing

## Recent incidents

The incident feed shows the latest events Security Knight has processed for your account.

For each incident, you can see:

- which server reported it
- which source triggered it
- when it happened
- the generated story or raw alert, depending on your plan

## Protection feed

Protection feed behavior depends on your plan:

- `Squire`
  - no protection feed

- `Knight`
  - account-level protection only

- `Guardian`
  - account-level protection plus shared global blacklist entries

## Telegram setup

If your plan includes Telegram:

1. message the official Security Knight bot
2. get your Telegram chat ID or group chat ID
3. paste that value into the customer app
4. save your settings

Once saved, Telegram alerts go to your own chat or group.

## Discord setup

For Discord:

1. invite the Security Knight bot to your own Discord server, or create a locked channel for your team
2. create a private alert channel
3. copy that channel ID
4. save it in the customer app

Once saved, Discord alerts go only to that channel.

## Good first checklist

1. Open your workspace.
2. Save your Discord channel ID.
3. Save your Telegram chat ID if your plan allows it.
4. Add your first server.
5. Run the install command on that Linux machine.
6. Trigger one test event.
7. Confirm the incident appears in the app and your alert destination.

## Discontinue the service

If you want to stop using Security Knight:

1. Use the **Discontinue Service** section in the customer app to submit optional feedback.
2. Follow the uninstall steps to remove the agent from your server.

The uninstall steps are also listed in the installation guide.
