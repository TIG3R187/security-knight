import { randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { getPlanFeatures, normalizePlan } from "./plans.js";

function nowIso() {
  return new Date().toISOString();
}

function buildSecret(prefix) {
  return `${prefix}${randomBytes(18).toString("hex")}`;
}

function buildAccountCode(name) {
  const slug = String(name || "customer")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 18);

  return `acct_${slug || "customer"}_${randomBytes(4).toString("hex")}`;
}

function parseFallbackClients(rawClients) {
  if (!rawClients) {
    return [
      {
        id: "11111111-1111-1111-1111-111111111111",
        name: "Knight Demo",
        apiKey: "sk-dev-key",
        discordChannelId: "",
        telegramChatId: "",
        plan: "guardian",
        accountCode: "demo-account",
        enabled: true
      }
    ];
  }

  return JSON.parse(rawClients);
}

function getAccountKey(record) {
  return record.accountCode || record.account_code || record.id;
}

function normalizeClientRecord(record, activeServerCount = 1) {
  const plan = normalizePlan(record.plan);
  const enabled = record.enabled !== false;
  const accountCode = record.accountCode || record.account_code || null;

  return {
    id: record.id,
    name: record.name,
    apiKey: record.apiKey || record.api_key,
    discordChannelId: record.discordChannelId || record.discord_channel_id || "",
    telegramChatId: record.telegramChatId || record.telegram_chat_id || "",
    plan,
    features: getPlanFeatures(plan),
    accountCode,
    accountKey: getAccountKey({ ...record, accountCode }),
    enabled,
    lastSeenAt: record.lastSeenAt || record.last_seen_at || null,
    activeServerCount
  };
}

function normalizeCustomerAccount(record, activeServerCount = 0) {
  const plan = normalizePlan(record.plan);

  return {
    id: record.id,
    accountCode: record.accountCode || record.account_code,
    companyName: record.companyName || record.company_name || record.name,
    contactEmail: record.contactEmail || record.contact_email || "",
    plan,
    features: getPlanFeatures(plan),
    discordChannelId: record.discordChannelId || record.discord_channel_id || "",
    telegramChatId: record.telegramChatId || record.telegram_chat_id || "",
    portalAccessToken: record.portalAccessToken || record.portal_access_token,
    billingStatus: record.billingStatus || record.billing_status || "manual_active",
    billingProvider: record.billingProvider || record.billing_provider || "manual",
    billingCustomerId: record.billingCustomerId || record.billing_customer_id || null,
    billingSubscriptionId: record.billingSubscriptionId || record.billing_subscription_id || null,
    createdAt: record.createdAt || record.created_at || nowIso(),
    updatedAt: record.updatedAt || record.updated_at || nowIso(),
    activeServerCount
  };
}

function normalizeBillingSession(record) {
  return {
    id: record.id,
    sessionToken: record.sessionToken || record.session_token,
    companyName: record.companyName || record.company_name || "",
    contactEmail: record.contactEmail || record.contact_email || "",
    requestedPlan: normalizePlan(record.requestedPlan || record.requested_plan),
    firstServerName: record.firstServerName || record.first_server_name || "",
    status: record.status || "pending",
    checkoutUrl: record.checkoutUrl || record.checkout_url || "",
    accountCode: record.accountCode || record.account_code || null,
    portalAccessToken: record.portalAccessToken || record.portal_access_token || null,
    lemonOrderId: record.lemonOrderId || record.lemon_order_id || null,
    lemonSubscriptionId: record.lemonSubscriptionId || record.lemon_subscription_id || null,
    lemonCustomerId: record.lemonCustomerId || record.lemon_customer_id || null,
    createdAt: record.createdAt || record.created_at || nowIso(),
    updatedAt: record.updatedAt || record.updated_at || nowIso()
  };
}

function mapThreatEvent(event) {
  return {
    id: event.id,
    clientId: event.client_id || event.clientId,
    clientName: event.client_name || event.clientName,
    source: event.source,
    ip: event.ip || null,
    statusCode: event.status_code ?? event.statusCode ?? null,
    rawLog: event.raw_log || event.rawLog,
    matchedAt: event.matched_at || event.matchedAt,
    story: event.story,
    isGlobalThreat: event.is_global_threat ?? event.isGlobalThreat ?? false,
    metadata: event.metadata || {},
    createdAt: event.created_at || event.createdAt
  };
}

function mapBlacklistEntry(entry) {
  return {
    ip: entry.ip,
    status: entry.status,
    occurrenceCount: entry.occurrence_count,
    distinctClientCount: entry.distinct_client_count,
    clientIds: entry.client_ids || [],
    firstSeenAt: entry.first_seen_at,
    lastSeenAt: entry.last_seen_at,
    lastReportSource: entry.last_report_source,
    lastReason: entry.last_reason,
    globalThreat: entry.global_threat,
    manuallyBlocked: entry.manually_blocked,
    manuallyBlockedBy: entry.manually_blocked_by,
    manuallyBlockedAt: entry.manually_blocked_at,
    updatedAt: entry.updated_at,
    scope: entry.global_threat ? "global" : "observed"
  };
}

function mapCustomerAccount(entry, activeServerCount = 0) {
  return normalizeCustomerAccount(
    {
      id: entry.id,
      account_code: entry.account_code,
      company_name: entry.company_name,
      contact_email: entry.contact_email,
      plan: entry.plan,
      discord_channel_id: entry.discord_channel_id,
      telegram_chat_id: entry.telegram_chat_id,
      portal_access_token: entry.portal_access_token,
      billing_status: entry.billing_status,
      billing_provider: entry.billing_provider,
      billing_customer_id: entry.billing_customer_id,
      billing_subscription_id: entry.billing_subscription_id,
      created_at: entry.created_at,
      updated_at: entry.updated_at
    },
    activeServerCount
  );
}

