# Changelog

## 1.0.0 — open-source revival

- Replaced hosted Supabase persistence with local SQLite and removed the commercial account/billing runtime.
- Added private operator sessions, one-time hashed agent keys, rotation/revocation, safe DOM rendering, and request limits.
- Saved incidents before enrichment; added durable delivery retries, per-channel checkpoints, and built-in explanations without an AI key.
- Added durable agent spooling, replay deduplication, batch delivery, independent heartbeats, and sensor health.
- Added grouped incidents, acknowledgement/resolution, filters, muting, trusted-IP preferences, and explicit notification tests.
- Separated recommendations from expiring approvals; moved optional firewall reconciliation to an explicit administrator-run helper.
- Added a standalone interactive GitHub Pages demo and a logo-led README with generated SVG/GIF assets.
- Added pinned lockfiles, CI/Pages workflows, backup tooling, Docker examples, MIT licensing, contributor/security guides, and migration notes.
- Preserved the earlier frontend and commercial material in `legacy/`.
