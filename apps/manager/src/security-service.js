import { isIP } from "node:net";
import { getPlanFeatures, normalizePlan } from "./plans.js";
import { nowIso } from "./storage.js";

const ALLOWED_SOURCES = new Set(["nginx", "fail2ban", "authlog", "syslog"]);
const IP_REQUIRED_SOURCES = new Set(["nginx", "fail2ban", "authlog"]);

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function normalizeMetadata(metadata) {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return {};
  }

  return metadata;
}

function normalizeEmail(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

function normalizeReport(report) {
  if (!report || typeof report !== "object") {
    throw httpError(400, "A JSON threat report is required");
  }

  if (!ALLOWED_SOURCES.has(report.source)) {
    throw httpError(400, "source must be nginx, fail2ban, authlog, or syslog");
  }

  if (report.ip && !isIP(report.ip)) {
    throw httpError(400, "A valid IP address is required");
  }

  if (!report.ip && IP_REQUIRED_SOURCES.has(report.source)) {
    throw httpError(400, `${report.source} events require an IP address`);
  }

  if (!report.rawLine || typeof report.rawLine !== "string") {
    throw httpError(400, "rawLine is required");
  }

  return {
    source: report.source,
    ip: report.ip || null,
    statusCode:
      report.statusCode === null || report.statusCode === undefined
        ? null
        : Number.parseInt(String(report.statusCode), 10),
    matchedAt: report.matchedAt || nowIso(),
    rawLine: report.rawLine,
    metadata: normalizeMetadata(report.metadata)
  };
}

function buildReason(report) {
  switch (report.source) {
    case "fail2ban":
      return `Fail2Ban ban in jail ${report.metadata?.jail || "unknown"}`;
    case "nginx":
      return `HTTP ${report.statusCode}${report.metadata?.path ? ` on ${report.metadata.path}` : ""}`;
    case "authlog":
      return `SSH event ${report.metadata?.eventCategory || "ssh_activity"}${report.metadata?.username ? ` for ${report.metadata.username}` : ""}`;
    case "syslog":
      return `System alert ${report.metadata?.eventCategory || "syslog_event"} in ${report.metadata?.program || "system"}`;
    default:
      return report.source;
  }
}

function shiftIso(isoString, hours) {
  const value = new Date(isoString);

  if (Number.isNaN(value.getTime())) {
    return nowIso();
  }

  return new Date(value.getTime() - hours * 60 * 60 * 1000).toISOString();
}

function summarizeCounts(values) {
  const counts = {};

  for (const value of values) {
    counts[value] = (counts[value] || 0) + 1;
  }

  return counts;
}

function sortCounts(counts) {
  return Object.entries(counts)
    .sort((left, right) => right[1] - left[1])
    .map(([key, count]) => ({ key, count }));
}

export class SecurityService {
  constructor({
    storage,
    storyService,
    notifier,
    billingProvider = null,
    globalThreatMinDistinctClients = 5,
    globalThreatWindowHours = 24
  }) {
    this.storage = storage;
    this.storyService = storyService;
    this.notifier = notifier;
    this.billingProvider = billingProvider;
    this.globalThreatMinDistinctClients = globalThreatMinDistinctClients;
    this.globalThreatWindowHours = globalThreatWindowHours;
  }

  validateCustomerSignupInput({ companyName, contactEmail, plan, firstServerName }) {
    const trimmedName = String(companyName || "").trim();
    const normalizedEmail = normalizeEmail(contactEmail);
    const normalizedPlan = normalizePlan(plan);
    const trimmedServerName = String(firstServerName || "").trim();

    if (!trimmedName) {
      throw httpError(400, "companyName is required");
    }

    if (!normalizedEmail || !normalizedEmail.includes("@")) {
      throw httpError(400, "A valid contactEmail is required");
    }

    return {
      companyName: trimmedName,
      contactEmail: normalizedEmail,
      plan: normalizedPlan,
      firstServerName: trimmedServerName
    };
  }

  isBillingReady() {
    return Boolean(this.billingProvider?.isReady?.());
  }

  async authenticateAgent(apiKey) {
    if (!apiKey) {
      throw httpError(401, "Missing API key");
    }

    const client = await this.storage.getClientByApiKey(apiKey);

    if (!client) {
      throw httpError(401, "Invalid API key");
    }

    if (!client.enabled) {
      throw httpError(403, "This client is disabled");
    }

    if (client.activeServerCount > client.features.maxServers) {
      throw httpError(
        403,
        `Plan limit exceeded: ${client.plan} allows ${client.features.maxServers} active server${client.features.maxServers === 1 ? "" : "s"}`
      );
    }

    await this.storage.touchClientActivity?.(client.id);
    return client;
  }

  async authenticateCustomerPortal(accessToken) {
    if (!accessToken) {
      throw httpError(401, "Missing customer access token");
    }

    const account = await this.storage.getCustomerAccountByPortalAccessToken(accessToken);

    if (!account) {
      throw httpError(401, "Invalid customer access token");
    }

    return account;
  }

  async openCustomerAccess({ contactEmail, accessToken }) {
    const normalizedEmail = normalizeEmail(contactEmail);
    const providedAccessToken = String(accessToken || "").trim();

    if (!normalizedEmail || !normalizedEmail.includes("@")) {
      throw httpError(400, "A valid contactEmail is required");
    }

    if (!providedAccessToken) {
      throw httpError(400, "An account access key is required");
    }

    const account = await this.storage.getCustomerAccountByPortalAccessToken(providedAccessToken);

    if (!account || String(account.contactEmail || "").toLowerCase() !== normalizedEmail) {
      throw httpError(401, "Invalid email or account access key");
    }

    return {
      account
    };
  }

  async createCustomerSignup({ companyName, contactEmail, plan, firstServerName }) {
    const validated = this.validateCustomerSignupInput({
      companyName,
      contactEmail,
      plan,
      firstServerName
    });

    let account;

    try {
      account = await this.storage.createCustomerAccount({
        companyName: validated.companyName,
        contactEmail: validated.contactEmail,
        plan: validated.plan
      });
    } catch (error) {
      if (error.statusCode) {
        throw error;
      }

      if (error.code === "account_exists" || error.code === "23505") {
        throw httpError(409, "A customer account with this email already exists");
      }

      throw error;
    }

    let server = null;

    if (validated.firstServerName) {
      server = await this.storage.createClientForAccount({
        accountCode: account.accountCode,
        name: validated.firstServerName
      });
    }

    return {
      account,
      server
    };
  }

  async createBillingCheckoutSession({ companyName, contactEmail, plan, firstServerName, managerUrl }) {
    const validated = this.validateCustomerSignupInput({
      companyName,
      contactEmail,
      plan,
      firstServerName
    });

    if (validated.plan === "squire") {
      throw httpError(400, "Squire is the free plan and does not use checkout");
    }

    if (!this.isBillingReady()) {
      throw httpError(503, "Billing checkout is not configured on this manager");
    }

    const session = await this.storage.createBillingSession({
      companyName: validated.companyName,
      contactEmail: validated.contactEmail,
      requestedPlan: validated.plan,
      firstServerName: validated.firstServerName
    });

    const checkout = await this.billingProvider.createCheckout({
      session,
      managerUrl,
      plan: validated.plan,
      companyName: validated.companyName,
      contactEmail: validated.contactEmail
    });

    const updated = await this.storage.setBillingSessionCheckoutUrl({
      sessionToken: session.sessionToken,
      checkoutUrl: checkout.url
    });

    return {
      session: updated,
      checkoutUrl: checkout.url
    };
  }

  async createAdminCustomer({ companyName, contactEmail, plan, firstServerName }) {
    const validated = this.validateCustomerSignupInput({
      companyName,
      contactEmail,
      plan,
      firstServerName
    });

    let account;

    try {
      account = await this.storage.createCustomerAccount({
        companyName: validated.companyName,
        contactEmail: validated.contactEmail,
        plan: validated.plan
      });
    } catch (error) {
      if (error.statusCode) {
        throw error;
      }

      if (error.code === "account_exists" || error.code === "23505") {
        throw httpError(409, "A customer account with this email already exists");
      }

      throw error;
    }

    const serverName = validated.firstServerName || "Demo Server";
    const server = await this.storage.createClientForAccount({
      accountCode: account.accountCode,
      name: serverName
    });

    return {
      account,
      server
    };
  }

  async getBillingSessionStatus({ sessionToken }) {
    const token = String(sessionToken || "").trim();

    if (!token) {
      throw httpError(400, "sessionToken is required");
    }

    const session = await this.storage.getBillingSessionByToken(token);

    if (!session) {
      throw httpError(404, "Billing session not found");
    }

    return session;
  }

  async activateCustomerBillingSession({
    sessionToken,
    lemonOrderId,
    lemonSubscriptionId,
    lemonCustomerId
  }) {
    const token = String(sessionToken || "").trim();

    if (!token) {
      throw httpError(400, "sessionToken is required");
    }

    const result = await this.storage.activateCustomerBillingSession({
      sessionToken: token,
      lemonOrderId,
      lemonSubscriptionId,
      lemonCustomerId
    });

    if (!result) {
      throw httpError(404, "Billing session not found");
    }

    return result;
  }

  async updateCustomerSettings({
    accessToken,
    companyName,
    contactEmail,
    discordChannelId,
    telegramChatId
  }) {
    const account = await this.authenticateCustomerPortal(accessToken);
    const updated = await this.storage.updateCustomerAccountSettings({
      accountCode: account.accountCode,
      companyName: companyName !== undefined ? String(companyName).trim() : undefined,
      contactEmail: contactEmail !== undefined ? normalizeEmail(contactEmail) : undefined,
      discordChannelId:
        discordChannelId !== undefined ? String(discordChannelId || "").trim() : undefined,
      telegramChatId:
        telegramChatId !== undefined ? String(telegramChatId || "").trim() : undefined
    });

    if (!updated) {
      throw httpError(404, "Customer account not found");
    }

    return updated;
  }

  async provisionCustomerServer({ accessToken, name }) {
    const account = await this.authenticateCustomerPortal(accessToken);
    const trimmedName = String(name || "").trim();

    if (!trimmedName) {
      throw httpError(400, "Server name is required");
    }

    if (account.activeServerCount >= account.features.maxServers) {
      throw httpError(
        403,
        `Plan limit reached: ${account.plan} allows ${account.features.maxServers} active server${account.features.maxServers === 1 ? "" : "s"}`
      );
    }

    const server = await this.storage.createClientForAccount({
      accountCode: account.accountCode,
      name: trimmedName
    });

    if (!server) {
      throw httpError(404, "Customer account not found");
    }

    return server;
  }

  async deleteCustomerServer({ accessToken, serverId }) {
    const account = await this.authenticateCustomerPortal(accessToken);
    const normalizedServerId = String(serverId || "").trim();

    if (!normalizedServerId) {
      throw httpError(400, "serverId is required");
    }

    const deleted = await this.storage.deleteClientForAccount({
      accountCode: account.accountCode,
      clientId: normalizedServerId
    });

    if (!deleted) {
      throw httpError(404, "Server not found");
    }

    return deleted;
  }

  async deleteCustomerAccount({ accessToken }) {
    const account = await this.authenticateCustomerPortal(accessToken);
    const deleted = await this.storage.deleteCustomerAccount({
      accountCode: account.accountCode
    });

    if (!deleted) {
      throw httpError(404, "Customer account not found");
    }

    return deleted;
  }

  async cancelCustomerAccount({ accessToken, reducedNoise, recommend }) {
    const account = await this.authenticateCustomerPortal(accessToken);
    const canceled = await this.storage.cancelCustomerAccount({
      accountCode: account.accountCode,
      contactEmail: account.contactEmail,
      plan: account.plan,
      reducedNoise: typeof reducedNoise === "boolean" ? reducedNoise : null,
      recommend: typeof recommend === "boolean" ? recommend : null
    });

    if (!canceled) {
      throw httpError(404, "Customer account not found");
    }

    return canceled;
  }

  buildPortalClientRecord(account) {
    return {
      id: `portal-${account.accountCode}`,
      accountCode: account.accountCode,
      accountKey: account.accountCode,
      features: getPlanFeatures(account.plan)
    };
  }

  buildServerStatus(lastSeenAt) {
    if (!lastSeenAt) {
      return "never_seen";
    }

    const ageMs = Date.now() - new Date(lastSeenAt).getTime();

    if (Number.isNaN(ageMs)) {
      return "unknown";
    }

    if (ageMs <= 10 * 60 * 1000) {
      return "online";
    }

    if (ageMs <= 60 * 60 * 1000) {
      return "stale";
    }

    return "offline";
  }

  async getCustomerPortalOverview({ accessToken, windowHours = 72, eventLimit = 20 }) {
    const account = await this.authenticateCustomerPortal(accessToken);
    const since = shiftIso(nowIso(), windowHours);
    const [servers, events, protectionFeed] = await Promise.all([
      this.storage.listAccountClients({
        accountCode: account.accountCode,
        limit: 100
      }),
      this.storage.listAccountThreatEvents({
        accountCode: account.accountCode,
        limit: eventLimit,
        since
      }),
      this.storage.listProtectionFeed({
        clientRecord: this.buildPortalClientRecord(account),
        since,
        limit: 100,
        windowStart: shiftIso(nowIso(), this.globalThreatWindowHours)
      })
    ]);

    const enrichedServers = servers.map((server) => ({
      ...server,
      status: this.buildServerStatus(server.lastSeenAt)
    }));

    return {
      account: {
        ...account,
        activeServerCount: enrichedServers.filter((server) => server.enabled).length
      },
      servers: enrichedServers,
      events,
      protectionFeed,
      summary: {
        windowHours,
        incidents: events.length,
        onlineServers: enrichedServers.filter((server) => server.status === "online").length,
        staleServers: enrichedServers.filter((server) => server.status === "stale").length,
        offlineServers: enrichedServers.filter((server) => server.status === "offline").length,
        neverSeenServers: enrichedServers.filter((server) => server.status === "never_seen").length,
        protectionEntries: protectionFeed.length
      }
    };
  }

  async listCancellationFeedback({ limit = 50 }) {
    return this.storage.listCancellationFeedback({ limit });
  }

  async processThreatReport({ apiKey, report }) {
    const client = await this.authenticateAgent(apiKey);
    const normalized = normalizeReport(report);
    let blacklist = null;

    if (normalized.ip) {
      const existing = await this.storage.getBlacklistByIp(normalized.ip);
      const thresholdWindowStart = shiftIso(normalized.matchedAt, this.globalThreatWindowHours);
      const stats = await this.storage.getIpThreatStats({
        ip: normalized.ip,
        since: thresholdWindowStart
      });
      const clientIds = new Set([...(stats.clientIds || []), client.id]);
      const occurrenceCount = (stats.occurrenceCount || 0) + 1;
      const distinctClientCount = clientIds.size;
      const globalThreat =
        Boolean(existing?.manuallyBlocked) ||
        distinctClientCount >= this.globalThreatMinDistinctClients;
      const updatedAt = nowIso();

      blacklist = await this.storage.saveBlacklistEntry({
        ip: normalized.ip,
        status: existing?.manuallyBlocked
          ? "manual_global"
          : globalThreat
            ? "global"
            : "observed",
        occurrenceCount,
        distinctClientCount,
        clientIds: [...clientIds],
        firstSeenAt: existing?.firstSeenAt || normalized.matchedAt,
        lastSeenAt: normalized.matchedAt,
        lastReportSource: normalized.source,
        lastReason: buildReason(normalized),
        globalThreat,
        manuallyBlocked: existing?.manuallyBlocked || false,
        manuallyBlockedBy: existing?.manuallyBlockedBy || null,
        manuallyBlockedAt: existing?.manuallyBlockedAt || null,
        updatedAt
      });
    }

    const story = await this.storyService.generate({
      client,
      report: normalized,
      blacklist
    });

    const threatEvent = await this.storage.createThreatEvent({
      clientId: client.id,
      clientName: client.name,
      source: normalized.source,
      ip: normalized.ip,
      statusCode: normalized.statusCode,
      rawLog: normalized.rawLine,
      matchedAt: normalized.matchedAt,
      story,
      isGlobalThreat: blacklist?.globalThreat || false,
      metadata: {
        ...normalized.metadata,
        plan: client.plan,
        accountCode: client.accountCode
      }
    });

    const notifications = this.notifier
      ? await this.notifier.notifyThreatAlert({
          clientRecord: client,
          threatEvent,
          blacklist
        })
      : [];

    return {
      client: {
        id: client.id,
        name: client.name,
        plan: client.plan
      },
      blacklist,
      threatEvent,
      notifications
    };
  }

  async getGlobalBlacklistUpdates({ apiKey, since, limit }) {
    const client = await this.authenticateAgent(apiKey);

    if (!client.features.localProtection) {
      return {
        scope: "none",
        updates: []
      };
    }

    const updates = await this.storage.listProtectionFeed({
      clientRecord: client,
      since,
      limit,
      windowStart: shiftIso(nowIso(), this.globalThreatWindowHours)
    });

    return {
      scope: client.features.sharedBlacklist ? "guardian_global" : "knight_local",
      updates
    };
  }

  async listGlobalBlacklist({ limit, globalOnly, since, minDistinctClients }) {
    return this.storage.listGlobalBlacklist({
      limit,
      globalOnly,
      since,
      minDistinctClients
    });
  }

  async listThreatEvents({ limit, since, source }) {
    return this.storage.listThreatEvents({
      limit,
      since,
      source
    });
  }

  async listClients({ limit }) {
    return this.storage.listClients({
      limit
    });
  }

  async getDashboardSummary({ windowHours = 24 }) {
    const since = shiftIso(nowIso(), windowHours);
    const [clients, recentEvents, blacklist] = await Promise.all([
      this.listClients({ limit: 500 }),
      this.listThreatEvents({ limit: 500, since }),
      this.listGlobalBlacklist({
        limit: 500,
        globalOnly: false,
        since,
        minDistinctClients: 0
      })
    ]);

    const enabledClients = clients.filter((client) => client.enabled);
    const ipEvents = recentEvents.filter((event) => event.ip);
    const systemAlerts = recentEvents.filter((event) => !event.ip);
    const criticalAlerts = recentEvents.filter((event) => event.metadata?.severity === "critical");

    return {
      generatedAt: nowIso(),
      windowHours,
      totals: {
        clients: clients.length,
        enabledClients: enabledClients.length,
        threatEvents: recentEvents.length,
        ipEvents: ipEvents.length,
        systemAlerts: systemAlerts.length,
        criticalAlerts: criticalAlerts.length,
        globalThreats: blacklist.filter((entry) => entry.globalThreat).length
      },
      planDistribution: sortCounts(summarizeCounts(enabledClients.map((client) => client.plan))),
      sourceDistribution: sortCounts(summarizeCounts(recentEvents.map((event) => event.source))),
      severityDistribution: sortCounts(
        summarizeCounts(recentEvents.map((event) => event.metadata?.severity || "info"))
      ),
      newestThreats: recentEvents.slice(0, 8).map((event) => ({
        id: event.id,
        source: event.source,
        ip: event.ip,
        clientName: event.clientName,
        matchedAt: event.matchedAt,
        severity: event.metadata?.severity || "info",
        eventCategory: event.metadata?.eventCategory || event.source
      })),
      newestGlobalThreats: blacklist
        .filter((entry) => entry.globalThreat)
        .slice(0, 8)
        .map((entry) => ({
          ip: entry.ip,
          distinctClientCount: entry.distinctClientCount,
          lastReason: entry.lastReason,
          updatedAt: entry.updatedAt,
          status: entry.status
        }))
    };
  }

  async promoteIpToGlobal({ ip, threatId, actor, reason }) {
    if (!ip || !isIP(ip)) {
      throw httpError(400, "A valid IP address is required");
    }

    const existing = await this.storage.getBlacklistByIp(ip);
    const updatedAt = nowIso();

    const blacklist = await this.storage.saveBlacklistEntry({
      ip,
      status: "manual_global",
      occurrenceCount: existing?.occurrenceCount || 1,
      distinctClientCount: existing?.distinctClientCount || 1,
      clientIds: existing?.clientIds || [],
      firstSeenAt: existing?.firstSeenAt || updatedAt,
      lastSeenAt: existing?.lastSeenAt || updatedAt,
      lastReportSource: existing?.lastReportSource || "manual",
      lastReason: reason || existing?.lastReason || "Manually blocked globally",
      globalThreat: true,
      manuallyBlocked: true,
      manuallyBlockedBy: actor,
      manuallyBlockedAt: updatedAt,
      updatedAt
    });

    console.log(`[manager] promoted ${ip} to global blacklist via ${actor} (${threatId || "n/a"})`);
    return blacklist;
  }
}
