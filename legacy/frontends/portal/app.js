const ACCESS_TOKEN_KEY = "security-knight-customer-token";
const ACCESS_EMAIL_KEY = "security-knight-customer-email";
const PENDING_BILLING_SESSION_KEY = "security-knight-billing-session";
const THEME_KEY = "security-knight-customer-theme";
const SVG_NS = "http://www.w3.org/2000/svg";
const THEATER_VIEWBOX = {
  width: 1000,
  height: 620
};
const THEATER_CORE = {
  x: 534,
  y: 326
};
const THEATER_SECTORS = [
  { x: 170, y: 166, spreadX: 122, spreadY: 74, controlX: 34, controlY: -62 },
  { x: 234, y: 432, spreadX: 102, spreadY: 92, controlX: 24, controlY: 70 },
  { x: 452, y: 150, spreadX: 88, spreadY: 70, controlX: -20, controlY: -70 },
  { x: 608, y: 394, spreadX: 96, spreadY: 86, controlX: -36, controlY: 42 },
  { x: 808, y: 206, spreadX: 126, spreadY: 82, controlX: 70, controlY: -30 }
];

const state = {
  accessToken: localStorage.getItem(ACCESS_TOKEN_KEY) || "",
  accessEmail: localStorage.getItem(ACCESS_EMAIL_KEY) || "",
  pendingBillingSessionToken: localStorage.getItem(PENDING_BILLING_SESSION_KEY) || "",
  theme: localStorage.getItem(THEME_KEY) || "system",
  plans: [],
  overview: null,
  billing: {
    provider: "manual",
    checkoutEnabled: false,
    partnerApiOptional: true
  },
  links: {
    customerAppUrl: `${window.location.origin}/app/`,
    managerBaseUrl: window.location.origin,
    publicSiteUrl: window.location.origin,
    installScriptUrl: `${window.location.origin}/install-agent.sh`,
    docsBaseUrl: `${window.location.origin}/docs/`
  }
};

const elements = {
  signupForm: document.querySelector("#signup-form"),
  signupCompany: document.querySelector("#signup-company"),
  signupEmail: document.querySelector("#signup-email"),
  signupPlan: document.querySelector("#signup-plan"),
  signupServer: document.querySelector("#signup-server"),
  signupModeCopy: document.querySelector("#signup-mode-copy"),
  signupSubmit: document.querySelector("#signup-submit"),
  accessForm: document.querySelector("#access-form"),
  accessEmail: document.querySelector("#access-email"),
  accessToken: document.querySelector("#access-token"),
  signOut: document.querySelector("#sign-out"),
  statusLine: document.querySelector("#status-line"),
  portalApp: document.querySelector("#portal-app"),
  metricGrid: document.querySelector("#metric-grid"),
  accountSummary: document.querySelector("#account-summary"),
  settingsForm: document.querySelector("#settings-form"),
  settingsCompany: document.querySelector("#settings-company"),
  settingsEmail: document.querySelector("#settings-email"),
  settingsDiscord: document.querySelector("#settings-discord"),
  settingsTelegram: document.querySelector("#settings-telegram"),
  settingsHelper: document.querySelector("#settings-helper"),
  deleteAccount: document.querySelector("#delete-account"),
  cancelService: document.querySelector("#cancel-service"),
  cancelReducedNoise: document.querySelector("#cancel-reduced-noise"),
  cancelRecommend: document.querySelector("#cancel-recommend"),
  serverForm: document.querySelector("#server-form"),
  serverName: document.querySelector("#server-name"),
  serversBody: document.querySelector("#servers-body"),
  eventsFeed: document.querySelector("#events-feed"),
  protectionFeed: document.querySelector("#protection-feed"),
  installCommand: document.querySelector("#install-command"),
  telegramPanel: document.querySelector("#telegram-panel"),
  portalToken: document.querySelector("#portal-token"),
  themeButtons: [...document.querySelectorAll(".theme-btn")],
  metricTemplate: document.querySelector("#metric-template"),
  authShell: document.querySelector(".auth-shell"),
  theaterArcs: document.querySelector("#theater-arcs"),
  theaterPips: document.querySelector("#theater-pips")
};

