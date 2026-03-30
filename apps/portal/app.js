const ACCESS_TOKEN_KEY = "security-knight-customer-token";
const PENDING_BILLING_SESSION_KEY = "security-knight-billing-session";
const THEME_KEY = "security-knight-customer-theme";

const state = {
  accessToken: localStorage.getItem(ACCESS_TOKEN_KEY) || "",
  pendingBillingSessionToken: localStorage.getItem(PENDING_BILLING_SESSION_KEY) || "",
  theme: localStorage.getItem(THEME_KEY) || "system",
  plans: [],
  overview: null,
  billing: {
    provider: "manual",
    checkoutEnabled: false,
    partnerApiOptional: true
  }
};

const elements = {
  signupForm: document.querySelector("#signup-form"),
  signupCompany: document.querySelector("#signup-company"),
  signupEmail: document.querySelector("#signup-email"),
  signupPlan: document.querySelector("#signup-plan"),
  signupServer: document.querySelector("#signup-server"),
  accessForm: document.querySelector("#access-form"),
  accessToken: document.querySelector("#access-token"),
  signOut: document.querySelector("#sign-out"),
  statusLine: document.querySelector("#status-line"),
  portalApp: document.querySelector("#portal-app"),
  planGrid: document.querySelector("#plan-grid"),
  planNote: document.querySelector("#plan-note"),
  signupModeCopy: document.querySelector("#signup-mode-copy"),
  signupSubmit: document.querySelector("#signup-submit"),
  metricGrid: document.querySelector("#metric-grid"),
  accountSummary: document.querySelector("#account-summary"),
  settingsForm: document.querySelector("#settings-form"),
  settingsCompany: document.querySelector("#settings-company"),
  settingsEmail: document.querySelector("#settings-email"),
  settingsDiscord: document.querySelector("#settings-discord"),
  settingsTelegram: document.querySelector("#settings-telegram"),
  serverForm: document.querySelector("#server-form"),
  serverName: document.querySelector("#server-name"),
  serversBody: document.querySelector("#servers-body"),
  eventsFeed: document.querySelector("#events-feed"),
  protectionFeed: document.querySelector("#protection-feed"),
  installCommand: document.querySelector("#install-command"),
  telegramPanel: document.querySelector("#telegram-panel"),
  portalToken: document.querySelector("#portal-token"),
  themeButtons: [...document.querySelectorAll(".theme-btn")],
  planTemplate: document.querySelector("#plan-card-template"),
  metricTemplate: document.querySelector("#metric-template"),
  authShell: document.querySelector(".auth-shell")
};

function setStatus(message, type = "") {
  elements.statusLine.textContent = message;
  elements.statusLine.className = `status-line ${type}`.trim();
}

