# Start your watch

Use Node.js 24 LTS (24.13 or later in the 24 release line). A current patched release is recommended. You do not need Supabase, a paid plan, or an AI key.

```sh
git clone https://github.com/TIG3R187/security-knight.git
cd security-knight
npm ci
npm run setup
npm start
```

Open http://localhost:4000. Setup creates `.env` with a random `MANAGER_ADMIN_KEY`. Open that file locally and use the key to sign in. It belongs to this manager; there is no email account or subscription checkout. Sessions expire after eight hours and are invalidated by a manager restart. Changing the key and restarting revokes access.

1. Open **Servers**, add a host, and store its one-time key in your password manager.
2. Connect [Discord](DISCORD.md) or [Telegram](TELEGRAM.md), restart, and test delivery from **Integrations**.
3. [Install the agent](INSTALLATION.md) on the Linux machine that owns the log files. Configure an HTTPS manager origin for remote agents.
4. Inspect sensor health. A heartbeat means connectivity; a sensor marked `watching` means its log file is available. Missing sensors do not become silently healthy.
5. To test without an attack, set the provisioned key as `AGENT_API_KEY` and your origin as `MANAGER_URL` in your local `.env`, then run `npm run test:alert`. This creates a clearly labelled sample syslog incident. It does not fill a disk or probe SSH.
6. Open **Overview** to inspect evidence, acknowledge or resolve the incident. Real notifications are processed by the background worker.

Repeated events are grouped into five-minute windows. The incident count and retained-event count are independent of the number of rows currently displayed. Notification muting keeps incidents in storage. Protections remain recommendations until approved; the regular agent does not apply firewall rules.

The public [interactive demo](https://tig3r187.github.io/security-knight/) uses sample data only. `npm run demo` previews it locally without starting the manager.

For backups, disk retention, and upgrades, see [Operations](UPGRADING.md). For remote deployment and GitHub Pages, see [Deployment](DEPLOYMENT.md).
