const STORAGE_KEY = "security-knight-dashboard-config";
const AUTO_REFRESH_MS = 30000;
const MIN_LOADING_MS = 1200;
const THEATER_VIEWBOX = {
  width: 1000,
  height: 620
};
const THEATER_CORE = {
  x: 544,
  y: 332
};
const THEATER_SECTORS = [
  {
    id: "north-atlantic",
    x: 176,
    y: 166,
    spreadX: 118,
    spreadY: 76,
    controlX: 44,
    controlY: -72
  },
  {
    id: "south-atlantic",
    x: 244,
    y: 434,
    spreadX: 104,
    spreadY: 90,
    controlX: 24,
    controlY: 76
  },
  {
    id: "europe",
    x: 470,
    y: 156,
    spreadX: 92,
    spreadY: 66,
    controlX: -18,
    controlY: -78
  },
  {
    id: "mea",
    x: 566,
    y: 386,
    spreadX: 82,
    spreadY: 80,
    controlX: -42,
    controlY: 42
  },
  {
    id: "apac",
    x: 792,
    y: 212,
    spreadX: 126,
    spreadY: 86,
    controlX: 76,
    controlY: -34
  }
];
const SVG_NS = "http://www.w3.org/2000/svg";

const state = {
  managerUrl: window.location.origin,
  adminKey: "",
  windowHours: 24,
  eventSource: "",
  intervalId: null,
  theme: "system"
};

const elements = {
  form: document.querySelector("#config-form"),
  managerUrl: document.querySelector("#manager-url"),
  adminKey: document.querySelector("#admin-key"),
  windowHours: document.querySelector("#window-hours"),
  eventSource: document.querySelector("#event-source"),
  resetConfig: document.querySelector("#reset-config"),
  statusLine: document.querySelector("#status-line"),
  themeButtons: [...document.querySelectorAll(".theme-btn")],
  loadingScreen: document.querySelector("#loading-screen"),
  metricCards: document.querySelector("#metric-cards"),
  planCards: document.querySelector("#plan-cards"),
  sourceBars: document.querySelector("#source-bars"),
  severityBars: document.querySelector("#severity-bars"),
  clientsBody: document.querySelector("#clients-body"),
  eventsFeed: document.querySelector("#events-feed"),
  blacklistBody: document.querySelector("#blacklist-body"),
  feedbackBody: document.querySelector("#feedback-body"),
  demoForm: document.querySelector("#demo-form"),
  demoCompany: document.querySelector("#demo-company"),
  demoEmail: document.querySelector("#demo-email"),
  demoPlan: document.querySelector("#demo-plan"),
  demoServer: document.querySelector("#demo-server"),
  demoResult: document.querySelector("#demo-result"),
  refreshEvents: document.querySelector("#refresh-events"),
  theaterArcs: document.querySelector("#theater-arcs"),
  theaterPips: document.querySelector("#theater-pips"),
  fleetCount: document.querySelector("#fleet-count"),
  metricCardTemplate: document.querySelector("#metric-card-template"),
  planCardTemplate: document.querySelector("#plan-card-template"),
  eventCardTemplate: document.querySelector("#event-card-template")
};

function loadSavedConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);

    if (!raw) {
      return;
    }

    const saved = JSON.parse(raw);
    state.managerUrl = saved.managerUrl || state.managerUrl;
    state.adminKey = saved.adminKey || "";
    state.windowHours = Number(saved.windowHours || 24);
    state.eventSource = saved.eventSource || "";
    state.theme = saved.theme || "system";
  } catch {
    // ignore malformed local storage
  }
}

function saveConfig() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      managerUrl: state.managerUrl,
      adminKey: state.adminKey,
      windowHours: state.windowHours,
      eventSource: state.eventSource,
      theme: state.theme
    })
  );
}

function getResolvedTheme() {
  if (state.theme === "system") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  return state.theme;
}