function saveTheme() {
  localStorage.setItem(THEME_KEY, state.theme);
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

function persistPendingBillingSession() {
  if (state.pendingBillingSessionToken) {
    localStorage.setItem(PENDING_BILLING_SESSION_KEY, state.pendingBillingSessionToken);
  } else {
    localStorage.removeItem(PENDING_BILLING_SESSION_KEY);
  }
}

function getPlanById(planId) {
  return state.plans.find((plan) => plan.id === planId) || null;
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

function renderPlans(plans) {
  elements.planGrid.innerHTML = "";
  elements.signupPlan.innerHTML = "";

  for (const plan of plans) {
    const card = cloneTemplate(elements.planTemplate);
    card.querySelector(".plan-name").textContent = plan.name;
    card.querySelector(".plan-price").textContent =
      plan.priceUsdMonthly === 0 ? "$0/month" : `$${plan.priceUsdMonthly}/month`;
    card.querySelector(".plan-badge").textContent = `${plan.maxServers} server${plan.maxServers === 1 ? "" : "s"}`;

    const facts = [
      plan.aiStories ? "AI security stories" : "Raw log delivery",
      `Channels: ${Object.entries(plan.channels)
        .filter(([, enabled]) => enabled)
        .map(([channel]) => titleCase(channel))
        .join(", ")}`,
      `Protection: ${plan.sharedBlacklist ? "Shared global shield" : plan.localProtection ? "Account-local shield" : "None"}`
    ];

    const list = card.querySelector(".plan-facts");

    for (const fact of facts) {
      const item = document.createElement("li");
      item.textContent = fact;
      list.append(item);
    }

    const button = card.querySelector(".plan-select");
    const isFree = plan.priceUsdMonthly === 0;
    button.textContent = isFree
      ? "Start Free"
      : plan.checkoutEnabled
        ? `Choose ${plan.name}`
        : "Checkout Unavailable";
    button.disabled = !isFree && !plan.checkoutEnabled;
    button.addEventListener("click", () => {
      elements.signupPlan.value = plan.id;
      updateSignupMode();
      document.querySelector("#signup")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    elements.planGrid.append(card);

    const option = document.createElement("option");
    option.value = plan.id;
    option.textContent = `${plan.name} ${plan.priceUsdMonthly === 0 ? "($0)" : `($${plan.priceUsdMonthly}/mo)`}`;
    elements.signupPlan.append(option);
  }

  elements.planNote.textContent = state.billing.checkoutEnabled
    ? "Paid plans are routed through Lemon Squeezy checkout. PARTNER_API_KEYS is optional and only applies to future wholesale blacklist export, not normal customer signup."
    : "Only Squire can be activated right now because Lemon Squeezy checkout has not been configured on this manager yet. PARTNER_API_KEYS is optional and unrelated to customer signup.";
}

function updateSignupMode() {
  const plan = getPlanById(elements.signupPlan.value);
  const isFree = !plan || plan.priceUsdMonthly === 0;

  elements.signupSubmit.textContent = isFree ? "Create Free Account" : "Continue To Checkout";
  elements.signupModeCopy.textContent = isFree
    ? "Squire opens instantly and gives the customer a portal token right away."
    : plan.checkoutEnabled
      ? `${plan.name} uses hosted Lemon Squeezy checkout first. After payment, the portal activates automatically.`
      : `${plan.name} needs Lemon Squeezy configuration on the manager before checkout can open.`;
}

function renderMetricCards(overview) {
  elements.metricGrid.innerHTML = "";

  const metrics = [
    ["Plan", titleCase(overview.account.plan), `${overview.account.features.maxServers} server cap`],
    ["Servers", String(overview.account.activeServerCount), "Provisioned under this account"],
    ["Incidents", String(overview.summary.incidents), `Last ${overview.summary.windowHours} hours`],
    ["Protection Feed", String(overview.summary.protectionEntries), "IPs your agents can block"]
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

  const rows = [
    ["Company", account.companyName],
    ["Plan", `${titleCase(account.plan)} · ${account.billingStatus}`],
    ["Destinations", `${account.discordChannelId ? "Discord configured" : "Discord not set"} · ${account.telegramChatId ? "Telegram configured" : "Telegram not set"}`],
    ["Fleet State", `${overview.summary.onlineServers} online · ${overview.summary.staleServers} stale · ${overview.summary.offlineServers + overview.summary.neverSeenServers} offline/not seen`]
  ];

  for (const [label, value] of rows) {
    const row = document.createElement("div");
    row.className = "summary-row";
    row.innerHTML = `<strong>${label}</strong><span class="summary-value">${value}</span>`;
    elements.accountSummary.append(row);
  }
}

function buildInstallCommand(overview, server) {
  if (!server) {
    return "Provision a server to generate its install command.";
  }

  return [
    "# Current installer expects a checked-out Security Knight repo on the VPS",
    `sudo bash scripts/linux/install-agent.sh --manager-url ${overview.onboarding.managerUrl} --api-key ${server.apiKey}`
  ].join("\n");
}

function renderTelegramPanel(overview) {
  const account = overview.account;
  const username = overview.onboarding.telegramBotUsername;
  const targetState = account.telegramChatId
    ? `Telegram is connected to chat ${account.telegramChatId}.`
    : "Telegram is not connected yet.";

  const parts = [
    `<div class="summary-row"><strong>Telegram Delivery</strong><span class="summary-value">${targetState}</span></div>`,
    `<p class="small-copy">Use a private chat for personal delivery or a group chat for your whole team. Messages go to the chat ID saved on your own account, not to the Security Knight operator.</p>`
  ];

  if (username) {
    parts.push(
      `<p class="small-copy"><a class="link" href="https://t.me/${username}" target="_blank" rel="noreferrer">Open the official bot</a>, send it a message, then paste your chat ID into Settings.</p>`
    );
  } else {
    parts.push(
      `<p class="small-copy">Ask the operator for the Security Knight bot username, then message the bot and paste your chat ID into Settings.</p>`
    );
  }

  elements.telegramPanel.innerHTML = parts.join("");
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
      <td>${server.name}</td>
      <td><span class="status-pill ${server.status}">${titleCase(server.status)}</span></td>
      <td>${titleCase(server.plan)}</td>
      <td>${formatTime(server.lastSeenAt)}</td>
      <td><code>${server.apiKey}</code></td>
    `;
    elements.serversBody.append(row);
  }
}

function renderEvents(overview) {
  elements.eventsFeed.innerHTML = "";

  if (!overview.events.length) {
    elements.eventsFeed.innerHTML = '<div class="event-card">No incidents yet for this account.</div>';
    return;
  }

  for (const event of overview.events) {
    const card = document.createElement("article");
    card.className = "event-card";
    card.innerHTML = `
      <p class="event-title">${event.clientName} · ${titleCase(event.source)}</p>
      <p class="small-copy">${formatTime(event.matchedAt)}${event.ip ? ` · ${event.ip}` : ""}</p>
      <p>${event.story}</p>
      <div class="tag-row">
        <span class="tag">${titleCase(event.metadata?.eventCategory || event.source)}</span>
        <span class="tag">${titleCase(event.metadata?.severity || "info")}</span>
      </div>
    `;
    elements.eventsFeed.append(card);
  }
}

function renderProtectionFeed(overview) {
  elements.protectionFeed.innerHTML = "";

  if (!overview.protectionFeed.length) {
    elements.protectionFeed.innerHTML =
      '<div class="feed-item">No protection entries yet. Once your agents report threats, this feed will populate automatically.</div>';
    return;
  }

  for (const entry of overview.protectionFeed) {
    const item = document.createElement("article");
    item.className = `feed-item ${entry.scope || "account"}`;
    item.innerHTML = `
      <strong>${entry.ip}</strong>
      <p class="small-copy">${titleCase(entry.scope || "account")} shield · ${entry.distinctClientCount} client hits · ${entry.occurrenceCount} occurrences</p>
      <p>${entry.lastReason || "Threat entry"}</p>
    `;
    elements.protectionFeed.append(item);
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
    setStatus("Create an account or paste your portal access token.", "success");
    return;
  }

  setStatus("Loading your customer portal...");

  try {
    const overview = await fetchJson("/api/v1/customer/overview?windowHours=72", {
      headers: withHeaders()
    });

    state.overview = overview;
    setSignedInState(true);
    renderMetricCards(overview);
    renderAccountSummary(overview);
    renderServers(overview);
    renderEvents(overview);
    renderProtectionFeed(overview);
    renderTelegramPanel(overview);
    setStatus("Portal synced.", "success");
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
  renderPlans(state.plans);
  updateSignupMode();
}

function persistAccessToken() {
  if (state.accessToken) {
    localStorage.setItem(ACCESS_TOKEN_KEY, state.accessToken);
  } else {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
  }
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

  state.pendingBillingSessionToken = session.sessionToken;
  persistPendingBillingSession();

  if (session.status === "activated" && session.portalAccessToken) {
    state.accessToken = session.portalAccessToken;
    persistAccessToken();
    state.pendingBillingSessionToken = "";
    persistPendingBillingSession();
    elements.accessToken.value = state.accessToken;
    window.history.replaceState({}, "", "/portal/");
    await loadOverview();
    setStatus("Payment confirmed. Your portal is ready.", "success");
  } else if (!silent) {
    setStatus(
      "Checkout is open or payment is still processing. Finish payment in Lemon Squeezy, then return here.",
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
      setStatus("Creating your free customer account...");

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
      elements.accessToken.value = state.accessToken;
      persistAccessToken();
      await loadOverview();
      setStatus("Account created. Save your portal token and finish your settings below.", "success");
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
  state.accessToken = elements.accessToken.value.trim();
  persistAccessToken();
  await loadOverview();
}

async function handleSettingsSave(event) {
  event.preventDefault();
  setStatus("Saving account settings...");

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

    await loadOverview();
    setStatus("Settings updated.", "success");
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

function handleSignOut() {
  state.accessToken = "";
  state.overview = null;
  state.pendingBillingSessionToken = "";
  elements.accessToken.value = "";
  persistAccessToken();
  persistPendingBillingSession();
  setSignedInState(false);
  setStatus("Signed out.");
}

function bindEvents() {
  elements.signupForm.addEventListener("submit", handleSignup);
  elements.signupPlan.addEventListener("change", updateSignupMode);
  elements.accessForm.addEventListener("submit", handleAccess);
  elements.settingsForm.addEventListener("submit", handleSettingsSave);
  elements.serverForm.addEventListener("submit", handleServerCreate);
  elements.signOut.addEventListener("click", handleSignOut);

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

async function init() {
  elements.accessToken.value = state.accessToken;
  applyTheme();
  bindEvents();
  setSignedInState(false);

  try {
    await loadPlans();
    if (state.plans.length) {
      elements.signupPlan.value = state.plans[0].id;
      updateSignupMode();
    }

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

      if (!state.accessToken) {
        return;
      }
    }

    await loadOverview();
  } catch (error) {
    setStatus(error.message, "error");
  }
}

init();
