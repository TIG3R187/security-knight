# Monitoring and optional reviewed protection

Monitoring is the default. The agent never executes firewall scripts, runs as an unprivileged account, and cannot apply network rules.

HTTP 4xx/5xx events are incidents, not automatic block recommendations. A supported Fail2Ban ban or at least five grouped SSH failures can recommend reviewing a public IP. Private/loopback addresses and operator-allowlisted IPs are excluded. An agent’s logs are observations, not independent proof of an attacker.

In **Settings & protection**:

- **Recommend** means an observation needs review.
- **Approve** authorizes an IP for a bounded period (60 minutes in the dashboard; API supports 1–1440 minutes).
- **Revoke** withdraws approval. Adding an address to the allowlist also withdraws approval.
- **Expired** entries are not returned by the approved snapshot endpoint.

Approved does not mean applied. There is no claimed central acknowledgement of kernel enforcement. Each self-hosted installation owns its own intelligence; there is no cross-customer global network or exported tenant data.

## Optional Linux nftables reconciler

This is a separate administrator action. Keep out-of-band host access and review management addresses before enabling any firewall change. Do not run it merely to try the demo.

Requirements: Linux, root, `nft`, Node 24, a repository checkout with dependencies installed, a working agent key, and exact trusted SSH/management and manager IPs. Put configuration in a root-readable environment file or the root-owned `.env` of a dedicated checkout; never make bot/manager credentials readable by the monitoring service user.

```dotenv
MANAGER_URL=https://knight.example.com
AGENT_API_KEY=sk_agent_YOUR_HOST_KEY
TRUSTED_IPS=YOUR_SSH_SOURCE_IP,YOUR_MANAGER_IP
```

From that checkout, invoke explicitly:

```sh
sudo node scripts/linux/reconcile-firewall.mjs --enable
```

The helper fetches the currently approved, unexpired snapshot, excludes trusted addresses, and atomically reconciles **only** the `inet security_knight` nftables table. It never flushes the host’s entire ruleset. It supports IPv4 and IPv6 sets with kernel timeouts. It filters incoming traffic to the host, not forwarded container traffic.

Re-run it after a revocation, or schedule the command with your own root-owned systemd timer after reviewing it on your host. A revoke in the manager takes effect at the next reconciliation; kernel timeouts still expire rules if the manager becomes unavailable. Network failure aborts before changing rules. Reboot removes this transient table unless your own firewall tooling persists it.

To remove only the owned table:

```sh
sudo node scripts/linux/reconcile-firewall.mjs --remove
```

The helper is not installed or enabled automatically. Real nftables behavior must be verified on your Linux/firewall configuration before use.
