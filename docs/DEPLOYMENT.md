# Deploy your manager and demo

## Private manager

The real manager is an always-on Node.js 24 LTS service with a writable local data directory. It does not run on GitHub Pages. Use one manager process per SQLite file; multi-process delivery workers and multi-node deployments are not supported.

For local use, follow [Getting started](GETTING_STARTED.md). `npm run setup` generates `.env`; startup refuses a missing or short operator key. The default binds `127.0.0.1:4000`.

For a Linux VPS:

1. Use a current patched Node 24 LTS release and `npm ci --omit=dev --ignore-scripts`.
2. Set `MANAGER_BASE_URL=https://knight.example.com`, a unique operator key, and an absolute `DATABASE_PATH` on persistent disk.
3. Run `npm start` with a service manager under a dedicated account that owns only its data directory.
4. Proxy HTTPS traffic to `127.0.0.1:4000`. Preserve the public Host and forwarded protocol. Set `TRUST_PROXY_HOPS=1` only if exactly one trusted reverse proxy is in front of the app; do not expose the upstream directly.
5. Configure Discord/Telegram locally and test. Back up the SQLite file regularly with the [backup command](UPGRADING.md).

Example Caddy configuration:

```caddyfile
knight.example.com {
  reverse_proxy 127.0.0.1:4000
}
```

`MANAGER_BASE_URL` must match the origin opened in your browser: scheme, hostname, and port. Session cookies are secure on HTTPS and state-changing cookie-authenticated requests must have that origin. Administrative API clients can use `x-manager-admin-key` instead. Do not publish the key in a frontend.

### Docker

```sh
npm run setup
docker compose up --build -d
```

Compose publishes loopback port 4000, runs as the image’s non-root Node user, and stores data in the `knight-data` volume. Put your HTTPS proxy on the host and set the public origin accordingly. The agent runs separately on each monitored host. Do not delete the volume during upgrades. A Docker build and a real Linux deployment need verification on your target machine.

## GitHub Pages demo

The public demo is a separate buildless site in `apps/demo/`. It uses illustrative, browser-memory data. It has no manager endpoints, credential collection, external database, or live messaging calls.

```sh
npm run demo        # local preview: http://127.0.0.1:4173
npm run demo:build  # publishes only static files to dist/
```

To publish from your GitHub repository:

1. Push this source and `.github/workflows/pages.yml` to `main`.
2. In **Settings → Pages → Build and deployment → Source**, choose **GitHub Actions**.
3. Run **Actions → GitHub Pages demo → Run workflow**, or push a demo change to `main`.
4. The deploy job reports the actual URL. For the original repository the expected project URL is `https://tig3r187.github.io/security-knight/`. Forks get their own owner/repository URL.

The workflow uploads only `dist/`, built by an allowlisted copy of `apps/demo/` and the public logo. Runtime files and `.env` are not included. Relative assets work under a repository subpath. The Pages workflow needs no bot or database secrets.

Official reference: [GitHub Pages custom workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).