function applyTheme() {
  const resolved = getResolvedTheme();
  document.documentElement.dataset.theme = resolved;

  for (const button of elements.themeButtons) {
    const isActive = button.dataset.themeValue === state.theme;
    button.classList.toggle("active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  }
}

function wait(ms) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function hideLoadingScreen() {
  elements.loadingScreen.classList.add("hidden");
  document.body.classList.remove("loading");
}

function withBase(pathname) {
  const base = state.managerUrl.replace(/\/+$/, "");
  return `${base}${pathname}`;
}

function adminHeaders() {
  return {
    "x-manager-admin-key": state.adminKey
  };
}

async function fetchJson(pathname, { headers = {}, auth = false } = {}) {
  const response = await fetch(withBase(pathname), {
    headers: {
      ...(auth ? adminHeaders() : {}),
      ...headers
    }
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(payload.error || `Request failed (${response.status})`);
  }

  return payload;
}

async function postJson(pathname, body, { auth = false } = {}) {
  const response = await fetch(withBase(pathname), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(auth ? adminHeaders() : {})
    },
    body: JSON.stringify(body || {})
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(payload.error || `Request failed (${response.status})`);
  }

  return payload;
}

function setStatus(message, type = "") {
  elements.statusLine.textContent = message;
  elements.statusLine.className = `status-line ${type}`.trim();
}

function clearElement(node) {
  node.innerHTML = "";
}

function renderEmpty(node, message) {
  clearElement(node);
  const element = document.createElement("div");
  element.className = "empty-state";
  element.textContent = message;
  node.append(element);
}

function cloneTemplate(template) {
  return template.content.firstElementChild.cloneNode(true);
}

function formatNumber(value) {
  return new Intl.NumberFormat().format(value || 0);
}

function formatTime(value) {
  if (!value) {
    return "n/a";
  }

  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  }).format(new Date(value));
}

function titleCase(value) {
  return String(value || "")
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function severityClass(value) {
  return ["critical", "high", "medium", "info"].includes(value) ? value : "info";
}

function hashString(value) {
  let hash = 0;

  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }

  return hash;
}

function hashUnit(hash, shift = 0) {
  return ((hash >>> shift) % 1000) / 1000;
}

function buildTag(text, className = "") {
  const tag = document.createElement("span");
  tag.className = `tag ${className}`.trim();
  tag.textContent = text;
  return tag;
}

function renderMetricCards(summary) {
  clearElement(elements.metricCards);

  const cards = [
    ["Threat events", summary.totals.threatEvents, `Last ${summary.windowHours} hours`],
    ["Global threats", summary.totals.globalThreats, "Shared shield candidates"],
    ["Critical alerts", summary.totals.criticalAlerts, "Requires operator review"],
    ["Enabled clients", summary.totals.enabledClients, `${summary.totals.clients} total configured`],
    ["IP events", summary.totals.ipEvents, "Blacklist-producing alerts"],
    ["System alerts", summary.totals.systemAlerts, "Non-IP host anomalies"]
  ];

  for (const [label, value, subtext] of cards) {
    const card = cloneTemplate(elements.metricCardTemplate);
    card.querySelector(".metric-label").textContent = label;
    card.querySelector(".metric-value").textContent = formatNumber(value);
    card.querySelector(".metric-subtext").textContent = subtext;
    elements.metricCards.append(card);
  }
}

