const $ = selector => document.querySelector(selector);
const node = (tag, className = "", text = "") => { const item = document.createElement(tag); item.className = className; item.textContent = text; return item; };
const scenarios = {
  ssh: { title: "Repeated SSH authentication failures", source: "authlog", category: "ssh_failed_password", server: "edge-vps-01", ip: "203.0.113.42", severity: "high", story: "Five failed SSH logins were recorded from the same address. Review the evidence before taking action; this demo never changes a firewall.", evidence: "sshd[1482]: Failed password for invalid user\nfrom 203.0.113.42 port 41822 ssh2", note: "Repeated events are grouped into a single incident. A recommendation is separate from an applied firewall rule." },
  http: { title: "Application returned HTTP 500", source: "nginx", category: "http_error", server: "app-vps-02", ip: "198.51.100.18", severity: "medium", story: "The application returned a server error. Check the upstream service and application logs; a 500 response alone is not evidence of an attacker.", evidence: "198.51.100.18 - - [sample timestamp]\n\"GET /api/health HTTP/1.1\" 500 182", note: "Operational errors stay visible without becoming automatic block recommendations." },
  host: { title: "Host is under memory pressure", source: "syslog", category: "memory_pressure", server: "worker-vps-03", ip: null, severity: "critical", story: "The kernel reported an out-of-memory event. Inspect memory usage and the affected process. This host issue has no IP address to block.", evidence: "kernel: Out of memory: Killed process\n9032 (worker) total-vm:2048000kB", note: "Infrastructure incidents belong in the same timeline, with an explanation suited to the problem." }
};
let incidents = [];
let selected;
let received = 0;
let sequence = 0;
let paused = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let channel = "discord";
const sampleOrder = ["ssh", "http", "host"];