function mapBillingSession(entry) {
  return normalizeBillingSession({
    id: entry.id,
    session_token: entry.session_token,
    company_name: entry.company_name,
    contact_email: entry.contact_email,
    requested_plan: entry.requested_plan,
    first_server_name: entry.first_server_name,
    status: entry.status,
    checkout_url: entry.checkout_url,
    account_code: entry.account_code,
    portal_access_token: entry.portal_access_token,
    lemon_order_id: entry.lemon_order_id,
    lemon_subscription_id: entry.lemon_subscription_id,
    lemon_customer_id: entry.lemon_customer_id,
    created_at: entry.created_at,
    updated_at: entry.updated_at
  });
}

function summarizeProtectionEvents(events) {
  const grouped = new Map();

  for (const event of events) {
    if (!event.ip) {
      continue;
    }

    const current = grouped.get(event.ip) || {
      ip: event.ip,
      status: "account_local",
      occurrenceCount: 0,
      distinctClientCount: 0,
      clientIds: new Set(),
      firstSeenAt: event.matchedAt,
      lastSeenAt: event.matchedAt,
      lastReportSource: event.source,
      lastReason: event.metadata?.eventCategory || event.source,
      globalThreat: false,
      manuallyBlocked: false,
      manuallyBlockedBy: null,
      manuallyBlockedAt: null,
      updatedAt: event.matchedAt,
      scope: "account"
    };

    current.occurrenceCount += 1;
    current.clientIds.add(event.clientId);
    current.distinctClientCount = current.clientIds.size;

    if (event.matchedAt < current.firstSeenAt) {
      current.firstSeenAt = event.matchedAt;
    }

    if (event.matchedAt >= current.lastSeenAt) {
      current.lastSeenAt = event.matchedAt;
      current.lastReportSource = event.source;
      current.lastReason = event.metadata?.eventCategory || event.source;
      current.updatedAt = event.matchedAt;
    }

    grouped.set(event.ip, current);
  }

  return [...grouped.values()].map((entry) => ({
    ...entry,
    clientIds: [...entry.clientIds]
  }));
}

function mergeProtectionEntries(entries, limit) {
  const byIp = new Map();

  for (const entry of entries) {
    const existing = byIp.get(entry.ip);

    if (!existing) {
      byIp.set(entry.ip, entry);
      continue;
    }

    const globalThreat = existing.globalThreat || entry.globalThreat;
    const manuallyBlocked = existing.manuallyBlocked || entry.manuallyBlocked;
    const prefersIncoming = entry.updatedAt >= existing.updatedAt;
    const primary = prefersIncoming ? entry : existing;
    const secondary = prefersIncoming ? existing : entry;

    byIp.set(entry.ip, {
      ...secondary,
      ...primary,
      globalThreat,
      manuallyBlocked,
      status: manuallyBlocked ? "manual_global" : globalThreat ? "global" : primary.status,
      scope: globalThreat ? "global" : primary.scope,
      occurrenceCount: Math.max(existing.occurrenceCount, entry.occurrenceCount),
      distinctClientCount: Math.max(existing.distinctClientCount, entry.distinctClientCount),
      clientIds: [...new Set([...(existing.clientIds || []), ...(entry.clientIds || [])])],
      updatedAt: prefersIncoming ? entry.updatedAt : existing.updatedAt,
      lastSeenAt: prefersIncoming ? entry.lastSeenAt : existing.lastSeenAt,
      manuallyBlockedBy: existing.manuallyBlockedBy || entry.manuallyBlockedBy,
      manuallyBlockedAt: existing.manuallyBlockedAt || entry.manuallyBlockedAt
    });
  }

  return [...byIp.values()]
    .sort((left, right) => left.updatedAt.localeCompare(right.updatedAt))
    .slice(-limit);
}

class MemoryStorage {
  constructor({ localClientsJson }) {
    this.clients = parseFallbackClients(localClientsJson);
    this.accounts = new Map();
    this.billingSessions = new Map();
    this.blacklist = new Map();
    this.events = [];
    this.cancellationFeedback = [];
    this.bootstrapAccounts();
  }

  bootstrapAccounts() {
    for (const client of this.clients) {
      const accountCode = client.accountCode || client.account_code || client.id;

      if (this.accounts.has(accountCode)) {
        continue;
      }

      this.accounts.set(accountCode, {
        id: `account-${accountCode}`,
        accountCode,
        companyName: client.name,
        contactEmail: `${accountCode}@local.security-knight`,
        plan: normalizePlan(client.plan),
        discordChannelId: client.discordChannelId || client.discord_channel_id || "",
        telegramChatId: client.telegramChatId || client.telegram_chat_id || "",
        portalAccessToken: buildSecret("sk_portal_"),
        billingStatus: "manual_active",
        billingProvider: "manual",
        billingCustomerId: null,
        billingSubscriptionId: null,
        createdAt: nowIso(),
        updatedAt: nowIso()
      });
    }
  }

  countActiveServers(accountKey) {
    return this.clients
      .map((client) => normalizeClientRecord(client))
      .filter((client) => client.enabled)
      .filter((client) => client.accountKey === accountKey).length;
  }

  getAccount(accountCode) {
    return this.accounts.get(accountCode) || null;
  }

  async touchClientActivity(clientId) {
    const client = this.clients.find((entry) => entry.id === clientId);

    if (!client) {
      return null;
    }

    const timestamp = nowIso();
    client.lastSeenAt = timestamp;
    return timestamp;
  }

  async getClientByApiKey(apiKey) {
    const client = this.clients.find((entry) => entry.apiKey === apiKey || entry.api_key === apiKey);

    if (!client) {
      return null;
    }

    const normalized = normalizeClientRecord(client);
    return normalizeClientRecord(client, this.countActiveServers(normalized.accountKey));
  }

  async getBlacklistByIp(ip) {
    return this.blacklist.get(ip) || null;
  }

  async saveBlacklistEntry(entry) {
    this.blacklist.set(entry.ip, entry);
    return entry;
  }

  async createThreatEvent(event) {
    const record = {
      id: randomUUID(),
      createdAt: nowIso(),
      ...event
    };

    this.events.push(record);
    return record;
  }

