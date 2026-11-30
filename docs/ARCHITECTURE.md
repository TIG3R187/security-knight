# Architecture and API

The supported application is a self-hosted manager, Linux log agents, and a separate static demo. There are no customer accounts, paid tiers, partner keys, or shared tenant blacklist.

## Manager

Node 24’s built-in SQLite stores server-key hashes, normalized events, grouped incidents, persistent delivery jobs, settings, and an append-only protection change feed. SQLite WAL and immediate write transactions protect event/job persistence. Event IDs are scoped to server identity and deduplicated on retry. The UI receives no stored agent keys or notification secrets.

Ingestion validates the batch before writes, bounds payloads and timestamps, redacts common credential patterns, saves a built-in explanation, and enqueues enrichment/notification work. External APIs run after acceptance. Repeated events in a five-minute clock window share an incident and one notification job. Acknowledge/resolve controls are operator workflow, not host remediation.

Optional Gemini receives only category/source/severity/status. Its failure or timeout falls back to the saved explanation. Redaction is best effort; logs may still contain personal or confidential data, so configure your source logging and retention appropriately.

## Agent

The agent reads supported text logs with `tail`, enqueues parsed reports to local SQLite, and posts batches with a unique key. It sends independent heartbeats every 30 seconds with sensor state and spool depth. Missing/unreadable files are retried. A reconnect replays buffered parsed events with unchanged IDs. It does not implement source-offset catch-up while stopped.

Parsers support Nginx combined/common-like HTTP access lines, Fail2Ban `Ban` lines, conventional text `sshd` auth messages, and allowlisted syslog anomaly patterns. Custom JSON logs, native journald, Windows event logs, and every distro variation are not supported automatically. Test representative fixtures before deployment.

## Access and privacy

The operator key is configured locally and compared using fixed-length digests. Browser sessions use HTTP-only, SameSite=Strict cookies; HTTPS origins add Secure. Sessions are in memory, expire after eight hours, and are lost at restart. State-changing cookie requests must match `MANAGER_BASE_URL`. Header-authenticated local/API clients use `x-manager-admin-key`. This is a single-operator installation, not email/MFA or multi-user role-based authentication.

Agents authenticate through `x-api-key`. They can submit events, report health, and read installation-local protection intelligence. They cannot access operator APIs. Dashboard text uses DOM text nodes, and response headers restrict script execution and framing. Requests and batch sizes are limited. Keep the manager behind HTTPS and trust only the documented proxy hop count.

## API overview

| Route | Access | Purpose |
| --- | --- | --- |
| `GET /healthz` | Public | Process liveness |
| `POST /api/v1/session` | Operator key in JSON `key` | Sign in |
| `DELETE /api/v1/session` | Operator | Sign out |
| `GET /api/v1/overview` | Operator | Summary, filtered incidents, servers, jobs, preferences |
| `POST /api/v1/servers` | Operator | Provision; returns a one-time agent key |
| `PATCH /api/v1/servers/:id` | Operator | Enable or disable |
| `DELETE /api/v1/servers/:id` | Operator | Remove server and its history |
| `POST /api/v1/servers/:id/rotate-key` | Operator | Revoke old key, return new one |
| `PATCH /api/v1/incidents/:id` | Operator | `open`, `acknowledged`, `resolved` |
| `PATCH /api/v1/settings` | Operator | Exact-IP allowlist and muted sources |
| `POST /api/v1/protection` | Operator | Approve/revoke an IP with bounded expiry |
| `POST /api/v1/jobs/retry` | Operator | Retry failed deliveries |
| `POST /api/v1/integrations/:channel/test` | Operator | Explicit real Discord/Telegram test |
| `POST /api/v1/logs` | Agent | `{events:[...]}`; 1–50 normalized reports |
| `POST /api/v1/agent/heartbeat` | Agent | Sensor state, version, queue depth |
| `GET /api/v1/protection/updates?cursor=0&limit=100` | Agent | Monotonic, ordered change feed |
| `GET /api/v1/protection/approved` | Agent | Unexpired, approved snapshot |

Each report needs a stable unique `id` (16–100 URL-safe alphanumeric/underscore/hyphen characters), supported source, `rawLine` of at most 8,000 characters, and an IP unless it is a syslog event. Timestamps must be within 31 days and no more than five minutes in the future. Nginx reports require a 400–599 HTTP status. `202` means durable acceptance, not delivered notification or applied firewall protection.

Protection cursors are increasing database sequence numbers. Consumers read the oldest unseen page first, including revocations. The optional firewall reconciler uses a full approved snapshot so removal/expiry is not lost through a missing incremental page.