function renderPlanCards(plans, clients) {
  clearElement(elements.planCards);
  const counts = clients.reduce((accumulator, client) => {
    accumulator[client.plan] = (accumulator[client.plan] || 0) + 1;
    return accumulator;
  }, {});

  for (const plan of plans) {
    const card = cloneTemplate(elements.planCardTemplate);
    card.querySelector(".plan-name").textContent = plan.name;
    card.querySelector(".plan-price").textContent = `${plan.priceUsdMonthly === 0 ? "$0" : `$${plan.priceUsdMonthly}`}/month`;
    card.querySelector(".plan-count").textContent = `${counts[plan.id] || 0} active`;

    const facts = [
      `Up to ${plan.maxServers} servers`,
      plan.aiStories ? "AI security stories" : "Raw alert mode",
      `Channels: ${Object.entries(plan.channels)
        .filter(([, enabled]) => enabled)
        .map(([channel]) => titleCase(channel))
        .join(", ")}`,
      `Protection: ${plan.sharedBlacklist ? "Shared shield" : plan.localProtection ? "Account-local" : "None"}`,
      `Dashboard: ${titleCase(plan.dashboard)}`,
      `Support: ${titleCase(plan.support)}`
    ];

    const list = card.querySelector(".plan-facts");

    for (const fact of facts) {
      const item = document.createElement("li");
      item.textContent = fact;
      list.append(item);
    }

    elements.planCards.append(card);
  }
}

function renderBars(container, rows, maxValue) {
  clearElement(container);

  if (!rows.length) {
    renderEmpty(container, "No data in the current window.");
    return;
  }

  for (const row of rows) {
    const wrapper = document.createElement("div");
    wrapper.className = "bar-row";
    const label = document.createElement("span");
    label.className = "bar-label";
    label.textContent = titleCase(row.key);
    const track = document.createElement("div");
    track.className = "bar-track";
    const fill = document.createElement("div");
    fill.className = "bar-fill";
    fill.style.width = `${Math.max(12, (row.count / maxValue) * 100)}%`;
    track.append(fill);
    const count = document.createElement("span");
    count.textContent = formatNumber(row.count);
    wrapper.append(label, track, count);
    container.append(wrapper);
  }
}

function renderClients(clients) {
  clearElement(elements.clientsBody);
  elements.fleetCount.textContent = `${clients.length} configured clients`;

  if (!clients.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 6;
    cell.textContent = "No client records found.";
    row.append(cell);
    elements.clientsBody.append(row);
    return;
  }

  for (const client of clients) {
    const row = document.createElement("tr");
    const channels = [];

    if (client.discordChannelId) {
      channels.push("Discord");
    }

    if (client.telegramChatId) {
      channels.push("Telegram");
    }

    row.innerHTML = `
      <td>${client.name}</td>
      <td>${titleCase(client.plan)}</td>
      <td>${client.accountCode || "single-server"}</td>
      <td>${channels.join(", ") || "None"}</td>
      <td>${client.enabled ? "Enabled" : "Disabled"}</td>
      <td>${client.activeServerCount}/${client.features.maxServers}</td>
    `;
    elements.clientsBody.append(row);
  }
}

