# Install Security Knight On Your Server

This guide is for customers who want to connect a Linux server to their Security Knight workspace safely.

## Before you start

Make sure you already have:

- a Security Knight workspace
- your account access key
- at least one provisioned server key in the customer app
- a Linux server where you can read the relevant log files

## What the agent needs

The agent is a local log reader plus an outbound reporting service.

It needs:

- read access to the log files you enable
- outbound network access to your Security Knight manager URL
- a valid server key created inside your workspace

It does **not** need:

- inbound access from the internet
- access to your database credentials
- permission to log in to other machines

## Supported sensors

- `nginx`
- `fail2ban`
- `authlog`
- `syslog`

Default sensors:

```env
ENABLED_SENSORS=nginx,fail2ban
```

Full sensor set:

```env
ENABLED_SENSORS=nginx,fail2ban,authlog,syslog
```

## Step 1: Link your destinations first

Before installing the agent, open the customer app and save:

- your Discord channel ID
- your Telegram chat ID if your plan includes Telegram

That way your first alert already knows where to go.

## Step 2: Provision a server key

Inside the customer app:

1. Open the `Servers` section.
2. Add your server name.
3. Copy the new install key shown for that server.

Every server should use its own key.

## Step 3: Place the Security Knight repo on the server

The current installer expects the Security Knight repo to already exist on the Linux machine.

That means your current install flow is:

1. place or clone the repo on the server
2. run the generated install command from inside that repo

## Step 4: Run the installer

Example:

```bash
sudo bash scripts/linux/install-agent.sh \
  --manager-url https://your-manager-domain.example \
  --api-key sk_live_your_server_key \
  --sensors nginx,fail2ban,authlog,syslog
```

The installer creates a dedicated `security-knight` service user, applies basic service hardening, and starts the agent as a systemd service.

## Step 5: Confirm your log paths

If your server uses the default paths, these are the common values:

```env
NGINX_LOG_PATH=/var/log/nginx/access.log
FAIL2BAN_LOG_PATH=/var/log/fail2ban.log
AUTH_LOG_PATH=/var/log/auth.log
SYSLOG_PATH=/var/log/syslog
```

If your distro or stack uses different paths, update them before starting the service.

## Step 6: Verify the first alert

After install:

1. trigger a known bad request or failed login
2. open the customer app
3. confirm the event appears in the incident feed
4. confirm the alert lands in your saved Discord or Telegram destination

## Safe deployment notes

- Run the agent only on servers you own or administer
- Give it log access, not broad system privileges
- Do not point multiple servers at the same server key
- Only enable automatic local blocking if you intentionally want firewall changes

## Why Fail2Ban should not ban Security Knight

Security Knight does not attack your server.

It does **not**:

- brute-force SSH
- request your login pages
- probe Nginx routes to test the site

It only:

- reads existing logs from disk
- sends outbound reports to the manager
- polls for protection updates

Because of that, your local Fail2Ban setup should not classify the agent as a malicious bot.

## Uninstall the agent

If you discontinue Security Knight, remove the agent from your server:

```bash
sudo systemctl stop security-knight-agent
sudo systemctl disable security-knight-agent
sudo rm /etc/systemd/system/security-knight-agent.service
sudo systemctl daemon-reload
sudo rm -rf /opt/security-knight
sudo userdel -r security-knight
```

If you installed to a different repo path or service name, replace `/opt/security-knight` and
`security-knight-agent` accordingly.