function setStatus(message, type = "") {
  elements.statusLine.textContent = message;
  elements.statusLine.className = `status-line ${type}`.trim();
}

function saveTheme() {
  localStorage.setItem(THEME_KEY, state.theme);
}

function persistPendingBillingSession() {
  if (state.pendingBillingSessionToken) {
    localStorage.setItem(PENDING_BILLING_SESSION_KEY, state.pendingBillingSessionToken);
  } else {
    localStorage.removeItem(PENDING_BILLING_SESSION_KEY);
  }
}

function persistAccessState() {
  if (state.accessToken) {
    localStorage.setItem(ACCESS_TOKEN_KEY, state.accessToken);
  } else {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
  }

  if (state.accessEmail) {
    localStorage.setItem(ACCESS_EMAIL_KEY, state.accessEmail);
  } else {
    localStorage.removeItem(ACCESS_EMAIL_KEY);
  }
}

function getResolvedTheme() {
  if (state.theme === "system") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  return state.theme;
}

function applyTheme() {
  document.documentElement.dataset.theme = getResolvedTheme();

  for (const button of elements.themeButtons) {
    const active = button.dataset.themeValue === state.theme;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  }
}

function withHeaders(headers = {}) {
  return {
    "content-type": "application/json",
    ...(state.accessToken ? { "x-customer-access-token": state.accessToken } : {}),
    ...headers
  };
}

async function fetchJson(pathname, options = {}) {
  const response = await fetch(pathname, options);
  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(payload.error || `Request failed (${response.status})`);
  }

  return payload;
}

function cloneTemplate(template) {
  return template.content.firstElementChild.cloneNode(true);
}

function titleCase(value) {
  return String(value || "")
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function formatTime(value) {
  if (!value) {
    return "Never";
  }

  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  }).format(new Date(value));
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

function severityClass(value) {
  return ["critical", "high", "medium", "info"].includes(value) ? value : "info";
}

function getPlanById(planId) {
  return state.plans.find((plan) => plan.id === planId) || null;
}

function renderPlans(plans) {
  elements.signupPlan.innerHTML = "";

  for (const plan of plans) {
    const option = document.createElement("option");
    option.value = plan.id;
    option.textContent = `${plan.name} ${plan.priceUsdMonthly === 0 ? "($0)" : `($${plan.priceUsdMonthly}/mo)`}`;
    elements.signupPlan.append(option);
  }
}

function updateSignupMode() {
  const plan = getPlanById(elements.signupPlan.value);
  const isFree = !plan || plan.priceUsdMonthly === 0;

  elements.signupSubmit.textContent = isFree ? "Create Free Workspace" : "Continue To Checkout";
  elements.signupModeCopy.textContent = isFree
    ? "Squire opens the workspace instantly and reveals the access key right away."
    : plan.checkoutEnabled
      ? `${plan.name} continues to hosted checkout first, then returns to this app for onboarding.`
      : `${plan.name} cannot open checkout until billing is configured on the manager.`;
}

function renderMetricCards(overview) {
  elements.metricGrid.innerHTML = "";

  const metrics = [
    ["Plan", titleCase(overview.account.plan), `${overview.account.features.maxServers} server cap`],
    ["Servers", String(overview.account.activeServerCount), "Provisioned under this workspace"],
    ["Incidents", String(overview.summary.incidents), `Last ${overview.summary.windowHours} hours`],
    [
      "Protection Feed",
      overview.account.features.localProtection ? String(overview.summary.protectionEntries) : "Locked",
      overview.account.features.sharedBlacklist ? "Shared shield active" : overview.account.features.localProtection ? "Account-local shield" : "Upgrade to unlock"
    ]
  ];

  for (const [label, value, subtext] of metrics) {
    const card = cloneTemplate(elements.metricTemplate);
    card.querySelector(".metric-label").textContent = label;
    card.querySelector(".metric-value").textContent = value;
    card.querySelector(".metric-subtext").textContent = subtext;
    elements.metricGrid.append(card);
  }
}

