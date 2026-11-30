<div align="center">

![Security Knight — Your servers. Your watch.](docs/assets/hero.svg)

**A little less log noise. A lot more “I know what’s happening.”**

[![Node.js 24 LTS](https://img.shields.io/badge/Node.js-24_LTS-c3f871?style=flat-square&labelColor=171f26&logo=nodedotjs)](https://nodejs.org/)
[![Local SQLite](https://img.shields.io/badge/storage-local_SQLite-79adc7?style=flat-square&labelColor=171f26&logo=sqlite)](docs/ARCHITECTURE.md)
[![MIT license](https://img.shields.io/badge/license-MIT-c3f871?style=flat-square&labelColor=171f26)](LICENSE)
[![Discord + Telegram](https://img.shields.io/badge/alerts-Discord_%2B_Telegram-79adc7?style=flat-square&labelColor=171f26)](#connect-your-alerts)

[**Explore the demo**](https://tig3r187.github.io/security-knight/) · [**Start your watch**](#quick-start) · [**Discord setup**](docs/DISCORD.md) · [**Telegram setup**](docs/TELEGRAM.md) · [**Contribute**](CONTRIBUTING.md)

</div>

---

Security Knight is an **open-source, self-hosted Linux monitoring companion**. A small agent reads supported logs, your manager groups repeated events into readable incidents, and alerts arrive in your own Discord channel or Telegram chat.

**Your machine. Your SQLite file. Your destinations.** No Supabase account, subscriptions, cloud database, or AI API key is required.

## See it in motion

![Illustrative animation: agent collects SSH events, saves an incident locally, and prepares Discord and Telegram alerts.](docs/assets/workflow.gif)

*Illustrative demo, not traffic from real servers. [Prefer a static overview?](docs/assets/hero.svg)*

[![Interactive watchtower with illustrative incidents and evidence](docs/assets/watchtower-preview.png)](https://tig3r187.github.io/security-knight/)

The [GitHub Pages playground](https://tig3r187.github.io/security-knight/) lets you trigger sample SSH, HTTP, and host events, inspect evidence, acknowledge incidents, preview messages, and switch between setup walkthroughs. It runs entirely in the browser and asks for **no credentials**. To preview it locally:

```sh
npm run demo
```

Open **http://127.0.0.1:4173**. This static demo needs neither the manager nor a database. Publication instructions are in [Deployment](docs/DEPLOYMENT.md#github-pages-demo).

## What’s under the helmet?

| Signal | What Knight watches | What you get |
| --- | --- | --- |
| Nginx | HTTP 4xx / 5xx responses | Application errors remain visible without automatically treating visitors as attackers |
| SSH | Supported failed-password, invalid-user, and max-attempt patterns | Repeated authentication events grouped for investigation |
| Fail2Ban | Ban events | Evidence and reviewable, time-limited protection recommendations |
| System logs | Memory pressure, crashes, disk and I/O problems | Host incidents with explanations suited to operational failures |

- **Local by design:** SQLite persistence, consistent backups, configurable retention.
- **Built to recover:** durable agent spooling, bounded retry, event deduplication, persistent delivery jobs.
- **Signal over noise:** five-minute incident groups, search, source/status filters, acknowledgement, resolution, and notification muting.
- **Private operator access:** HTTP-only sessions, origin checks, request limits, one-time agent keys stored as hashes, rotation, and revocation.
- **Clear health:** connectivity, unavailable sensors, spool depth, and delivery status are separate.
- **Monitor first:** agents never modify firewalls. Optional administrator-run protection requires explicit approval and expires automatically.
- **AI optional:** built-in explanations work out of the box. Optional Gemini enrichment receives only event category, source, severity, and HTTP status—not raw logs or IP addresses.

> Security Knight is a focused monitoring tool for a small self-hosted fleet. It is not a full intrusion detection suite or a guarantee that a host is safe. Supported log formats and operational limits are documented in [Architecture](docs/ARCHITECTURE.md).

## Quick start

**Requirements:** Node.js **24 LTS, version 24.13+**, npm, and Git. The manager runs on Linux, macOS, or Windows; the installed log agent targets Linux with systemd. Prefer a current patched Node 24 release.

```sh
git clone https://github.com/TIG3R187/security-knight.git
cd security-knight
npm ci
npm run setup
npm start
```

1. Open **http://localhost:4000**.
2. Open your generated `.env` **locally** and copy `MANAGER_ADMIN_KEY` into the sign-in form. Setup generates a random key; it never prints it.
3. In **Servers**, provision your first host. Save the one-time agent key privately.
4. Connect a destination below and [install the Linux agent](docs/INSTALLATION.md).
5. Verify the pipeline with `npm run test:alert` after placing that server’s key in `AGENT_API_KEY` in your local `.env`.

The default manager listens on loopback. For a remote manager, use an HTTPS reverse proxy and configure `MANAGER_BASE_URL`; see [Deployment](docs/DEPLOYMENT.md). Keep `.env`, database files, backups, and webhook URLs out of Git.

<details>
<summary><strong>Prefer Docker?</strong></summary>

Generate configuration first, then run the manager with a persistent volume:

```sh
npm run setup
docker compose up --build -d
```

Open http://localhost:4000. Compose exposes only the loopback interface. The agent still runs on each monitored host, outside this container. Do not use `docker compose down -v` unless you intend to erase your local database volume.

</details>

## Connect your alerts

<details open>
<summary><strong>Discord — a private channel webhook</strong></summary>

1. Create a private channel in your Discord server.
2. Open **Edit Channel → Integrations → Webhooks**, create a webhook, and copy its URL.
3. Set this in your local `.env`:

```dotenv
DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/ID/YOUR_PRIVATE_TOKEN
```

4. Restart the manager. In **Integrations**, click **Test Discord**.

No gateway bot, privileged intents, or shared Security Knight account is needed. [Full Discord guide](docs/DISCORD.md).

</details>

<details>
<summary><strong>Telegram — your own BotFather bot</strong></summary>

1. Message **@BotFather**, run `/newbot`, and save its token locally:

```dotenv
TELEGRAM_BOT_TOKEN=123456:YOUR_PRIVATE_BOT_TOKEN
```

2. Open your new bot and send `/start`. For a group, add the bot and send a command in that group.
3. Run the chat-discovery helper:

```sh
npm run telegram:chats
```

4. Copy your intended numeric chat ID to `TELEGRAM_CHAT_ID` in `.env`. Preserve a group ID’s minus sign.
5. Restart the manager, then click **Test Telegram** in **Integrations**.

Use a dedicated bot without an existing webhook. [Full Telegram guide and troubleshooting](docs/TELEGRAM.md).

</details>

## How the pieces fit

```mermaid
flowchart LR
  Logs[Linux log files] --> Agent[Unprivileged agent]
  Agent --> Spool[(Local retry spool)]
  Spool -->|HTTPS batches + unique key| Manager[Your manager]
  Manager --> DB[(Local SQLite)]
  DB --> Dashboard[Private watchtower]
  DB --> Worker[Persistent delivery worker]
  Worker --> Discord[Your Discord webhook]
  Worker --> Telegram[Your Telegram bot]
  Pages[GitHub Pages demo] -. sample data only .-> Browser[Visitor browser]
```

The Pages demo and your real installation are independent. Never deploy `.env`, runtime data, or the manager to GitHub Pages.

## Choose your next step

| I want to… | Go here |
| --- | --- |
| Get a first incident into the dashboard | [Getting started](docs/GETTING_STARTED.md) |
| Install, update, or remove the agent | [Linux installation](docs/INSTALLATION.md) |
| Set up Discord or Telegram | [Discord](docs/DISCORD.md) · [Telegram](docs/TELEGRAM.md) |
| Host the manager or publish the demo | [Deployment](docs/DEPLOYMENT.md) |
| Understand optional firewall protection | [Protection](docs/PROTECTION.md) |
| Back up, restore, or upgrade | [Operations and upgrades](docs/UPGRADING.md) |
| Inspect APIs, privacy, and design limits | [Architecture](docs/ARCHITECTURE.md) |
| See what changed from the old SaaS | [Revival milestones](docs/REVIVAL_STATUS.md) · [Changelog](CHANGELOG.md) |

<details>
<summary><strong>Contributor command palette</strong></summary>

```sh
npm run check          # syntax checks
npm run lint           # source lint
npm test               # persistence, auth, queues, feeds, and regression tests
npm run demo           # static preview on :4173
npm run demo:build     # static Pages artifact in dist/
npm run backup         # consistent local SQLite backup
npm run test:alert     # submit an operator-requested sample host event
npm run telegram:chats # discover your own bot's recent chats
node scripts/generate-readme-assets.mjs # regenerate the SVG and animated GIF
```

</details>

## A new open chapter

Security Knight began as a commercial experiment. This revival removes the paid tiers and hosted-database dependency, preserves the earlier frontend concepts in [`legacy/`](legacy/README.md), and makes the supported version self-hosted and open source.

Bring a useful bug report, a real log-format fixture, a clearer explanation, or an accessibility improvement. Read [Contributing](CONTRIBUTING.md), use [Issues](https://github.com/TIG3R187/security-knight/issues), and report security-sensitive problems through [Security](SECURITY.md).

<div align="center">

**Small agent. Clear signal. Your watch.**

[MIT licensed](LICENSE) · Built in the open by Security Knight contributors

</div>
