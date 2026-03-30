function withTrailingSlash(url) {
  return url.endsWith("/") ? url.slice(0, -1) : url;
}

function buildHeaders(apiKey, userAgent) {
  return {
    "content-type": "application/json",
    "x-api-key": apiKey,
    "user-agent": userAgent || "SecurityKnightAgent/0.1"
  };
}

export async function sendThreatReport({ managerUrl, apiKey, report, userAgent }) {
  const response = await fetch(`${withTrailingSlash(managerUrl)}/api/v1/logs`, {
    method: "POST",
    headers: buildHeaders(apiKey, userAgent),
    body: JSON.stringify(report)
  });

  if (!response.ok) {
    const details = await response.text();
    throw new Error(`Threat report failed (${response.status}): ${details}`);
  }

  return response.json();
}

export async function fetchGlobalBlacklistUpdates({
  managerUrl,
  apiKey,
  since,
  limit = 100,
  userAgent
}) {
  const params = new URLSearchParams();

  if (since) {
    params.set("since", since);
  }

  params.set("limit", String(limit));

  const response = await fetch(
    `${withTrailingSlash(managerUrl)}/api/v1/global-blacklist/updates?${params.toString()}`,
    {
      headers: buildHeaders(apiKey, userAgent)
    }
  );

  if (!response.ok) {
    const details = await response.text();
    throw new Error(`Global blacklist sync failed (${response.status}): ${details}`);
  }

  return response.json();
}