function renderAccountSummary(overview) {
  const account = overview.account;
  elements.accountSummary.innerHTML = "";
  elements.settingsCompany.value = account.companyName;
  elements.settingsEmail.value = account.contactEmail;
  elements.settingsDiscord.value = account.discordChannelId || "";
  elements.settingsTelegram.value = account.telegramChatId || "";
  elements.portalToken.textContent = account.portalAccessToken;

  const destinations = [];

  if (account.discordChannelId) {
    destinations.push("Discord linked");
  }

  if (account.features.channels.telegram) {
    destinations.push(account.telegramChatId ? "Telegram linked" : "Telegram available");
  } else {
    destinations.push("Telegram locked on this plan");
  }

  const rows = [
    ["Company", account.companyName],
    ["Plan", `${titleCase(account.plan)} · ${titleCase(account.billingStatus)}`],
    ["Destinations", destinations.join(" · ")],
    ["Privacy", "Only the Discord channel and Telegram chat saved on this workspace receive alerts."],
    [
      "Workspace Links",
      `Site ${state.links.publicSiteUrl} · App ${state.links.customerAppUrl} · Docs ${state.links.docsBaseUrl}`
    ]
  ];

  for (const [label, value] of rows) {
    const row = document.createElement("div");
    row.className = "summary-row";
    row.innerHTML = `<strong>${label}</strong><span class="summary-value">${value}</span>`;
    elements.accountSummary.append(row);
  }

  elements.settingsTelegram.disabled = !account.features.channels.telegram;
  elements.settingsHelper.textContent = account.features.channels.telegram
    ? "Use a private Discord channel and your own Telegram bot chat or team group. Never point multiple customers at one shared destination."
    : "Squire includes Discord only. Save one private Discord channel for this workspace, or upgrade to Knight or Guardian to unlock Telegram.";
}

function buildInstallCommand(overview, server) {
  if (!server) {
    return "Provision a server to generate its install command.";
  }

  return [
    "# Run this on the Linux server after the repo is present",
    `sudo bash scripts/linux/install-agent.sh --manager-url ${overview.onboarding.managerBaseUrl} --api-key ${server.apiKey}`
  ].join("\n");
}

function renderTelegramPanel(overview) {
  const account = overview.account;
  const username = overview.onboarding.telegramBotUsername;

  if (!account.features.channels.telegram) {
    elements.telegramPanel.innerHTML =
      '<div class="summary-row"><strong>Telegram</strong><span class="summary-value">Locked on this plan</span></div>';
    return;
  }

  const stateCopy = account.telegramChatId
    ? `Telegram is connected to chat ${account.telegramChatId}.`
    : "Telegram is not connected yet.";
  const pieces = [
    `<div class="summary-row"><strong>Telegram</strong><span class="summary-value">${stateCopy}</span></div>`
  ];

  if (username) {
    pieces.push(
      `<p class="small-copy"><a class="link" href="https://t.me/${username}" target="_blank" rel="noreferrer">Open your Security Knight bot</a>, send it a message from your private chat or your team's private group, then paste that chat ID above.</p>`
    );
  } else {
    pieces.push(
      `<p class="small-copy">Ask the operator for the official bot username, then message it from your private chat or team group and paste that chat ID above.</p>`
    );
  }

  pieces.push(
    '<p class="small-copy">Keep one Telegram destination per workspace. If two customers share one group, both will receive the same alerts.</p>'
  );

  elements.telegramPanel.innerHTML = pieces.join("");
}