  async listThreatEvents({ limit = 50, since, source }) {
    return this.events
      .filter((event) => !since || event.matchedAt >= since)
      .filter((event) => !source || event.source === source)
      .sort((left, right) => right.matchedAt.localeCompare(left.matchedAt))
      .slice(0, limit);
  }

  async listClients({ limit = 100 }) {
    return this.clients
      .map((client) => normalizeClientRecord(client, this.countActiveServers(getAccountKey(client))))
      .sort((left, right) => left.name.localeCompare(right.name))
      .slice(0, limit);
  }

  async createCustomerAccount({ companyName, contactEmail, plan }) {
    const normalizedEmail = String(contactEmail || "").trim().toLowerCase();
    const duplicate = [...this.accounts.values()].find(
      (account) => account.contactEmail.toLowerCase() === normalizedEmail
    );

    if (duplicate) {
      const error = new Error("A customer account with this email already exists");
      error.code = "account_exists";
      error.statusCode = 409;
      throw error;
    }

    const account = {
      id: randomUUID(),
      accountCode: buildAccountCode(companyName),
      companyName,
      contactEmail: normalizedEmail,
      plan: normalizePlan(plan),
      discordChannelId: "",
      telegramChatId: "",
      portalAccessToken: buildSecret("sk_portal_"),
      billingStatus: "manual_active",
      billingProvider: "manual",
      billingCustomerId: null,
      billingSubscriptionId: null,
      createdAt: nowIso(),
      updatedAt: nowIso()
    };

    this.accounts.set(account.accountCode, account);
    return normalizeCustomerAccount(account, 0);
  }

  async getCustomerAccountByPortalAccessToken(portalAccessToken) {
    const account = [...this.accounts.values()].find(
      (entry) => entry.portalAccessToken === portalAccessToken
    );

    if (!account) {
      return null;
    }

    return normalizeCustomerAccount(account, this.countActiveServers(account.accountCode));
  }

  async getCustomerAccountByAccountCode(accountCode) {
    const account = this.getAccount(accountCode);
    return account
      ? normalizeCustomerAccount(account, this.countActiveServers(account.accountCode))
      : null;
  }

  async getCustomerAccountByContactEmail(contactEmail) {
    const normalizedEmail = String(contactEmail || "").trim().toLowerCase();
    const account = [...this.accounts.values()].find(
      (entry) => String(entry.contactEmail || "").toLowerCase() === normalizedEmail
    );

    if (!account) {
      return null;
    }

    return normalizeCustomerAccount(account, this.countActiveServers(account.accountCode));
  }

  async updateCustomerAccountSettings({ accountCode, companyName, contactEmail, discordChannelId, telegramChatId }) {
    const account = this.getAccount(accountCode);

    if (!account) {
      return null;
    }

    if (companyName !== undefined) {
      account.companyName = companyName;
    }

    if (contactEmail !== undefined) {
      account.contactEmail = String(contactEmail || "").trim().toLowerCase();
    }

    if (discordChannelId !== undefined) {
      account.discordChannelId = discordChannelId || "";
    }

    if (telegramChatId !== undefined) {
      account.telegramChatId = telegramChatId || "";
    }

    account.updatedAt = nowIso();

    for (const client of this.clients) {
      if ((client.accountCode || client.account_code || client.id) !== accountCode) {
        continue;
      }

      if (discordChannelId !== undefined) {
        client.discordChannelId = account.discordChannelId;
      }

      if (telegramChatId !== undefined) {
        client.telegramChatId = account.telegramChatId;
      }
    }

    return normalizeCustomerAccount(account, this.countActiveServers(accountCode));
  }

  async listAccountClients({ accountCode, limit = 100 }) {
    return this.clients
      .filter((client) => (client.accountCode || client.account_code || client.id) === accountCode)
      .map((client) => normalizeClientRecord(client, this.countActiveServers(accountCode)))
      .sort((left, right) => left.name.localeCompare(right.name))
      .slice(0, limit);
  }

  async createClientForAccount({ accountCode, name }) {
    const account = this.getAccount(accountCode);

    if (!account) {
      return null;
    }

    const client = {
      id: randomUUID(),
      name,
      apiKey: buildSecret("sk_live_"),
      discordChannelId: account.discordChannelId,
      telegramChatId: account.telegramChatId,
      plan: account.plan,
      accountCode,
      enabled: true,
      lastSeenAt: null
    };

    this.clients.push(client);
    return normalizeClientRecord(client, this.countActiveServers(accountCode));
  }

  async deleteClientForAccount({ accountCode, clientId }) {
    const index = this.clients.findIndex(
      (client) =>
        client.id === clientId &&
        (client.accountCode || client.account_code || client.id) === accountCode
    );

    if (index === -1) {
      return null;
    }

    const [removed] = this.clients.splice(index, 1);
    this.events = this.events.filter(
      (event) => (event.clientId || event.client_id) !== removed.id
    );

    return normalizeClientRecord(removed, this.countActiveServers(accountCode));
  }

  async deleteCustomerAccount({ accountCode }) {
    const account = this.getAccount(accountCode);

    if (!account) {
      return null;
    }

    const clientIds = this.clients
      .filter((client) => (client.accountCode || client.account_code || client.id) === accountCode)
      .map((client) => client.id);

    this.clients = this.clients.filter(
      (client) => (client.accountCode || client.account_code || client.id) !== accountCode
    );
    this.events = this.events.filter(
      (event) => !clientIds.includes(event.clientId || event.client_id)
    );

    for (const [token, session] of this.billingSessions.entries()) {
      if (
        session.accountCode === accountCode ||
        String(session.contactEmail || "").toLowerCase() ===
          String(account.contactEmail || "").toLowerCase()
      ) {
        this.billingSessions.delete(token);
      }
    }

    this.accounts.delete(accountCode);
    return normalizeCustomerAccount(account, 0);
  }

