# Blacklist and Data Visibility

There are three places operators can inspect Security Knight data.

## 1. Supabase

### `public.global_blacklist`

This is the shared IP intelligence table.

Useful columns:

- `ip`
- `status`
- `occurrence_count`
- `distinct_client_count`
- `global_threat`
- `last_reason`
- `updated_at`

### `public.threat_events`

This is the complete accepted event history, including non-IP system alerts.

Useful columns:

- `client_name`
- `source`
- `ip`
- `story`
- `metadata`
- `matched_at`
- `created_at`

## 2. Manager Admin API

### List current blacklist entries

```bash
curl \
  -H "x-manager-admin-key: YOUR_MANAGER_ADMIN_KEY" \
  "https://manager.example.com/api/v1/global-blacklist?limit=100"
```

### List only global/shared entries

```bash
curl \
  -H "x-manager-admin-key: YOUR_MANAGER_ADMIN_KEY" \
  "https://manager.example.com/api/v1/global-blacklist?limit=100&globalOnly=true"
```

### Filter by recent activity or reputation

```bash
curl \
  -H "x-manager-admin-key: YOUR_MANAGER_ADMIN_KEY" \
  "https://manager.example.com/api/v1/global-blacklist?limit=100&since=2026-03-29T00:00:00.000Z&minDistinctClients=5"
```

## 3. Partner API

If `PARTNER_API_KEYS` is configured, partners can consume the shared blacklist through:

```bash
curl \
  -H "x-partner-api-key: YOUR_PARTNER_API_KEY" \
  "https://manager.example.com/api/v1/partner/global-blacklist?limit=100"
```

## Agent Protection Feed

This is the route the agents call:

```bash
curl \
  -H "x-api-key: YOUR_AGENT_API_KEY" \
  "https://manager.example.com/api/v1/global-blacklist/updates?limit=100"
```

Feed behavior by plan:

- `squire`: empty feed
- `knight`: account-local IP feed
- `guardian`: account-local feed plus shared global blacklist entries
