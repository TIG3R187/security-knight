# Partner Blacklist API

Security Knight can expose the shared blacklist as a read-only export API.

## Authentication

Set one or more comma-separated keys in the manager env:

```env
PARTNER_API_KEYS=partner-key-1,partner-key-2
```

Use the key in the request header:

```bash
curl \
  -H "x-partner-api-key: partner-key-1" \
  "https://manager.example.com/api/v1/partner/global-blacklist?limit=100"
```

## Endpoint

`GET /api/v1/partner/global-blacklist`

Supported query params:

- `limit`
- `since`
- `minDistinctClients`

The partner endpoint always returns `globalOnly=true` entries.

## Response Shape

Each entry includes:

- `ip`
- `status`
- `occurrenceCount`
- `distinctClientCount`
- `firstSeenAt`
- `lastSeenAt`
- `lastReason`
- `globalThreat`
- `updatedAt`
