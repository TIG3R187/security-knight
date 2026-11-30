export function validateManagerUrl(value) {
  const url = new URL(value);
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.search || url.hash || url.pathname !== "/") { throw new Error("MANAGER_URL must be an HTTP(S) origin"); }
  if (url.protocol !== "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) { throw new Error("Remote managers require HTTPS"); }
  return url.origin;
}
export async function managerRequest(config, route, body) {
  const response = await (config.request || fetch)(`${validateManagerUrl(config.managerUrl)}${route}`, {
    method: body ? "POST" : "GET", redirect: "error", signal: AbortSignal.timeout(10000),
    headers: { "content-type": "application/json", "x-api-key": config.apiKey, "user-agent": "SecurityKnightAgent/1.0" },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  if (!response.ok) { throw Object.assign(new Error(`Manager rejected request (${response.status})`), { status: response.status }); }
  return response.json();
}