function renderServers(overview) {
  elements.serversBody.innerHTML = "";

  if (!overview.servers.length) {
    const row = document.createElement("tr");
    row.innerHTML = '<td colspan="5">No servers provisioned yet.</td>';
    elements.serversBody.append(row);
    elements.installCommand.textContent = buildInstallCommand(overview, null);
    return;
  }

  const preferredServer = overview.servers[overview.servers.length - 1];
  elements.installCommand.textContent = buildInstallCommand(overview, preferredServer);

  for (const server of overview.servers) {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>
        <div class="server-name-cell">
          <strong>${server.name}</strong>
          <span class="small-copy">${server.enabled ? "Provisioned and ready" : "Disabled"}</span>
        </div>
      </td>
      <td><span class="status-pill ${server.status}">${titleCase(server.status)}</span></td>
      <td>${titleCase(server.plan)}</td>
      <td>${formatTime(server.lastSeenAt)}</td>
      <td><code class="install-key">${server.apiKey}</code></td>
      <td>
        <button class="btn btn-danger btn-small" type="button" data-delete-server="${server.id}">
          Delete
        </button>
      </td>
    `;
    elements.serversBody.append(row);
  }
}

function renderEvents(overview) {
  elements.eventsFeed.innerHTML = "";

  if (!overview.events.length) {
    elements.eventsFeed.innerHTML = '<div class="event-card">No incidents yet for this workspace.</div>';
    return;
  }

  for (const event of overview.events) {
    const card = document.createElement("article");
    card.className = "event-card";
    card.innerHTML = `
      <div class="event-head">
        <div>
          <p class="event-title">${event.clientName} · ${titleCase(event.source)}</p>
          <p class="small-copy">${formatTime(event.matchedAt)}${event.ip ? ` · ${event.ip}` : ""}</p>
        </div>
        <span class="event-severity ${severityClass(event.metadata?.severity || "info")}">${titleCase(event.metadata?.severity || "info")}</span>
      </div>
      <p>${event.story}</p>
      <div class="tag-row">
        <span class="tag">${titleCase(event.metadata?.eventCategory || event.source)}</span>
        <span class="tag">${titleCase(event.metadata?.plan || overview.account.plan)}</span>
      </div>
    `;
    elements.eventsFeed.append(card);
  }
}

function renderProtectionFeed(overview) {
  elements.protectionFeed.innerHTML = "";

  if (!overview.account.features.localProtection) {
    elements.protectionFeed.innerHTML =
      '<div class="feed-item">Protection feed is locked on Squire. Upgrade to Knight or Guardian to receive blocking intelligence.</div>';
    return;
  }

  if (!overview.protectionFeed.length) {
    elements.protectionFeed.innerHTML =
      '<div class="feed-item">No protection entries yet. Once your servers report threats, this feed will populate automatically.</div>';
    return;
  }

  for (const entry of overview.protectionFeed) {
    const item = document.createElement("article");
    item.className = `feed-item ${entry.scope || "account"}`;
    item.innerHTML = `
      <strong>${entry.ip}</strong>
      <p class="small-copy">${titleCase(entry.scope || "account")} feed · ${entry.distinctClientCount} client hits · ${entry.occurrenceCount} occurrences</p>
      <p>${entry.lastReason || "Threat entry"}</p>
    `;
    elements.protectionFeed.append(item);
  }
}

function renderThreatTheater(events) {
  elements.theaterArcs.innerHTML = "";
  elements.theaterPips.innerHTML = "";

  const recent = events.slice(0, 12);

  if (!recent.length) {
    return;
  }

  for (const [index, event] of recent.entries()) {
    const key = `${event.ip || event.clientName}-${event.source}-${event.matchedAt}`;
    const hash = hashString(key);
    const sector = THEATER_SECTORS[hash % THEATER_SECTORS.length];
    const sourceX = sector.x + (hashUnit(hash, 4) - 0.5) * sector.spreadX;
    const sourceY = sector.y + (hashUnit(hash, 11) - 0.5) * sector.spreadY;
    const targetX = THEATER_CORE.x + (hashUnit(hash, 18) - 0.5) * 50;
    const targetY = THEATER_CORE.y + (hashUnit(hash, 24) - 0.5) * 32;
    const controlX = (sourceX + targetX) / 2 + sector.controlX + (hashUnit(hash, 8) - 0.5) * 24;
    const controlY = (sourceY + targetY) / 2 + sector.controlY + (hashUnit(hash, 14) - 0.5) * 20;
    const path = document.createElementNS(SVG_NS, "path");
    const severity = severityClass(event.metadata?.severity || "info");
    const pathData = `M ${sourceX.toFixed(1)} ${sourceY.toFixed(1)} Q ${controlX.toFixed(1)} ${controlY.toFixed(1)} ${targetX.toFixed(1)} ${targetY.toFixed(1)}`;

    path.setAttribute("d", pathData);
    path.setAttribute("class", `vector-path ${severity}`);
    path.style.animationDelay = `${(index % 6) * 0.22}s`;
    elements.theaterArcs.append(path);

    const pip = document.createElement("div");
    pip.className = `pip ${severity}`;
    pip.style.left = `${(sourceX / THEATER_VIEWBOX.width) * 100}%`;
    pip.style.top = `${(sourceY / THEATER_VIEWBOX.height) * 100}%`;
    pip.title = `${event.clientName} · ${event.ip || titleCase(event.metadata?.eventCategory || event.source)}`;

    const label = document.createElement("span");
    label.className = "pip-label";
    label.textContent = event.ip || titleCase(event.metadata?.eventCategory || event.source);
    pip.append(label);
    elements.theaterPips.append(pip);
  }
}

function setSignedInState(signedIn) {
  elements.portalApp.classList.toggle("hidden", !signedIn);
  elements.authShell.classList.toggle("hidden", signedIn);
  elements.signOut.hidden = !signedIn;
}

async function loadOverview() {
  if (!state.accessToken) {
    setSignedInState(false);
    setStatus("Create a workspace or open an existing one with email and access key.", "success");
    return;
  }

  setStatus("Loading your workspace...");

  try {
    const overview = await fetchJson("/api/v1/customer/overview?windowHours=72", {
      headers: withHeaders()
    });

    state.overview = overview;
    state.links = {
      ...state.links,
      ...(overview.onboarding || {})
    };
    setSignedInState(true);
    renderMetricCards(overview);
    renderAccountSummary(overview);
    renderServers(overview);
    renderEvents(overview);
    renderProtectionFeed(overview);
    renderThreatTheater(overview.events);
    renderTelegramPanel(overview);
    setStatus("Workspace synced.", "success");
  } catch (error) {
    state.overview = null;
    setSignedInState(false);
    setStatus(error.message, "error");
  }
}

async function loadPlans() {
  const payload = await fetchJson("/api/v1/plans");
  state.billing = payload.billing || state.billing;
  state.plans = payload.plans || [];
  state.links = {
    ...state.links,
    ...(payload.links || {})
  };
  renderPlans(state.plans);
  updateSignupMode();
}

async function syncBillingSession(sessionToken, { silent = false } = {}) {
  if (!sessionToken) {
    return null;
  }

  if (!silent) {
    setStatus("Checking payment status...");
  }

  const payload = await fetchJson(`/api/v1/billing/session?token=${encodeURIComponent(sessionToken)}`);
  const session = payload.session;

  state.links = {
    ...state.links,
    ...(payload.links || {})
  };
  state.pendingBillingSessionToken = session.sessionToken;
  persistPendingBillingSession();

  if (session.status === "activated" && session.portalAccessToken) {
    state.accessToken = session.portalAccessToken;
    state.accessEmail = session.contactEmail || state.accessEmail;
    persistAccessState();
    state.pendingBillingSessionToken = "";
    persistPendingBillingSession();
    elements.accessToken.value = state.accessToken;
    elements.accessEmail.value = state.accessEmail;
    window.history.replaceState({}, "", "/app/");
    await loadOverview();
    setStatus("Payment confirmed. Your workspace is ready.", "success");
  } else if (!silent) {
    setStatus(
      "Checkout is open or payment is still processing. Finish payment and then return here.",
      "success"
    );
  }

  return session;
}

async function beginPaidCheckout(plan) {
  const payload = await fetchJson("/api/v1/billing/checkout", {
    method: "POST",
    headers: withHeaders(),
    body: JSON.stringify({
      companyName: elements.signupCompany.value.trim(),
      contactEmail: elements.signupEmail.value.trim(),
      plan: plan.id,
      firstServerName: elements.signupServer.value.trim()
    })
  });

  state.pendingBillingSessionToken = payload.session.sessionToken;
  persistPendingBillingSession();
  window.location.href = payload.checkoutUrl;
}

async function handleSignup(event) {
  event.preventDefault();
  const plan = getPlanById(elements.signupPlan.value);

  if (!plan) {
    setStatus("Choose a valid plan.", "error");
    return;
  }

  try {
    if (plan.priceUsdMonthly === 0) {
      setStatus("Creating your free workspace...");

      const payload = await fetchJson("/api/v1/customer/signup", {
        method: "POST",
        headers: withHeaders(),
        body: JSON.stringify({
          companyName: elements.signupCompany.value.trim(),
          contactEmail: elements.signupEmail.value.trim(),
          plan: elements.signupPlan.value,
          firstServerName: elements.signupServer.value.trim()
        })
      });

      state.accessToken = payload.account.portalAccessToken;
      state.accessEmail = payload.account.contactEmail;
      state.links = {
        ...state.links,
        ...(payload.onboarding || {})
      };
      elements.accessEmail.value = state.accessEmail;
      elements.accessToken.value = state.accessToken;
      persistAccessState();
      await loadOverview();
      setStatus("Workspace created. Save your access key and finish linking destinations below.", "success");
      return;
    }

    if (!plan.checkoutEnabled) {
      throw new Error(`${plan.name} checkout is not configured on this manager yet`);
    }

    setStatus(`Opening ${plan.name} checkout...`);
    await beginPaidCheckout(plan);
  } catch (error) {
    setStatus(error.message, "error");
  }
}

async function handleAccess(event) {
  event.preventDefault();

  try {
    setStatus("Opening your workspace...");
    const payload = await fetchJson("/api/v1/customer/access", {
      method: "POST",
      headers: withHeaders(),
      body: JSON.stringify({
        contactEmail: elements.accessEmail.value.trim(),
        accessToken: elements.accessToken.value.trim()
      })
    });

    state.accessToken = payload.account.portalAccessToken;
    state.accessEmail = payload.account.contactEmail;
    state.links = {
      ...state.links,
      ...(payload.onboarding || {})
    };
    persistAccessState();
    await loadOverview();
  } catch (error) {
    setStatus(error.message, "error");
  }
}

async function handleSettingsSave(event) {
  event.preventDefault();
  setStatus("Saving workspace settings...");

  try {
    await fetchJson("/api/v1/customer/settings", {
      method: "PATCH",
      headers: withHeaders(),
      body: JSON.stringify({
        companyName: elements.settingsCompany.value.trim(),
        contactEmail: elements.settingsEmail.value.trim(),
        discordChannelId: elements.settingsDiscord.value.trim(),
        telegramChatId: elements.settingsTelegram.value.trim()
      })
    });

    state.accessEmail = elements.settingsEmail.value.trim();
    persistAccessState();
    await loadOverview();
    setStatus("Workspace settings updated.", "success");
  } catch (error) {
    setStatus(error.message, "error");
  }
}

async function handleServerCreate(event) {
  event.preventDefault();
  setStatus("Provisioning server...");

  try {
    await fetchJson("/api/v1/customer/servers", {
      method: "POST",
      headers: withHeaders(),
      body: JSON.stringify({
        name: elements.serverName.value.trim()
      })
    });

    elements.serverName.value = "";
    await loadOverview();
    setStatus("Server provisioned. Copy the new install key from the fleet table.", "success");
  } catch (error) {
    setStatus(error.message, "error");
  }
}

async function handleServerDelete(event) {
  const button = event.target.closest("[data-delete-server]");

  if (!button) {
    return;
  }

  const serverId = button.dataset.deleteServer;

  if (!serverId) {
    return;
  }

  const confirmed = window.confirm(
    "Delete this server from the workspace? Its key will stop being valid and its agent will no longer belong to this account."
  );

  if (!confirmed) {
    return;
  }

  setStatus("Deleting server...");

  try {
    await fetchJson(`/api/v1/customer/servers/${encodeURIComponent(serverId)}`, {
      method: "DELETE",
      headers: withHeaders()
    });

    await loadOverview();
    setStatus("Server removed from the workspace.", "success");
  } catch (error) {
    setStatus(error.message, "error");
  }
}

async function handleDeleteAccount() {
  const confirmed = window.confirm(
    "Delete this workspace permanently? This removes the account, its provisioned servers, and the current workspace access."
  );

  if (!confirmed) {
    return;
  }

  setStatus("Deleting workspace...");

  try {
    await fetchJson("/api/v1/customer/account", {
      method: "DELETE",
      headers: withHeaders()
    });

    handleSignOut();
    setStatus("Workspace deleted.", "success");
  } catch (error) {
    setStatus(error.message, "error");
  }
}

function handleSignOut() {
  state.accessToken = "";
  state.accessEmail = "";
  state.overview = null;
  state.pendingBillingSessionToken = "";
  elements.accessToken.value = "";
  elements.accessEmail.value = "";
  persistAccessState();
  persistPendingBillingSession();
  setSignedInState(false);
  setStatus("Signed out.");
}

function parseYesNo(value) {
  if (value === "yes") {
    return true;
  }
  if (value === "no") {
    return false;
  }
  return null;
}

async function handleCancelService() {
  const confirmed = window.confirm(
    "Deactivate this workspace and submit optional feedback? This disables all servers for this account."
  );

  if (!confirmed) {
    return;
  }

  setStatus("Submitting feedback and deactivating workspace...");

  try {
    await fetchJson("/api/v1/customer/cancel", {
      method: "POST",
      headers: withHeaders(),
      body: JSON.stringify({
        reducedNoise: parseYesNo(elements.cancelReducedNoise.value),
        recommend: parseYesNo(elements.cancelRecommend.value)
      })
    });

    handleSignOut();
    setStatus("Workspace deactivated. Follow the uninstall steps above to remove the agent.", "success");
  } catch (error) {
    setStatus(error.message, "error");
  }
}

function bindEvents() {
  elements.signupForm.addEventListener("submit", handleSignup);
  elements.signupPlan.addEventListener("change", updateSignupMode);
  elements.accessForm.addEventListener("submit", handleAccess);
  elements.settingsForm.addEventListener("submit", handleSettingsSave);
  elements.serverForm.addEventListener("submit", handleServerCreate);
  elements.serversBody.addEventListener("click", handleServerDelete);
  elements.signOut.addEventListener("click", handleSignOut);
  elements.deleteAccount.addEventListener("click", handleDeleteAccount);
  elements.cancelService.addEventListener("click", handleCancelService);
  document.querySelector(".topbar-nav")?.addEventListener("click", (event) => {
    const link = event.target.closest("[data-nav-target]");

    if (!link) {
      return;
    }

    const target = link.getAttribute("data-nav-target");

    if (!elements.portalApp.classList.contains("hidden")) {
      return;
    }

    if (target === "workspace-docs") {
      event.preventDefault();
      window.open("/docs/?doc=installation", "_blank", "noreferrer");
      setStatus("Open the install guide, then return here to sign in to the workspace.", "success");
      return;
    }

    if (target === "workspace-live") {
      event.preventDefault();
      document.querySelector("#workspace-start")?.scrollIntoView({ behavior: "smooth" });
      setStatus("Open your workspace first to unlock Live View.", "success");
    }
  });

  for (const button of elements.themeButtons) {
    button.addEventListener("click", () => {
      state.theme = button.dataset.themeValue;
      saveTheme();
      applyTheme();
    });
  }

  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (state.theme === "system") {
      applyTheme();
    }
  });
}

function applyPlanQueryPrefill() {
  const selectedPlan = new URLSearchParams(window.location.search).get("plan");

  if (!selectedPlan || !getPlanById(selectedPlan)) {
    return;
  }

  elements.signupPlan.value = selectedPlan;
  updateSignupMode();
}

async function init() {
  elements.accessEmail.value = state.accessEmail;
  elements.accessToken.value = state.accessToken;
  applyTheme();
  bindEvents();
  setSignedInState(false);

  try {
    await loadPlans();

    if (state.plans.length && !elements.signupPlan.value) {
      elements.signupPlan.value = state.plans[0].id;
    }

    applyPlanQueryPrefill();
    updateSignupMode();

    const search = new URLSearchParams(window.location.search);
    const querySessionToken = search.get("billing_session");

    if (querySessionToken) {
      state.pendingBillingSessionToken = querySessionToken;
      persistPendingBillingSession();
    }

    if (state.pendingBillingSessionToken) {
      const session = await syncBillingSession(state.pendingBillingSessionToken, {
        silent: !querySessionToken
      });

      if (session?.status === "activated") {
        return;
      }
    }

    await loadOverview();
  } catch (error) {
    setStatus(error.message, "error");
  }
}

init();