  async cancelCustomerAccount({ accountCode, contactEmail, plan, reducedNoise, recommend }) {
    const account = this.getAccount(accountCode);

    if (!account) {
      return null;
    }

    const timestamp = nowIso();
    account.billingStatus = "canceled";
    account.updatedAt = timestamp;

    for (const client of this.clients) {
      const clientAccount = client.accountCode || client.account_code || client.id;
      if (clientAccount === accountCode) {
        client.enabled = false;
      }
    }

    this.cancellationFeedback.unshift({
      id: randomUUID(),
      accountCode,
      contactEmail: contactEmail || account.contactEmail || "",
      plan: normalizePlan(plan || account.plan),
      reducedNoise: reducedNoise ?? null,
      recommend: recommend ?? null,
      createdAt: timestamp
    });

    return normalizeCustomerAccount(account, this.countActiveServers(accountCode));
  }

  async listCancellationFeedback({ limit = 50 }) {
    return this.cancellationFeedback.slice(0, limit);
  }

  async createBillingSession({ companyName, contactEmail, requestedPlan, firstServerName }) {
    const session = normalizeBillingSession({
      id: randomUUID(),
      sessionToken: buildSecret("sk_checkout_"),
      companyName,
      contactEmail: String(contactEmail || "").trim().toLowerCase(),
      requestedPlan,
      firstServerName,
      status: "pending",
      checkoutUrl: "",
      accountCode: null,
      portalAccessToken: null,
      lemonOrderId: null,
      lemonSubscriptionId: null,
      lemonCustomerId: null,
      createdAt: nowIso(),
      updatedAt: nowIso()
    });

    this.billingSessions.set(session.sessionToken, session);
    return session;
  }

  async getBillingSessionByToken(sessionToken) {
    const session = this.billingSessions.get(sessionToken);
    return session ? normalizeBillingSession(session) : null;
  }

  async setBillingSessionCheckoutUrl({ sessionToken, checkoutUrl }) {
    const session = this.billingSessions.get(sessionToken);

    if (!session) {
      return null;
    }

    session.checkoutUrl = checkoutUrl;
    session.status = "checkout_created";
    session.updatedAt = nowIso();
    return normalizeBillingSession(session);
  }

  async activateCustomerBillingSession({
    sessionToken,
    lemonOrderId,
    lemonSubscriptionId,
    lemonCustomerId
  }) {
    const session = this.billingSessions.get(sessionToken);

    if (!session) {
      return null;
    }

    if (session.status === "activated" && session.accountCode && session.portalAccessToken) {
      return {
        session: normalizeBillingSession(session),
        account: await this.getCustomerAccountByAccountCode(session.accountCode)
      };
    }

    const normalizedEmail = String(session.contactEmail || "").trim().toLowerCase();
    const existingAccount = [...this.accounts.values()].find(
      (entry) => String(entry.contactEmail || "").toLowerCase() === normalizedEmail
    );
    const now = nowIso();
    let account = existingAccount;

    if (!account) {
      account = {
        id: randomUUID(),
        accountCode: buildAccountCode(session.companyName),
        companyName: session.companyName,
        contactEmail: normalizedEmail,
        plan: normalizePlan(session.requestedPlan),
        discordChannelId: "",
        telegramChatId: "",
        portalAccessToken: buildSecret("sk_portal_"),
        billingStatus: "paid_active",
        billingProvider: "lemon_squeezy",
        billingCustomerId: lemonCustomerId || null,
        billingSubscriptionId: lemonSubscriptionId || null,
        createdAt: now,
        updatedAt: now
      };
      this.accounts.set(account.accountCode, account);
    } else {
      account.plan = normalizePlan(session.requestedPlan);
      account.billingStatus = "paid_active";
      account.billingProvider = "lemon_squeezy";
      account.billingCustomerId = lemonCustomerId || account.billingCustomerId || null;
      account.billingSubscriptionId =
        lemonSubscriptionId || account.billingSubscriptionId || null;
      account.updatedAt = now;

      for (const client of this.clients) {
        if ((client.accountCode || client.account_code || client.id) === account.accountCode) {
          client.plan = account.plan;
        }
      }
    }

    const existingServers = this.clients.filter(
      (client) => (client.accountCode || client.account_code || client.id) === account.accountCode
    );

    if (!existingServers.length && session.firstServerName) {
      this.clients.push({
        id: randomUUID(),
        name: session.firstServerName,
        apiKey: buildSecret("sk_live_"),
        discordChannelId: account.discordChannelId,
        telegramChatId: account.telegramChatId,
        plan: account.plan,
        accountCode: account.accountCode,
        enabled: true,
        lastSeenAt: null
      });
    }

    session.status = "activated";
    session.accountCode = account.accountCode;
    session.portalAccessToken = account.portalAccessToken;
    session.lemonOrderId = lemonOrderId || session.lemonOrderId || null;
    session.lemonSubscriptionId = lemonSubscriptionId || session.lemonSubscriptionId || null;
    session.lemonCustomerId = lemonCustomerId || session.lemonCustomerId || null;
    session.updatedAt = now;

    return {
      session: normalizeBillingSession(session),
      account: normalizeCustomerAccount(account, this.countActiveServers(account.accountCode))
    };
  }

  async listAccountThreatEvents({ accountCode, limit = 50, since }) {
    const clientIds = new Set(
      this.clients
        .filter((client) => (client.accountCode || client.account_code || client.id) === accountCode)
        .map((client) => client.id)
    );

    return this.events
      .filter((event) => clientIds.has(event.clientId))
      .filter((event) => !since || event.matchedAt >= since)
      .sort((left, right) => right.matchedAt.localeCompare(left.matchedAt))
      .slice(0, limit);
  }

  async getIpThreatStats({ ip, since }) {
    const relevantEvents = this.events.filter((event) => event.ip === ip && (!since || event.matchedAt >= since));
    const clientIds = new Set(relevantEvents.map((event) => event.clientId));

    return {
      occurrenceCount: relevantEvents.length,
      clientIds: [...clientIds]
    };
  }

