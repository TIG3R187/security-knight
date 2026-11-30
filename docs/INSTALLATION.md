# Install the Linux agent

The manager can run on several platforms. This installer targets Linux with systemd, Node.js 24 LTS (24.13+), npm, curl, tar, and common user-management commands. Install Node system-wide so the service user can execute it; a Node binary under a private home directory will conflict with service hardening.

## Provision privately

In your manager’s **Servers** panel, add a server. The key is shown once. Each host gets a unique key; only its SHA-256 hash is stored by the manager.

On the monitored host, save the key on a single line in a root-owned file, for example `/root/knight-agent.key`, with mode `0600`. Use a private editor; avoid putting the key in shell history.

Download and inspect the installer before executing it:

```sh
curl -fsSLO https://raw.githubusercontent.com/TIG3R187/security-knight/main/scripts/linux/install-agent.sh
less install-agent.sh
sudo bash install-agent.sh \
  --manager-url https://knight.example.com \
  --key-file /root/knight-agent.key
```

When run outside a checkout, the installer downloads the source archive from this repository and extracts only the agent package. For a repeatable production install, use a reviewed commit with `--ref COMMIT_SHA`, and download the installer from that same ref. Inside a checkout it uses that checkout’s agent. It never copies the manager’s `.env` or dependencies.

The installer creates:

| Path | Purpose |
| --- | --- |
| `/opt/security-knight-agent` | Root-owned agent code and locked production dependencies |
| `/etc/security-knight-agent.env` | Root-readable credentials and log paths |
| `/var/lib/security-knight` | Service-user-owned persistent retry spool |
| `/etc/systemd/system/security-knight-agent.service` | Dedicated, unprivileged service |

The service joins common log-reading groups (`adm`, `systemd-journal`) where available. It has no firewall capability. Missing files appear as unavailable and are checked again every 30 seconds.

## Configure sensors and verify

Default paths are Nginx `/var/log/nginx/access.log`, Fail2Ban `/var/log/fail2ban.log`, SSH `/var/log/auth.log`, and `/var/log/syslog`. Edit `/etc/security-knight-agent.env` to match your host. For example, some distributions use `/var/log/secure` or `/var/log/messages`. Journald-only systems need supported text log exports; native journal streaming is not implemented.

```sh
sudo systemctl restart security-knight-agent
sudo systemctl status security-knight-agent --no-pager
sudo journalctl -u security-knight-agent -n 50 --no-pager
```

Check dashboard connectivity and each sensor. In a checkout, `npm run test:alert` submits a labelled test event using `AGENT_API_KEY` and `MANAGER_URL` from that checkout’s `.env`. It does not require a real attack. Failed delivery remains in the local spool; the manager must be reachable over HTTPS for remote agents.

## Updates and key rotation

Re-run the reviewed installer to update code. It preserves the spool and saves the previous environment file as `/etc/security-knight-agent.env.previous`; protect or remove that previous secret file once verified. In the dashboard, **Rotate key** revokes the old key immediately. Update `AGENT_API_KEY` in the host’s environment file and restart the agent. Disable/re-enable a host without deleting its history using the dashboard.

## Uninstall

```sh
sudo systemctl disable --now security-knight-agent
sudo rm /etc/systemd/system/security-knight-agent.service
sudo systemctl daemon-reload
```

Inspect and remove `/opt/security-knight-agent`, `/etc/security-knight-agent.env` and its `.previous` copy when no longer needed. Keep or remove `/var/lib/security-knight` deliberately: it contains the spool and rejected reports. Delete the server in the manager separately to remove its retained incidents. If you opted into firewall reconciliation, remove that dedicated table using the [protection guide](PROTECTION.md).
