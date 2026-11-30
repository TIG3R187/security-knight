# Open-source revival milestones

The earlier SaaS milestones were adapted to a self-hosted, single-operator project. Billing, email signup, paid entitlements, partner exports, and Supabase are removed from the supported runtime. Earlier designs and schema remain in `legacy/` as reference.

| Milestone | Implemented result | Verification |
| --- | --- | --- |
| Secure foundation | Fail-closed operator configuration, HTTP-only sessions, origin checks, key hashing/rotation/revocation, safe DOM rendering, request limits; no checkout/account-merge flow | Automated API and security regression tests |
| Dependable monitoring | Local SQLite, accepted-event deduplication, persistent worker jobs, per-channel checkpoints, agent retry spool, independent sensor health, ordered protection feed | Persistence/restart, offline/recovery, grouping, delivery retry, and pagination tests |
| Usable customer journey | Private operator dashboard with incident controls, source/status/search, one-time provisioning, integration tests, preferences, installer and setup helpers; separate interactive Pages demo | API tests and local browser checks; real service setup depends on the operator’s credentials |
| Release preparation | MIT license, contribution/security guides, pinned dependencies and lockfiles, CI, Pages workflow, backup command, Docker example, upgrade/uninstall documentation | Syntax/lint/tests/static build; GitHub Actions executes after push |

## Checks that need the target environment

Automated/local checks do not establish live Discord or Telegram delivery without your own configured destination. Use the dashboard test buttons. Windows development does not prove Linux systemd, log permissions, rotation behavior, nftables enforcement, or Docker deployment; verify those on a disposable Linux host before production. The optional firewall helper is deliberately never enabled by setup.

GitHub Pages is published only after source reaches GitHub and the Pages workflow succeeds. The repository includes the complete static artifact workflow; see [Deployment](DEPLOYMENT.md).

## Useful follow-on work

Native journald support, additional real log fixtures, source-offset replay across downtime, longer-term aggregated analytics, and host-specific packaging remain extensions. The initial release intentionally targets a small single-manager fleet.