function renderBlacklist(entries) {
  clearElement(elements.blacklistBody);

  if (!entries.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 6;
    cell.textContent = "No blacklist entries found.";
    row.append(cell);
    elements.blacklistBody.append(row);
    return;
  }

  for (const entry of entries) {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${entry.ip}</td>
      <td>${titleCase(entry.status)}</td>
      <td>${formatNumber(entry.distinctClientCount)}</td>
      <td>${formatNumber(entry.occurrenceCount)}</td>
      <td>${entry.lastReason || "n/a"}</td>
      <td>${formatTime(entry.updatedAt)}</td>
    `;
    elements.blacklistBody.append(row);
  }
}

function renderFeedback(entries) {
  clearElement(elements.feedbackBody);

  if (!entries.length) {
    renderEmpty(elements.feedbackBody, "No cancellation feedback yet.");
    return;
  }

  for (const entry of entries) {
    const row = document.createElement("tr");
    const reducedNoise =
      entry.reducedNoise === null || entry.reducedNoise === undefined
        ? "n/a"
        : entry.reducedNoise
          ? "Yes"
          : "No";
    const recommend =
      entry.recommend === null || entry.recommend === undefined
        ? "n/a"
        : entry.recommend
          ? "Yes"
          : "No";

    row.innerHTML = `
      <td>${entry.accountCode || "Unknown"}</td>
      <td>${titleCase(entry.plan || "n/a")}</td>
      <td>${reducedNoise}</td>
      <td>${recommend}</td>
      <td>${formatTime(entry.createdAt)}</td>
    `;
    elements.feedbackBody.append(row);
  }
}

function renderDemoResult(payload) {
  if (!payload?.account) {
    elements.demoResult.innerHTML = '<p class="small-copy">Submit to generate a workspace access key and server install key.</p>';
    return;
  }

  const serverKey = payload.server?.apiKey || payload.server?.api_key || "n/a";
  elements.demoResult.innerHTML = `
    <div class="summary-row">
      <strong>Workspace Access Key</strong>
      <span class="summary-value">${payload.account.portalAccessToken}</span>
    </div>
    <div class="summary-row">
      <strong>Server Install Key</strong>
      <span class="summary-value">${serverKey}</span>
    </div>
    <p class="small-copy">Open the customer app and sign in with the email + access key above.</p>
  `;
}

async function manuallyBlockGlobal(ip) {
  const confirmed = window.confirm(`Promote ${ip} to the shared global blacklist?`);

  if (!confirmed) {
    return;
  }

  await fetch(withBase("/api/v1/global-blacklist/manual-block"), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...adminHeaders()
    },
    body: JSON.stringify({
      ip,
      actor: "dashboard",
      reason: "manual_dashboard_button"
    })
  }).then(async (response) => {
    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(payload.error || `Manual block failed (${response.status})`);
    }
  });
}

function renderEvents(events) {
  clearElement(elements.eventsFeed);

  if (!events.length) {
    renderEmpty(elements.eventsFeed, "No threat events found for the current filter.");
    return;
  }

  for (const event of events) {
    const card = cloneTemplate(elements.eventCardTemplate);
    card.querySelector(".event-title").textContent = `${event.clientName} · ${titleCase(event.source)}`;
    card.querySelector(".event-meta").textContent = `${formatTime(event.matchedAt)}${event.ip ? ` · ${event.ip}` : ""}`;
    const severity = card.querySelector(".event-severity");
    severity.textContent = titleCase(event.metadata?.severity || "info");
    severity.classList.add(severityClass(event.metadata?.severity || "info"));
    card.querySelector(".event-story").textContent = event.story;

    const tags = card.querySelector(".event-tags");
    tags.append(
      buildTag(titleCase(event.metadata?.eventCategory || event.source)),
      buildTag(titleCase(event.metadata?.plan || "unknown plan"), "plan")
    );

    if (event.statusCode) {
      tags.append(buildTag(`HTTP ${event.statusCode}`));
    }

    if (event.isGlobalThreat) {
      tags.append(buildTag("Global threat", "plan"));
    }

    const actions = card.querySelector(".event-actions");

    if (event.ip) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn btn-danger";
      button.textContent = "Block Globally";
      button.addEventListener("click", async () => {
        try {
          setStatus(`Promoting ${event.ip} to the shared blacklist...`);
          await manuallyBlockGlobal(event.ip);
          setStatus(`${event.ip} promoted to the shared blacklist.`, "success");
          await refreshDashboard();
        } catch (error) {
          setStatus(error.message, "error");
        }
      });
      actions.append(button);
    }

    elements.eventsFeed.append(card);
  }
}

function renderThreatTheater(events) {
  clearElement(elements.theaterArcs);
  clearElement(elements.theaterPips);

  if (!events.length) {
    return;
  }

  const recent = events.slice(0, 14);

  for (const [index, event] of recent.entries()) {
    const key = `${event.ip || event.clientName}-${event.source}-${event.matchedAt}`;
    const hash = hashString(key);
    const sector = THEATER_SECTORS[hash % THEATER_SECTORS.length];
    const sourceX = sector.x + (hashUnit(hash, 4) - 0.5) * sector.spreadX;
    const sourceY = sector.y + (hashUnit(hash, 11) - 0.5) * sector.spreadY;
    const targetX = THEATER_CORE.x + (hashUnit(hash, 18) - 0.5) * 56;
    const targetY = THEATER_CORE.y + (hashUnit(hash, 24) - 0.5) * 34;
    const controlX = (sourceX + targetX) / 2 + sector.controlX + (hashUnit(hash, 8) - 0.5) * 30;
    const controlY = (sourceY + targetY) / 2 + sector.controlY + (hashUnit(hash, 14) - 0.5) * 24;
    const path = document.createElementNS(SVG_NS, "path");
    const severity = severityClass(event.metadata?.severity || "info");
    const pathData = `M ${sourceX.toFixed(1)} ${sourceY.toFixed(1)} Q ${controlX.toFixed(1)} ${controlY.toFixed(1)} ${targetX.toFixed(1)} ${targetY.toFixed(1)}`;
    path.setAttribute("d", pathData);
    path.setAttribute("class", `vector-path ${severity}`);
    path.style.animationDelay = `${(index % 6) * 0.22}s`;
    elements.theaterArcs.append(path);

    const x = (sourceX / THEATER_VIEWBOX.width) * 100;
    const y = (sourceY / THEATER_VIEWBOX.height) * 100;
    const pip = document.createElement("div");
    pip.className = `pip ${severity}`;
    pip.style.left = `${x}%`;
    pip.style.top = `${y}%`;
    pip.title = `${event.clientName} · ${event.ip || titleCase(event.metadata?.eventCategory || event.source)}`;

    const label = document.createElement("span");
    label.className = "pip-label";
    label.textContent = event.ip || titleCase(event.metadata?.eventCategory || event.source);
    pip.append(label);
    elements.theaterPips.append(pip);
  }
}

function applyConfigToForm() {
  elements.managerUrl.value = state.managerUrl;
  elements.adminKey.value = state.adminKey;
  elements.windowHours.value = String(state.windowHours);
  elements.eventSource.value = state.eventSource;
}

async function refreshDashboard() {
  if (!state.managerUrl || !state.adminKey) {
    setStatus("Enter the manager URL and admin key to load the dashboard.", "error");
    return;
  }

  setStatus("Syncing dashboard...");

  try {
    const since = new Date(Date.now() - state.windowHours * 60 * 60 * 1000).toISOString();
    const [
      health,
      plans,
      summaryPayload,
      clientsPayload,
      eventsPayload,
      blacklistPayload,
      feedbackPayload
    ] =
      await Promise.all([
        fetchJson("/healthz"),
        fetchJson("/api/v1/plans"),
        fetchJson(`/api/v1/dashboard/summary?windowHours=${state.windowHours}`, { auth: true }),
        fetchJson("/api/v1/clients?limit=200", { auth: true }),
        fetchJson(
          `/api/v1/threat-events?limit=24&since=${encodeURIComponent(since)}${
            state.eventSource ? `&source=${encodeURIComponent(state.eventSource)}` : ""
          }`,
          { auth: true }
        ),
        fetchJson(`/api/v1/global-blacklist?limit=100&since=${encodeURIComponent(since)}`, {
          auth: true
        }),
        fetchJson("/api/v1/cancellation-feedback?limit=50", { auth: true })
      ]);

    renderMetricCards(summaryPayload.summary);
    renderPlanCards(plans.plans, clientsPayload.clients);
    renderBars(
      elements.sourceBars,
      summaryPayload.summary.sourceDistribution,
      Math.max(1, ...summaryPayload.summary.sourceDistribution.map((row) => row.count))
    );
    renderBars(
      elements.severityBars,
      summaryPayload.summary.severityDistribution,
      Math.max(1, ...summaryPayload.summary.severityDistribution.map((row) => row.count))
    );
    renderClients(clientsPayload.clients);
    renderEvents(eventsPayload.events);
    renderBlacklist(blacklistPayload.entries);
    renderFeedback(feedbackPayload.entries);
    renderThreatTheater(eventsPayload.events);

    const statusBits = [
      `Storage: ${health.storage}`,
      `Discord: ${health.discord ? "ready" : "disabled"}`,
      `Telegram: ${health.telegram ? "ready" : "optional/off"}`,
      `Gemini: ${health.gemini ? "ready" : "fallback mode"}`,
      `Partner export: ${health.partnerApi ? "ready" : "optional/off"}`,
      `Updated ${formatTime(summaryPayload.summary.generatedAt)}`
    ];
    setStatus(statusBits.join(" · "), "success");
  } catch (error) {
    setStatus(error.message, "error");
  }
}

function startAutoRefresh() {
  if (state.intervalId) {
    window.clearInterval(state.intervalId);
  }

  state.intervalId = window.setInterval(() => {
    refreshDashboard().catch((error) => {
      setStatus(error.message, "error");
    });
  }, AUTO_REFRESH_MS);
}

function resetConfig() {
  localStorage.removeItem(STORAGE_KEY);
  state.managerUrl = window.location.origin;
  state.adminKey = "";
  state.windowHours = 24;
  state.eventSource = "";
  state.theme = "system";
  applyConfigToForm();
  applyTheme();
  renderEmpty(elements.metricCards, "Dashboard reset. Enter the manager configuration again.");
  clearElement(elements.planCards);
  clearElement(elements.sourceBars);
  clearElement(elements.severityBars);
  clearElement(elements.clientsBody);
  clearElement(elements.eventsFeed);
  clearElement(elements.blacklistBody);
  clearElement(elements.feedbackBody);
  if (elements.demoResult) {
    renderDemoResult(null);
  }
  clearElement(elements.theaterArcs);
  clearElement(elements.theaterPips);
  setStatus("Configuration cleared.");
}

async function handleDemoCreate(event) {
  event.preventDefault();

  if (!state.adminKey) {
    setStatus("Enter the manager admin key first.", "error");
    return;
  }

  setStatus("Creating demo workspace...");

  try {
    const payload = await postJson(
      "/api/v1/admin/demo-customer",
      {
        companyName: elements.demoCompany.value.trim(),
        contactEmail: elements.demoEmail.value.trim(),
        plan: elements.demoPlan.value,
        firstServerName: elements.demoServer.value.trim()
      },
      { auth: true }
    );

    renderDemoResult(payload);
    await refreshDashboard();
    setStatus("Demo workspace created.", "success");
  } catch (error) {
    setStatus(error.message, "error");
  }
}

function bindEvents() {
  elements.form.addEventListener("submit", async (event) => {
    event.preventDefault();
    state.managerUrl = elements.managerUrl.value.trim() || window.location.origin;
    state.adminKey = elements.adminKey.value.trim();
    state.windowHours = Number(elements.windowHours.value || 24);
    state.eventSource = elements.eventSource.value;
    saveConfig();
    await refreshDashboard();
  });

  elements.resetConfig.addEventListener("click", resetConfig);
  elements.refreshEvents.addEventListener("click", async () => {
    await refreshDashboard();
  });

  elements.demoForm?.addEventListener("submit", handleDemoCreate);

  for (const button of elements.themeButtons) {
    button.addEventListener("click", () => {
      state.theme = button.dataset.themeValue;
      applyTheme();
      saveConfig();
    });
  }

  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (state.theme === "system") {
      applyTheme();
    }
  });
}

function init() {
  document.body.classList.add("loading");
  loadSavedConfig();
  applyConfigToForm();
  applyTheme();
  bindEvents();
  startAutoRefresh();

  const bootTasks = [];

  if (state.adminKey) {
    bootTasks.push(
      refreshDashboard().catch((error) => {
        setStatus(error.message, "error");
      })
    );
  } else {
    setStatus("Paste your manager admin key to unlock the operator view.");
    renderEmpty(elements.metricCards, "No data loaded yet.");
    renderEmpty(elements.planCards, "Plans load after the manager is configured.");
  }

  Promise.all([wait(MIN_LOADING_MS), ...bootTasks]).finally(() => {
    hideLoadingScreen();
  });
}

init();
