# Operations, backups, and upgrades

## Back up and restore

The manager stores data in `DATABASE_PATH` (default `data/security-knight.sqlite`). The agent uses a separate SQLite retry spool. Keep data directories private and on persistent local disk.

```sh
npm run backup
```

This uses SQLite’s backup API, which produces a consistent snapshot even when WAL is enabled. Backups are written under ignored `backups/`. Do not copy just a live `.sqlite` file without accounting for its WAL; use the command or stop the manager cleanly first. Store off-machine backups securely. Back up `.env` separately because it contains your operator and messaging credentials.

Restore by stopping the manager, moving its existing database and `-wal`/`-shm` sidecars aside, placing the backup at `DATABASE_PATH`, checking ownership and permissions, and restarting. Keep the original files until the restore is verified. A backup can include agent key hashes and sensitive incident history; do not upload it to an issue.

For Docker, create a consistent snapshot inside the mounted data volume using a separate container or the SQLite backup API, then copy it out. `npm run backup` on the host does not automatically access the Compose volume.

## Upgrade the open-source release

1. Back up configuration and data.
2. Stop the manager. Pull a reviewed release/commit and run `npm ci --omit=dev --ignore-scripts` (or rebuild the Docker image).
3. Read the changelog. SQLite schema versions are recorded in `migrations`; future incompatible changes need explicit migrations.
4. Restart and verify `/healthz`, operator access, retained incidents, and notification tests.
5. Upgrade agents separately using the installer from the same reviewed ref. Keep the spool directory. Verify each sensor after restart.

## Coming from the old SaaS prototype

This is a deliberate deployment-model change. There is no automatic Supabase importer, account migration, or billing migration. Export and preserve your old data and configuration before switching. Provision new unique server keys and reconfigure your notification destinations. The earlier schema and frontend concepts are retained in `legacy/` for reference only and are not served by the manager.

## Retention and resource limits

- Manager startup and hourly maintenance prune completed-event history and old incidents according to `RETENTION_DAYS` (default 30, 1–365 supported).
- Unfinished/failed delivery jobs and their events are retained for investigation; retry or delete the related server after review. Monitor disk usage.
- The agent spool holds up to 10,000 queued or rejected reports. If full, new reports cannot be buffered and a sensor error is logged. Disk capacity is finite; restore connectivity promptly.
- Reports are read from the live tail. Log lines written while the agent is stopped are not replayed from historical offsets. Source log rotation and distro-specific formats need verification on your host.
- Malformed reports are kept as rejected spool rows and reported in sensor health. Inspect the spool locally before removing rejected rows or replacing the spool; preserve a copy first.
- Notification retries use bounded exponential backoff; after eight failures, **Retry failed deliveries** restarts the attempts. Provider acknowledgement plus a crash before checkpoint can duplicate a message.
- Use one manager process for one SQLite file. This is designed for a small fleet, not a high-volume SIEM.