function addScenario(key, announce = true) {
  const sample = scenarios[key];
  received++;
  const existing = incidents.find(item => item.key === key && item.status === "open");
  if (existing) { existing.count++; existing.time = "just now"; selected = existing.id; }
  else { const incident = { ...sample, key, id: `sample-${++sequence}`, count: 1, status: "open", time: "just now" }; incidents.unshift(incident); selected = incident.id; }
  incidents = incidents.slice(0, 12);
  render();
  if (announce) { $("#demo-status").textContent = `${sample.title} added to the sample workspace. No real server or messaging service was contacted.`; }
}
function render() {
  $("#event-count").textContent = String(received).padStart(2, "0");
  $("#open-count").textContent = String(incidents.filter(item => item.status === "open").length).padStart(2, "0");
  $("#incidents").replaceChildren();
  for (const item of incidents.slice(0, 5)) {
    const button = node("button", `incident${item.id === selected ? " selected" : ""}`); button.type = "button";
    button.setAttribute("aria-pressed", String(item.id === selected));
    const top = node("div", "incident-top");
    top.append(node("strong", "", item.title), node("span", `badge ${item.severity}`, item.status === "open" ? item.severity.toUpperCase() : "ACKNOWLEDGED"));
    button.append(top, node("p", "", `${item.server} · ${item.source} · ${item.count} event${item.count === 1 ? "" : "s"}`), node("small", "", "Sample data · just now"));
    button.addEventListener("click", () => { selected = item.id; render(); });
    $("#incidents").append(button);
  }
  const current = incidents.find(item => item.id === selected) || incidents[0];
  if (current) {
    const detail = node("div", "evidence-body");
    detail.append(node("h4", "", current.title), node("p", "", current.story), node("pre", "", current.evidence), node("p", "evidence-note", current.note));
    const acknowledge = node("button", "evidence-action", current.status === "open" ? "Acknowledge incident" : "Acknowledged ✓");
    acknowledge.type = "button"; acknowledge.disabled = current.status !== "open";
    acknowledge.addEventListener("click", () => { current.status = "acknowledged"; render(); $("#demo-status").textContent = "Sample incident acknowledged. Your next event can start a new incident."; });
    detail.append(acknowledge); $("#evidence").replaceChildren(detail);
    renderMessage(current);
  }
}
function renderMessage(event) {
  const preview = $("#message-preview"); preview.classList.toggle("telegram", channel === "telegram");
  preview.setAttribute("aria-labelledby", `${channel}-tab`);
  const header = node("div", "message-header", channel === "discord" ? "# server-alerts · YOUR DISCORD" : "Security Knight · YOUR TELEGRAM");
  const body = node("div", "message-body");
  const avatar = node("img"); avatar.src = "assets/logo.png"; avatar.alt = "";
  const content = node("div", "message-text");
  const title = node("h3", "", "Security Knight"); title.append(node("span", "bot-label", channel === "discord" ? "APP" : "BOT"));
  content.append(title, node("p", "", event.story), node("code", "", `${event.server} / ${event.source}`), node("p", "message-footer", "Illustrative preview · no message sent"));
  body.append(avatar, content); preview.replaceChildren(header, body);
}
const guides = {
  manager: { title: "One clone. Your own watchtower.", description: "Run the manager on your machine or a Linux VPS. Node.js 24.13+ (24 LTS) includes SQLite, so there is no database service to provision.", steps: ["Clone the repository and install the locked dependencies.", "Generate your private configuration. Open .env locally to find MANAGER_ADMIN_KEY.", "Start the manager and open http://localhost:4000. Sign in with that key."], label: "TERMINAL / LINUX, macOS, OR POWERSHELL", code: "git clone https://github.com/TIG3R187/security-knight.git\ncd security-knight\nnpm ci\nnpm run setup\nnpm start", note: "For a remote manager, configure an HTTPS reverse proxy and MANAGER_BASE_URL. The default binds to loopback. Your .env and local data are ignored by Git.", doc: "GETTING_STARTED.md" },
  discord: { title: "A private channel. A simple webhook.", description: "You own the destination. A channel webhook sends alerts without a Discord gateway bot, privileged intents, or a platform account.", steps: ["In your Discord server, create a private alert channel.", "Open Edit Channel → Integrations → Webhooks. Create a webhook and copy its URL.", "Set DISCORD_WEBHOOK_URL in your local .env, restart the manager, then click Test Discord in its Integrations panel."], label: "LOCAL .env / KEEP THIS PRIVATE", code: "DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/ID/TOKEN\n\n# Restart your manager after editing .env\nnpm start", note: "Never paste your webhook into this public demo, a screenshot, a GitHub issue, or your repository. Test delivery from your own private manager.", doc: "DISCORD.md" },
  telegram: { title: "Your bot. Your chat. Your alerts.", description: "Create a Telegram bot with BotFather, start a conversation with it, and let your local manager deliver the signal.", steps: ["Message @BotFather in Telegram and use /newbot. Save the token in local .env as TELEGRAM_BOT_TOKEN.", "Open your new bot and send /start. For a group, add the bot and send a command there.", "Run npm run telegram:chats. Copy the intended numeric chat id into TELEGRAM_CHAT_ID, restart, then click Test Telegram."], label: "LOCAL .env + TERMINAL", code: "TELEGRAM_BOT_TOKEN=123456:YOUR_PRIVATE_BOT_TOKEN\nTELEGRAM_CHAT_ID=YOUR_CHAT_ID\n\n# Discover chats after sending /start\nnpm run telegram:chats", note: "Use a dedicated bot without an existing webhook. Group chat IDs can be negative; preserve the minus sign. The helper reads your token locally and does not print it.", doc: "TELEGRAM.md" },
  agent: { title: "Give your server a pair of eyes.", description: "In your manager’s Servers panel, add a server and save its one-time agent key. Install the agent on the Linux host you want to monitor.", steps: ["Install Node.js 24 LTS on the monitored host. Provision a unique key for each server.", "Download and inspect the installer, then run it with your HTTPS manager origin and server key.", "Check sensor health in the dashboard. To verify the pipeline without triggering a real attack, use npm run test:alert with a provisioned key in local .env."], label: "YOUR LINUX HOST / REPLACE EXAMPLE VALUES", code: "curl -fsSLO https://raw.githubusercontent.com/TIG3R187/security-knight/main/scripts/linux/install-agent.sh\nsudo bash install-agent.sh \\\n  --manager-url https://knight.example.com \\\n  --api-key sk_agent_REPLACE_WITH_YOUR_KEY", note: "The agent runs as a dedicated unprivileged service user. Missing log files show as unavailable. It does not change firewall rules; optional reviewed protection is a separate administrator action.", doc: "INSTALLATION.md" }
};
function setGuide(key) {
  const guide = guides[key]; if (!guide) { return; }
  document.querySelectorAll("[data-guide]").forEach(button => { const active = button.dataset.guide === key; button.setAttribute("aria-selected", String(active)); button.tabIndex = active ? 0 : -1; });
  const container = $("#setup-content"); container.setAttribute("aria-labelledby", `guide-${key}`);
  const steps = node("ol"); guide.steps.forEach(step => steps.append(node("li", "", step)));
  const code = node("div", "code-shell"); const pre = node("pre", "", guide.code); const copy = node("button", "copy", "Copy"); copy.type = "button"; copy.setAttribute("aria-label", "Copy setup example");
  copy.addEventListener("click", async () => { try { await navigator.clipboard.writeText(guide.code); copy.textContent = "Copied ✓"; } catch { copy.textContent = "Select to copy"; const range = document.createRange(); range.selectNodeContents(pre); const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range); } });
  code.append(node("div", "code-label", guide.label), copy, pre);
  const link = node("a", "text-link", "Read the full guide +"); link.href = `https://github.com/TIG3R187/security-knight/blob/main/docs/${guide.doc}`;
  container.replaceChildren(node("h3", "", guide.title), node("p", "", guide.description), steps, code, node("p", "guide-note muted", guide.note), link);
}
document.querySelectorAll("[data-scenario]").forEach(button => button.addEventListener("click", () => addScenario(button.dataset.scenario)));
function updatePause() { $("#pause").textContent = paused ? "Resume feed" : "Pause feed"; $("#pause").setAttribute("aria-pressed", String(paused)); $("#feed-state").textContent = paused ? "SIMULATION PAUSED" : "SIMULATION RUNNING"; }
$("#pause").addEventListener("click", () => { paused = !paused; updatePause(); });
function reset() { incidents = []; received = 0; sequence = 0; sampleOrder.forEach(key => addScenario(key, false)); selected = incidents.at(-1).id; render(); $("#demo-status").textContent = "Sample workspace ready. Try a scenario or select an incident."; }
$("#reset").addEventListener("click", reset);
document.querySelectorAll("[data-channel]").forEach(button => button.addEventListener("click", () => {
  channel = button.dataset.channel;
  document.querySelectorAll("[data-channel]").forEach(tab => { const active = tab === button; tab.setAttribute("aria-selected", String(active)); tab.tabIndex = active ? 0 : -1; });
  render();
}));
document.querySelectorAll("[data-guide]").forEach(button => button.addEventListener("click", () => setGuide(button.dataset.guide)));
document.querySelectorAll('[role="tablist"]').forEach(list => list.addEventListener("keydown", event => {
  const tabs = [...list.querySelectorAll('[role="tab"]')]; let index = tabs.indexOf(document.activeElement);
  if (index < 0) { return; }
  if (["ArrowRight", "ArrowDown"].includes(event.key)) { index = (index + 1) % tabs.length; }
  else if (["ArrowLeft", "ArrowUp"].includes(event.key)) { index = (index + tabs.length - 1) % tabs.length; }
  else if (event.key === "Home") { index = 0; } else if (event.key === "End") { index = tabs.length - 1; } else { return; }
  event.preventDefault(); tabs[index].focus(); tabs[index].click();
}));
reset(); updatePause(); setGuide("manager");
setInterval(() => { if (!paused && !document.hidden) { addScenario(sampleOrder[received % sampleOrder.length], false); } }, 8000);
