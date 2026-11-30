# Contribute to Security Knight

Thanks for taking a watch. Useful contributions include reproducible bug reports, sanitized real log fixtures, clearer setup guides, accessibility improvements, and focused reliability fixes.

Use Node 24 LTS (24.13+), run `npm ci`, then:

```sh
npm run check
npm run lint
npm test
npm run demo:build
```

Preview the public sample experience with `npm run demo`. For manager work, use `npm run setup` and `npm start`; never commit `.env` or runtime data. Tests use temporary/in-memory databases and fake notification transports, so contributors need no paid services.

Keep pull requests focused. Explain the problem and resulting behavior, include relevant checks, and add regression tests for meaningful failures. Preserve monitoring-by-default behavior, bounded resource usage, text-safe rendering, and the strict separation between the public demo and private credentials.

Never include webhook URLs, bot tokens, operator/agent keys, personal log data, or SQLite backups in issues. See [Security](SECURITY.md) for sensitive reports. Contributions are made under the repository’s MIT license. Discuss changes that add services, new runtime dependencies, or breaking deployment requirements before building them.
