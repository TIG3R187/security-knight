# Getting Started With Security Knight

Security Knight is a security operations SaaS for small teams and server operators. It turns raw server logs into readable threat stories and routes them to each customer’s private Discord or Telegram channel while building a shared bad‑IP blacklist for higher‑tier protection.

In short: **one lightweight agent per server**, **one workspace per customer**, **alerts that stay private**, and **a global shield that improves as more threats are seen**.

## What the product does

- Reads supported server logs from your Linux machine
- Turns threat activity into alerts your team can understand
- Sends those alerts to your own Discord or Telegram destination
- Shows your incidents, server status, and threat radar inside the customer app

## Choose the plan that fits your team

- `Squire`
  - 1 server
  - Discord delivery
  - raw alert delivery

- `Knight`
  - up to 5 servers
  - Discord and Telegram
  - AI security stories
  - account-level protection feed

- `Guardian`
  - up to 20 servers
  - Discord and Telegram
  - AI security stories
  - shared global blacklist protection

## What happens after signup

1. Choose your plan from the public site.
2. Open the customer app.
3. Create your workspace if you are starting on `Squire`, or complete checkout if you chose a paid plan.
4. Save your account access key somewhere safe.
5. Link your Discord channel and, if your plan includes it, your Telegram chat or group.
6. Provision a server key and install the agent on your Linux server.
7. Watch incidents appear in your workspace and arrive in your chosen destination.

## Where alerts go

Alerts go to the destination saved on **your account**.

- Discord alerts go to the channel ID you save in the customer app
- Telegram alerts go to the chat ID you save in the customer app

Security Knight sends the message, but the destination belongs to your team, not to the platform operator.

For production:

- use one private Discord channel per workspace
- use one private Telegram chat or team group per workspace
- never point two different customers at the same destination

## What you can see inside the customer app

- plan and billing status
- linked Discord and Telegram destinations
- provisioned server keys
- install instructions for Linux
- threat radar
- recent incidents
- protection feed entries for eligible plans

## How the protection feed works

- `Squire` does not include a protection feed
- `Knight` receives protection updates based on activity seen inside its own account
- `Guardian` receives account-level protection plus shared network intelligence when an IP is promoted to the global blacklist

## Safety note

The Security Knight agent does **not** crawl your website or brute-force your SSH service.

It only:

- reads local log files
- sends outbound reports to the manager
- polls for protection updates

That means the agent itself should not look like an attacker to your local Fail2Ban setup.