  async listGlobalBlacklistUpdates({ since, limit }) {
    return [...this.blacklist.values()]
      .filter((entry) => entry.globalThreat)
      .filter((entry) => !since || entry.updatedAt > since)
      .sort((left, right) => left.updatedAt.localeCompare(right.updatedAt))
      .slice(-limit);
  }

  async listAccountProtectionUpdates({ clientRecord, since, limit, windowStart }) {
    const relevantClientIds = new Set(
      this.clients
        .map((client) => normalizeClientRecord(client))
        .filter((client) => client.enabled)
        .filter((client) => client.accountKey === clientRecord.accountKey)
        .map((client) => client.id)
    );

    const entries = summarizeProtectionEvents(
      this.events
        .filter((event) => relevantClientIds.has(event.clientId))
        .filter((event) => event.ip)
        .filter((event) => !windowStart || event.matchedAt >= windowStart)
    ).filter((entry) => !since || entry.updatedAt > since);

    return entries
      .sort((left, right) => left.updatedAt.localeCompare(right.updatedAt))
      .slice(-limit);
  }

  async listProtectionFeed({ clientRecord, since, limit, windowStart }) {
    const entries = [];

    if (clientRecord.features.localProtection) {
      entries.push(
        ...(await this.listAccountProtectionUpdates({
          clientRecord,
          since,
          limit,
          windowStart
        }))
      );
    }

    if (clientRecord.features.sharedBlacklist) {
      entries.push(...(await this.listGlobalBlacklistUpdates({ since, limit })));
    }

    return mergeProtectionEntries(entries, limit);
  }

  async listGlobalBlacklist({ limit, globalOnly, since, minDistinctClients = 0 }) {
    return [...this.blacklist.values()]
      .filter((entry) => !globalOnly || entry.globalThreat)
      .filter((entry) => !since || entry.updatedAt >= since)
      .filter((entry) => entry.distinctClientCount >= minDistinctClients)
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
      .slice(0, limit);
  }
}

class SupabaseStorage {
  constructor({ url, serviceRoleKey }) {
    this.client = createClient(url, serviceRoleKey, {
      auth: {
        persistSession: false
      }
    });
  }

  async countActiveServers(accountCode) {
    if (!accountCode) {
      return 1;
    }

    const { count, error } = await this.client
      .from("clients")
      .select("id", { count: "exact", head: true })
      .eq("enabled", true)
      .eq("account_code", accountCode);

    if (error) {
      throw error;
    }

    return count || 0;
  }

  async touchClientActivity(clientId) {
    const timestamp = nowIso();
    const { error } = await this.client
      .from("clients")
      .update({
        last_seen_at: timestamp,
        updated_at: timestamp
      })
      .eq("id", clientId);

    if (error) {
      throw error;
    }

    return timestamp;
  }

  async getClientByApiKey(apiKey) {
    const { data, error } = await this.client
      .from("clients")
      .select("id, name, api_key, discord_channel_id, telegram_chat_id, plan, account_code, enabled, last_seen_at")
      .eq("api_key", apiKey)
      .maybeSingle();

    if (error) {
      throw error;
    }

    if (!data) {
      return null;
    }

    const activeServerCount = await this.countActiveServers(data.account_code || null);

    return normalizeClientRecord(
      {
        id: data.id,
        name: data.name,
        apiKey: data.api_key,
        discordChannelId: data.discord_channel_id || "",
        telegramChatId: data.telegram_chat_id || "",
        plan: data.plan,
        accountCode: data.account_code || null,
        enabled: data.enabled,
        lastSeenAt: data.last_seen_at || null
      },
      activeServerCount
    );
  }

  async getBlacklistByIp(ip) {
    const { data, error } = await this.client
      .from("global_blacklist")
      .select("*")
      .eq("ip", ip)
      .maybeSingle();

    if (error) {
      throw error;
    }

    return data ? mapBlacklistEntry(data) : null;
  }

  async saveBlacklistEntry(entry) {
    const payload = {
      ip: entry.ip,
      status: entry.status,
      occurrence_count: entry.occurrenceCount,
      distinct_client_count: entry.distinctClientCount,
      client_ids: entry.clientIds,
      first_seen_at: entry.firstSeenAt,
      last_seen_at: entry.lastSeenAt,
      last_report_source: entry.lastReportSource,
      last_reason: entry.lastReason,
      global_threat: entry.globalThreat,
      manually_blocked: entry.manuallyBlocked,
      manually_blocked_by: entry.manuallyBlockedBy,
      manually_blocked_at: entry.manuallyBlockedAt,
      updated_at: entry.updatedAt
    };

    const { error } = await this.client.from("global_blacklist").upsert(payload, {
      onConflict: "ip"
    });

    if (error) {
      throw error;
    }

    return entry;
  }

  async createThreatEvent(event) {
    const payload = {
      client_id: event.clientId,
      client_name: event.clientName,
      source: event.source,
      ip: event.ip,
      status_code: event.statusCode,
      raw_log: event.rawLog,
      matched_at: event.matchedAt,
      story: event.story,
      is_global_threat: event.isGlobalThreat,
      metadata: event.metadata
    };

    const { data, error } = await this.client
      .from("threat_events")
      .insert(payload)
      .select("id, created_at")
      .single();

    if (error) {
      throw error;
    }

    return {
      id: data.id,
      createdAt: data.created_at,
      ...event
    };
  }

  async listThreatEvents({ limit = 50, since, source }) {
    let query = this.client
      .from("threat_events")
      .select("*")
      .order("matched_at", { ascending: false })
      .limit(limit);

    if (since) {
      query = query.gte("matched_at", since);
    }

    if (source) {
      query = query.eq("source", source);
    }

    const { data, error } = await query;

    if (error) {
      throw error;
    }

    return (data || []).map(mapThreatEvent);
  }

