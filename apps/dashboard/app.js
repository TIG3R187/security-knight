const $ = selector => document.querySelector(selector);
const node = (tag, className = "", text = "") => { const element = document.createElement(tag); element.className = className; element.textContent = text; return element; };
let signedIn = false;
let latest;
let loading = false;
let editingSettings = false;
let searchTimer;
function status(message, error = false) { $("#status").textContent = message; $("#status").classList.toggle("error", error); }
function authenticate(value) { signedIn = value; $("#login").hidden = value; $("#workspace").hidden = !value; $("#logout").hidden = !value; }
async function api(route, method = "GET", body) {
  const response = await fetch(`/api/v1${route}`, { method, headers: body ? { "Content-Type": "application/json" } : {}, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(15000) });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) { if (response.status === 401) { authenticate(false); } throw new Error(payload.error || "Request failed"); }
  return payload;
}
function action(text, handler) {
  const button = node("button", "", text); button.type = "button";
  button.addEventListener("click", async () => { button.disabled = true; try { await handler(); } catch (error) { status(error.message, true); } finally { button.disabled = false; } }); return button;
}
function time(value) { return value ? new Date(value).toLocaleString() : "Not seen yet"; }
function render(overview) {
  latest = overview;
  $("#metrics").replaceChildren();
  for (const [label, value] of [["Events retained", overview.summary.events], ["Grouped incidents", overview.summary.incidents], ["Open incidents", overview.summary.open], ["Servers online", overview.servers.filter(server => server.status === "online").length]]) {
    const card = node("div", "metric"); card.append(node("span", "", label), node("strong", "", String(value))); $("#metrics").append(card);
  }
  $("#updated").textContent = `Updated ${new Date().toLocaleTimeString()}`;
  $("#matching").textContent = `Showing ${overview.incidents.length} of ${overview.matching} matching incidents. Repeated signals are grouped into five-minute windows.`;
  $("#incidents").replaceChildren();
  if (!overview.incidents.length) { $("#incidents").append(node("p", "hint", "No matching incidents. Add a server, check its sensors, then run npm run test:alert with that server’s key in your local .env.")); }
  for (const incident of overview.incidents) {
    const card = node("article", "incident"); const head = node("div", "row-head");
    head.append(node("h3", "", `${incident.serverName} · ${incident.category.replaceAll("_", " ")}`), node("span", `badge ${incident.severity}`, incident.severity));
    card.append(head, node("div", "meta", `${incident.source} · ${incident.ip || "Host event"} · ${incident.count} events · ${incident.status} · ${time(incident.receivedAt)}`), node("p", "", incident.story));
    const buttons = node("div", "row-actions");
    for (const target of ["acknowledged", "resolved", "open"]) {
      if (target !== incident.status) { buttons.append(action(target === "open" ? "Reopen" : target === "resolved" ? "Resolve" : "Acknowledge", async () => { await api(`/incidents/${incident.id}`, "PATCH", { status: target }); await refresh(); })); }
    }
    const evidence = node("details"); evidence.append(node("summary", "", "Inspect latest evidence"), node("pre", "", incident.rawLog));
    card.append(buttons, evidence); $("#incidents").append(card);
  }
  $("#servers").replaceChildren();
  if (!overview.servers.length) { $("#servers").append(node("p", "hint", "No servers yet. Add your first host above; its agent key will be shown once.")); }
  for (const server of overview.servers) {
    const row = node("article", "server-row"); const head = node("div", "row-head");
    head.append(node("h3", "", server.name), node("span", `badge ${server.status}`, server.status));
    row.append(head, node("p", "meta", `Last heartbeat: ${time(server.lastSeenAt)} · Pending reports: ${server.queueDepth} · Agent: ${server.agentVersion || "waiting"}`));
    const sensors = node("div", "sensor-list");
    for (const sensor of server.sensors) { const chip = node("span", `sensor ${["watching", "ready"].includes(sensor.status) ? "" : "error"}`, `${sensor.id}: ${sensor.status}`); chip.title = sensor.error || ""; sensors.append(chip); }
    if (!server.sensors.length) { sensors.append(node("span", "hint", "Waiting for sensor health. Provisioning alone does not install an agent.")); }
    row.append(sensors);
    const buttons = node("div", "row-actions");
    buttons.append(action(server.enabled ? "Disable agent" : "Enable agent", async () => { await api(`/servers/${server.id}`, "PATCH", { enabled: !server.enabled }); await refresh(); }),
      action("Rotate key", async () => { if (!window.confirm("Revoke the old agent key now? Update the key on that host before restarting its agent.")) { return; } showKey(await api(`/servers/${server.id}/rotate-key`, "POST")); }),
      action("Delete server", async () => { if (!window.confirm(`Delete ${server.name} and its stored incident history? Stop and uninstall its agent separately.`)) { return; } await api(`/servers/${server.id}`, "DELETE"); await refresh(); }));
    row.append(buttons); $("#servers").append(row);
  }
  for (const channel of ["discord", "telegram"]) { $(`#${channel}-state`).textContent = overview.integrations[channel] ? "Configured. Send a test to verify delivery." : "Not configured yet. Add credentials locally and restart."; }
  $("#jobs").textContent = `Pending: ${overview.jobs.pending || 0} · Completed: ${overview.jobs.done || 0} · Failed: ${overview.jobs.failed || 0}`;
  if (!editingSettings) {
    $("#allowlist").value = overview.settings.allowlist.join("\n");
    document.querySelectorAll('[name="muted"]').forEach(box => { box.checked = overview.settings.mutedSources.includes(box.value); });
  }
  $("#protection").replaceChildren();
  if (!overview.protection.length) { $("#protection").append(node("p", "hint", "No protection recommendations. HTTP errors alone never create recommendations.")); }
  for (const entry of overview.protection) {
    const row = node("div", "protection-row"); row.append(node("h3", "", entry.ip), node("p", "hint", `${entry.expired ? "expired" : entry.action} · ${entry.reason} · Expires: ${time(entry.expiresAt)}`));
    if (!entry.expired && entry.action === "recommend") { row.append(action("Approve for 60 minutes", async () => { if (!window.confirm(`Approve ${entry.ip} for optional firewall enforcement for 60 minutes? Check that it is not a trusted or management address.`)) { return; } await api("/protection", "POST", { ip: entry.ip, action: "approve", durationMinutes: 60 }); await refresh(); })); }
    if (entry.action !== "revoke") { row.append(action("Revoke", async () => { await api("/protection", "POST", { ip: entry.ip, action: "revoke" }); await refresh(); })); }
    $("#protection").append(row);
  }
}
async function refresh() {
  if (loading) { return; } loading = true;
  try {
    const query = new URLSearchParams({ source: $("#source").value, status: $("#incident-status").value, search: $("#search").value });
    render(await api(`/overview?${query}`)); authenticate(true);
  } finally { loading = false; }
}
function showKey(server) {
  $("#new-key").value = server.apiKey;
  $("#install-command").textContent = `# Download and inspect the installer first\ncurl -fsSLO https://raw.githubusercontent.com/TIG3R187/security-knight/main/scripts/linux/install-agent.sh\n# Set AGENT_API_KEY in a private root-owned environment file; see guide\nsudo bash install-agent.sh --manager-url ${latest.managerUrl} --key-file /root/knight-agent.key`;
  $("#key-dialog").showModal();
}
$("#login-form").addEventListener("submit", async event => {
  event.preventDefault(); const key = $("#operator-key").value; $("#operator-key").value = "";
  try { await api("/session", "POST", { key }); await refresh(); status("Signed in. Your monitoring data stays on this manager."); } catch (error) { status(error.message, true); }
});
$("#logout").addEventListener("click", async () => { try { await api("/session", "DELETE"); authenticate(false); $("#new-key").value = ""; status("Signed out."); } catch (error) { status(error.message, true); } });
$("#server-form").addEventListener("submit", async event => { event.preventDefault(); try { const server = await api("/servers", "POST", { name: $("#server-name").value }); $("#server-name").value = ""; await refresh(); showKey(server); } catch (error) { status(error.message, true); } });
$("#copy-key").addEventListener("click", async () => { try { await navigator.clipboard.writeText($("#new-key").value); $("#copy-key").textContent = "Copied"; } catch { $("#new-key").select(); } });
$("#key-dialog").addEventListener("close", () => { $("#new-key").value = ""; $("#copy-key").textContent = "Copy key"; });
$("#settings-form").addEventListener("input", () => { editingSettings = true; });
$("#settings-form").addEventListener("submit", async event => { event.preventDefault(); try { await api("/settings", "PATCH", { allowlist: $("#allowlist").value.split(/[\s,]+/).filter(Boolean), mutedSources: [...document.querySelectorAll('[name="muted"]:checked')].map(box => box.value) }); editingSettings = false; await refresh(); status("Preferences saved."); } catch (error) { status(error.message, true); } });
document.querySelectorAll("[data-test]").forEach(button => button.addEventListener("click", async () => { button.disabled = true; try { await api(`/integrations/${button.dataset.test}/test`, "POST"); status(`Test delivered to ${button.dataset.test}.`); } catch (error) { status(error.message, true); } finally { button.disabled = false; } }));
$("#retry-jobs").addEventListener("click", async () => { try { const result = await api("/jobs/retry", "POST"); status(`${result.retried} failed deliveries requeued.`); await refresh(); } catch (error) { status(error.message, true); } });
document.querySelectorAll("[data-view]").forEach(button => button.addEventListener("click", () => { document.querySelectorAll("[data-view]").forEach(tab => tab.removeAttribute("aria-current")); button.setAttribute("aria-current", "page"); document.querySelectorAll("[data-panel]").forEach(panel => { panel.hidden = panel.dataset.panel !== button.dataset.view; }); }));
for (const id of ["#refresh", "#source", "#incident-status"]) { $(id).addEventListener(id === "#refresh" ? "click" : "change", () => refresh().catch(error => status(error.message, true))); }
$("#search").addEventListener("input", () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => refresh().catch(error => status(error.message, true)), 250); });
setInterval(() => { if (signedIn && !document.hidden && !$("#key-dialog").open) { refresh().catch(error => status(error.message, true)); } }, 15000);
refresh().catch(error => { if (signedIn) { status(error.message, true); } });