  async listClients({ limit = 100 }) {
    const { data, error } = await this.client
      .from("clients")
      .select("id, name, api_key, discord_channel_id, telegram_chat_id, plan, account_code, enabled, last_seen_at")
      .order("name", { ascending: true })
      .limit(limit);

    if (error) {
      throw error;
    }

    const rows = data || [];
    const counts = new Map();

    for (const row of rows) {
      const key = row.account_code || row.id;
      const current = counts.get(key) || 0;

      if (row.enabled !== false) {
        counts.set(key, current + 1);
      } else {
        counts.set(key, current);
      }
    }

    return rows.map((row) =>
      normalizeClientRecord(
        {
          id: row.id,
          name: row.name,
          apiKey: row.api_key,
          discordChannelId: row.discord_channel_id || "",
          telegramChatId: row.telegram_chat_id || "",
          plan: row.plan,
          accountCode: row.account_code || null,
          enabled: row.enabled,
          lastSeenAt: row.last_seen_at || null
        },
        counts.get(row.account_code || row.id) || 1
      )
    );
  }

  async createCustomerAccount({ companyName, contactEmail, plan }) {
    const payload = {
      account_code: buildAccountCode(companyName),
      company_name: companyName,
      contact_email: String(contactEmail || "").trim().toLowerCase(),
      plan: normalizePlan(plan),
      discord_channel_id: "",
      telegram_chat_id: "",
      portal_access_token: buildSecret("sk_portal_"),
      billing_status: "manual_active",
      billing_provider: "manual",
      billing_customer_id: null,
      billing_subscription_id: null
    };

    const { data, error } = await this.client
      .from("customer_accounts")
      .insert(payload)
      .select("*")
      .single();

    if (error) {
      throw error;
    }

    return mapCustomerAccount(data, 0);
  }

  async getCustomerAccountByPortalAccessToken(portalAccessToken) {
    const { data, error } = await this.client
      .from("customer_accounts")
      .select("*")
      .eq("portal_access_token", portalAccessToken)
      .maybeSingle();

    if (error) {
      throw error;
    }

    if (!data) {
      return null;
    }

    return mapCustomerAccount(data, await this.countActiveServers(data.account_code));
  }

  async getCustomerAccountByAccountCode(accountCode) {
    const { data, error } = await this.client
      .from("customer_accounts")
      .select("*")
      .eq("account_code", accountCode)
      .maybeSingle();

    if (error) {
      throw error;
    }

    if (!data) {
      return null;
    }

    return mapCustomerAccount(data, await this.countActiveServers(data.account_code));
  }

  async getCustomerAccountByContactEmail(contactEmail) {
    const { data, error } = await this.client
      .from("customer_accounts")
      .select("*")
      .eq("contact_email", String(contactEmail || "").trim().toLowerCase())
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      throw error;
    }

    if (!data) {
      return null;
    }

    return mapCustomerAccount(data, await this.countActiveServers(data.account_code));
  }

  async updateCustomerAccountSettings({
    accountCode,
    companyName,
    contactEmail,
    discordChannelId,
    telegramChatId
  }) {
    const payload = {};

    if (companyName !== undefined) {
      payload.company_name = companyName;
    }

    if (contactEmail !== undefined) {
      payload.contact_email = String(contactEmail || "").trim().toLowerCase();
    }

    if (discordChannelId !== undefined) {
      payload.discord_channel_id = discordChannelId || null;
    }

    if (telegramChatId !== undefined) {
      payload.telegram_chat_id = telegramChatId || null;
    }

    if (Object.keys(payload).length) {
      payload.updated_at = nowIso();

      const { error } = await this.client
        .from("customer_accounts")
        .update(payload)
        .eq("account_code", accountCode);

      if (error) {
        throw error;
      }
    }

    const clientDestinationPayload = {};

    if (discordChannelId !== undefined) {
      clientDestinationPayload.discord_channel_id = discordChannelId || null;
    }

    if (telegramChatId !== undefined) {
      clientDestinationPayload.telegram_chat_id = telegramChatId || null;
    }

    if (Object.keys(clientDestinationPayload).length) {
      const { error } = await this.client
        .from("clients")
        .update({
          ...clientDestinationPayload,
          updated_at: nowIso()
        })
        .eq("account_code", accountCode);

      if (error) {
        throw error;
      }
    }

    return this.getCustomerAccountByAccountCode(accountCode);
  }

  async listAccountClients({ accountCode, limit = 100 }) {
    const { data, error } = await this.client
      .from("clients")
      .select("id, name, api_key, discord_channel_id, telegram_chat_id, plan, account_code, enabled, last_seen_at")
      .eq("account_code", accountCode)
      .order("name", { ascending: true })
      .limit(limit);

    if (error) {
      throw error;
    }

    const activeServerCount = await this.countActiveServers(accountCode);

    return (data || []).map((row) =>
      normalizeClientRecord(
        {
          id: row.id,
          name: row.name,
          apiKey: row.api_key,
          discordChannelId: row.discord_channel_id || "",
          telegramChatId: row.telegram_chat_id || "",
          plan: row.plan,
          accountCode: row.account_code || null,
          enabled: row.enabled,
          lastSeenAt: row.last_seen_at || null
        },
        activeServerCount
      )
    );
  }

  async createClientForAccount({ accountCode, name }) {
    const account = await this.getCustomerAccountByAccountCode(accountCode);

    if (!account) {
      return null;
    }

    const payload = {
      name,
      api_key: buildSecret("sk_live_"),
      discord_channel_id: account.discordChannelId || null,
      telegram_chat_id: account.telegramChatId || null,
      plan: account.plan,
      account_code: accountCode,
      enabled: true
    };

    const { data, error } = await this.client
      .from("clients")
      .insert(payload)
      .select("id, name, api_key, discord_channel_id, telegram_chat_id, plan, account_code, enabled, last_seen_at")
      .single();

    if (error) {
      throw error;
    }

    const activeServerCount = await this.countActiveServers(accountCode);

    return normalizeClientRecord(
      {
        id: data.id,
        name: data.name,
        apiKey: data.api_key,
        discordChannelId: data.discord_channel_id || "",
        telegramChatId: data.telegram_chat_id || "",
        plan: data.plan,
        accountCode: data.account_code || null,
        enabled: data.enabled,
        lastSeenAt: data.last_seen_at || null
      },
      activeServerCount
    );
  }

  async deleteClientForAccount({ accountCode, clientId }) {
    const existingClients = await this.listAccountClients({
      accountCode,
      limit: 1000
    });
    const target = existingClients.find((client) => client.id === clientId);

    if (!target) {
      return null;
    }

    const { error } = await this.client
      .from("clients")
      .delete()
      .eq("account_code", accountCode)
      .eq("id", clientId);

    if (error) {
      throw error;
    }

    return target;
  }

  async deleteCustomerAccount({ accountCode }) {
    const account = await this.getCustomerAccountByAccountCode(accountCode);

    if (!account) {
      return null;
    }

    const { error: clientsError } = await this.client
      .from("clients")
      .delete()
      .eq("account_code", accountCode);

    if (clientsError) {
      throw clientsError;
    }

    const { error: billingError } = await this.client
      .from("billing_sessions")
      .delete()
      .eq("account_code", accountCode);

    if (billingError) {
      throw billingError;
    }

    const { error: accountError } = await this.client
      .from("customer_accounts")
      .delete()
      .eq("account_code", accountCode);

    if (accountError) {
      throw accountError;
    }

    return account;
  }

  async cancelCustomerAccount({ accountCode, contactEmail, plan, reducedNoise, recommend }) {
    const account = await this.getCustomerAccountByAccountCode(accountCode);

    if (!account) {
      return null;
    }

    const { error: accountError } = await this.client
      .from("customer_accounts")
      .update({
        billing_status: "canceled",
        updated_at: nowIso()
      })
      .eq("account_code", accountCode);

    if (accountError) {
      throw accountError;
    }

    const { error: clientError } = await this.client
      .from("clients")
      .update({ enabled: false, updated_at: nowIso() })
      .eq("account_code", accountCode);

    if (clientError) {
      throw clientError;
    }

    const { error: feedbackError } = await this.client.from("cancellation_feedback").insert({
      account_code: accountCode,
      contact_email: contactEmail || account.contactEmail || null,
      plan: normalizePlan(plan || account.plan),
      reduced_noise: typeof reducedNoise === "boolean" ? reducedNoise : null,
      would_recommend: typeof recommend === "boolean" ? recommend : null
    });

    if (feedbackError) {
      throw feedbackError;
    }

    return await this.getCustomerAccountByAccountCode(accountCode);
  }

  async listCancellationFeedback({ limit = 50 }) {
    const { data, error } = await this.client
      .from("cancellation_feedback")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) {
      throw error;
    }

    return (data || []).map((row) => ({
      id: row.id,
      accountCode: row.account_code,
      contactEmail: row.contact_email || "",
      plan: row.plan || "",
      reducedNoise: row.reduced_noise,
      recommend: row.would_recommend,
      createdAt: row.created_at
    }));
  }

  async createBillingSession({ companyName, contactEmail, requestedPlan, firstServerName }) {
    const payload = {
      session_token: buildSecret("sk_checkout_"),
      company_name: companyName,
      contact_email: String(contactEmail || "").trim().toLowerCase(),
      requested_plan: normalizePlan(requestedPlan),
      first_server_name: String(firstServerName || "").trim(),
      status: "pending"
    };

    const { data, error } = await this.client
      .from("billing_sessions")
      .insert(payload)
      .select("*")
      .single();

    if (error) {
      throw error;
    }

    return mapBillingSession(data);
  }

  async getBillingSessionByToken(sessionToken) {
    const { data, error } = await this.client
      .from("billing_sessions")
      .select("*")
      .eq("session_token", sessionToken)
      .maybeSingle();

    if (error) {
      throw error;
    }

    return data ? mapBillingSession(data) : null;
  }

  async setBillingSessionCheckoutUrl({ sessionToken, checkoutUrl }) {
    const { error } = await this.client
      .from("billing_sessions")
      .update({
        checkout_url: checkoutUrl,
        status: "checkout_created",
        updated_at: nowIso()
      })
      .eq("session_token", sessionToken);

    if (error) {
      throw error;
    }

    return this.getBillingSessionByToken(sessionToken);
  }

  async activateCustomerBillingSession({
    sessionToken,
    lemonOrderId,
    lemonSubscriptionId,
    lemonCustomerId
  }) {
    const session = await this.getBillingSessionByToken(sessionToken);

    if (!session) {
      return null;
    }

    if (session.status === "activated" && session.accountCode && session.portalAccessToken) {
      return {
        session,
        account: await this.getCustomerAccountByAccountCode(session.accountCode)
      };
    }

    const timestamp = nowIso();
    const normalizedEmail = String(session.contactEmail || "").trim().toLowerCase();
    let account = await this.getCustomerAccountByContactEmail(normalizedEmail);

    if (!account) {
      const payload = {
        account_code: buildAccountCode(session.companyName),
        company_name: session.companyName,
        contact_email: normalizedEmail,
        plan: normalizePlan(session.requestedPlan),
        discord_channel_id: "",
        telegram_chat_id: "",
        portal_access_token: buildSecret("sk_portal_"),
        billing_status: "paid_active",
        billing_provider: "lemon_squeezy",
        billing_customer_id: lemonCustomerId || null,
        billing_subscription_id: lemonSubscriptionId || null,
        updated_at: timestamp
      };

      const { data, error } = await this.client
        .from("customer_accounts")
        .insert(payload)
        .select("*")
        .single();

      if (error) {
        throw error;
      }

      account = mapCustomerAccount(data, 0);
    } else {
      const { error: accountError } = await this.client
        .from("customer_accounts")
        .update({
          plan: normalizePlan(session.requestedPlan),
          billing_status: "paid_active",
          billing_provider: "lemon_squeezy",
          billing_customer_id: lemonCustomerId || account.billingCustomerId || null,
          billing_subscription_id: lemonSubscriptionId || account.billingSubscriptionId || null,
          updated_at: timestamp
        })
        .eq("account_code", account.accountCode);

      if (accountError) {
        throw accountError;
      }

      const { error: clientError } = await this.client
        .from("clients")
        .update({
          plan: normalizePlan(session.requestedPlan),
          updated_at: timestamp
        })
        .eq("account_code", account.accountCode);

      if (clientError) {
        throw clientError;
      }

      account = await this.getCustomerAccountByAccountCode(account.accountCode);
    }

    const existingClients = await this.listAccountClients({
      accountCode: account.accountCode,
      limit: 1
    });

    if (!existingClients.length && session.firstServerName) {
      await this.createClientForAccount({
        accountCode: account.accountCode,
        name: session.firstServerName
      });
    }

    const { error: sessionError } = await this.client
      .from("billing_sessions")
      .update({
        status: "activated",
        account_code: account.accountCode,
        portal_access_token: account.portalAccessToken,
        lemon_order_id: lemonOrderId || session.lemonOrderId || null,
        lemon_subscription_id: lemonSubscriptionId || session.lemonSubscriptionId || null,
        lemon_customer_id: lemonCustomerId || session.lemonCustomerId || null,
        updated_at: timestamp
      })
      .eq("session_token", sessionToken);

    if (sessionError) {
      throw sessionError;
    }

    return {
      session: await this.getBillingSessionByToken(sessionToken),
      account: await this.getCustomerAccountByAccountCode(account.accountCode)
    };
  }

  async fetchAccountClientIds(accountCode) {
    const { data, error } = await this.client
      .from("clients")
      .select("id")
      .eq("account_code", accountCode);

    if (error) {
      throw error;
    }

    return (data || []).map((client) => client.id);
  }

  async listAccountThreatEvents({ accountCode, limit = 50, since }) {
    const clientIds = await this.fetchAccountClientIds(accountCode);

    if (!clientIds.length) {
      return [];
    }

    let query = this.client
      .from("threat_events")
      .select("*")
      .in("client_id", clientIds)
      .order("matched_at", { ascending: false })
      .limit(limit);

    if (since) {
      query = query.gte("matched_at", since);
    }

    const { data, error } = await query;

    if (error) {
      throw error;
    }

    return (data || []).map(mapThreatEvent);
  }

  async getIpThreatStats({ ip, since }) {
    let query = this.client
      .from("threat_events")
      .select("client_id, matched_at")
      .eq("ip", ip);

    if (since) {
      query = query.gte("matched_at", since);
    }

    const { data, error } = await query;

    if (error) {
      throw error;
    }

    const clientIds = new Set((data || []).map((event) => event.client_id));

    return {
      occurrenceCount: (data || []).length,
      clientIds: [...clientIds]
    };
  }

  async listGlobalBlacklistUpdates({ since, limit }) {
    let query = this.client
      .from("global_blacklist")
      .select("*")
      .eq("global_threat", true)
      .order("updated_at", { ascending: true })
      .limit(limit);

    if (since) {
      query = query.gt("updated_at", since);
    }

    const { data, error } = await query;

    if (error) {
      throw error;
    }

    return (data || []).map(mapBlacklistEntry);
  }

  async listAccountProtectionUpdates({ clientRecord, since, limit, windowStart }) {
    const accountIds =
      clientRecord.accountCode
        ? await this.fetchEnabledAccountClientIds(clientRecord.accountCode)
        : [clientRecord.id];

    if (!accountIds.length) {
      return [];
    }

    let query = this.client
      .from("threat_events")
      .select("client_id, source, ip, matched_at, metadata")
      .in("client_id", accountIds)
      .not("ip", "is", null)
      .order("matched_at", { ascending: true });

    if (windowStart) {
      query = query.gte("matched_at", windowStart);
    }

    const { data, error } = await query;

    if (error) {
      throw error;
    }

    const entries = summarizeProtectionEvents(
      (data || []).map((event) => ({
        clientId: event.client_id,
        source: event.source,
        ip: event.ip,
        matchedAt: event.matched_at,
        metadata: event.metadata || {}
      }))
    ).filter((entry) => !since || entry.updatedAt > since);

    return entries
      .sort((left, right) => left.updatedAt.localeCompare(right.updatedAt))
      .slice(-limit);
  }

  async fetchEnabledAccountClientIds(accountCode) {
    const { data, error } = await this.client
      .from("clients")
      .select("id")
      .eq("enabled", true)
      .eq("account_code", accountCode);

    if (error) {
      throw error;
    }

    return (data || []).map((client) => client.id);
  }

  async listProtectionFeed({ clientRecord, since, limit, windowStart }) {
    const entries = [];

    if (clientRecord.features.localProtection) {
      entries.push(
        ...(await this.listAccountProtectionUpdates({
          clientRecord,
          since,
          limit,
          windowStart
        }))
      );
    }

    if (clientRecord.features.sharedBlacklist) {
      entries.push(...(await this.listGlobalBlacklistUpdates({ since, limit })));
    }

    return mergeProtectionEntries(entries, limit);
  }

  async listGlobalBlacklist({ limit, globalOnly, since, minDistinctClients = 0 }) {
    let query = this.client
      .from("global_blacklist")
      .select("*")
      .order("updated_at", { ascending: false })
      .limit(limit);

    if (globalOnly) {
      query = query.eq("global_threat", true);
    }

    if (since) {
      query = query.gte("updated_at", since);
    }

    if (minDistinctClients > 0) {
      query = query.gte("distinct_client_count", minDistinctClients);
    }

    const { data, error } = await query;

    if (error) {
      throw error;
    }

    return (data || []).map(mapBlacklistEntry);
  }
}

export function createStorage(config) {
  if (config.supabaseUrl && config.supabaseServiceRoleKey) {
    return new SupabaseStorage({
      url: config.supabaseUrl,
      serviceRoleKey: config.supabaseServiceRoleKey
    });
  }

  return new MemoryStorage({
    localClientsJson: config.localClientsJson
  });
}

export { nowIso };
