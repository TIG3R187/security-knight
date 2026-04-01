import assert from "node:assert/strict";
import { parseAuthLogLine, parseSyslogLine } from "../apps/agent/src/parsers.js";
import { buildSensorRuntimeConfig } from "../apps/agent/src/sensors/registry.js";
import { startSensors } from "../apps/agent/src/sensors/runtime.js";
import { NotificationDispatcher } from "../apps/manager/src/notifiers/notification-dispatcher.js";
import { SecurityService } from "../apps/manager/src/security-service.js";
import { createStorage } from "../apps/manager/src/storage.js";

const tests = [];

function addTest(name, fn) {
  tests.push({ name, fn });
}

function createTestService({
  clients,
  billingProvider,
  globalThreatMinDistinctClients = 5,
  globalThreatWindowHours = 24
} = {}) {
  const notifications = [];
  const storage = createStorage({
    localClientsJson: JSON.stringify(
      clients || [
        {
          id: "client-1",
          name: "Knight Test",
          apiKey: "test-key",
          discordChannelId: "channel-1",
          telegramChatId: "telegram-1",
          plan: "guardian",
          accountCode: "acct-1",
          enabled: true
        }
      ]
    )
  });
  const storyService = {
    async generate({ client, report }) {
      return client.features.aiStories ? `story:${report.source}` : report.rawLine;
    }
  };
  const notifier = new NotificationDispatcher({
    logger: {
      error() {}
    },
    notifiers: [
      {
        id: "discord",
        isEnabled() {
          return true;
        },
        canNotify(clientRecord) {
          return Boolean(clientRecord.discordChannelId && clientRecord.features.channels.discord);
        },
        async notifyThreatAlert(payload) {
          notifications.push({ notifier: "discord", payload });
          return { notifier: "discord", status: "sent" };
        }
      },
      {
        id: "telegram",
        isEnabled() {
          return true;
        },
        canNotify(clientRecord) {
          return Boolean(clientRecord.telegramChatId && clientRecord.features.channels.telegram);
        },
        async notifyThreatAlert(payload) {
          notifications.push({ notifier: "telegram", payload });
          return { notifier: "telegram", status: "sent" };
        }
      }
    ]
  });

  return {
    service: new SecurityService({
      storage,
      storyService,
      notifier,
      billingProvider:
        billingProvider ||
        {
          isReady() {
            return true;
          },
          async createCheckout({ session, plan }) {
            return {
              url: `https://checkout.test/${plan}/${session.sessionToken}`
            };
          }
        },
      globalThreatMinDistinctClients,
      globalThreatWindowHours
    }),
    storage,
    notifications
  };
}

addTest("parseAuthLogLine recognizes failed password events", () => {
  const line =
    "Mar 29 12:34:56 knight sshd[123]: Failed password for root from 203.0.113.5 port 54421 ssh2";
  const report = parseAuthLogLine(line);

  assert.ok(report);
  assert.equal(report.source, "authlog");
  assert.equal(report.ip, "203.0.113.5");
  assert.equal(report.metadata.sensorId, "authlog");
  assert.equal(report.metadata.eventCategory, "ssh_failed_password");
  assert.equal(report.metadata.username, "root");
  assert.equal(report.metadata.port, 54421);
});

addTest("parseAuthLogLine recognizes invalid user and max-auth patterns", () => {
  const invalidUserLine =
    "Mar 29 12:35:01 knight sshd[124]: Invalid user admin from 203.0.113.6 port 52222";
  const maxAttemptsLine =
    "Mar 29 12:35:33 knight sshd[125]: error: maximum authentication attempts exceeded for root from 203.0.113.7 port 52223 ssh2 [preauth]";

  const invalidUserReport = parseAuthLogLine(invalidUserLine);
  const maxAttemptsReport = parseAuthLogLine(maxAttemptsLine);

  assert.equal(invalidUserReport?.metadata.eventCategory, "ssh_invalid_user");
  assert.equal(invalidUserReport?.ip, "203.0.113.6");
  assert.equal(maxAttemptsReport?.metadata.eventCategory, "ssh_max_auth_attempts");
  assert.equal(maxAttemptsReport?.ip, "203.0.113.7");
});

addTest("parseSyslogLine recognizes allowlisted anomalies and ignores noise", () => {
  const oomLine =
    "Mar 29 12:36:00 knight kernel: Out of memory: Killed process 4321 (node) total-vm:123456kB";
  const normalLine =
    "Mar 29 12:36:10 knight systemd[1]: Started Daily apt download activities.";

  const oomReport = parseSyslogLine(oomLine);
  const normalReport = parseSyslogLine(normalLine);

  assert.ok(oomReport);
  assert.equal(oomReport.source, "syslog");
  assert.equal(oomReport.ip, null);
  assert.equal(oomReport.metadata.eventCategory, "memory_pressure");
  assert.equal(oomReport.metadata.severity, "critical");
  assert.equal(normalReport, null);
});

addTest("buildSensorRuntimeConfig defaults to nginx and fail2ban", () => {
  const { sensors, unknownSensorIds } = buildSensorRuntimeConfig({});

  assert.deepEqual(
    sensors.map((sensor) => sensor.id),
    ["nginx", "fail2ban"]
  );
  assert.deepEqual(unknownSensorIds, []);
});

addTest("buildSensorRuntimeConfig respects ENABLED_SENSORS", () => {
  const { sensors } = buildSensorRuntimeConfig({
    ENABLED_SENSORS: "authlog,syslog",
    AUTH_LOG_PATH: "/custom/auth.log",
    SYSLOG_PATH: "/custom/syslog"
  });

  assert.deepEqual(
    sensors.map((sensor) => sensor.id),
    ["authlog", "syslog"]
  );
  assert.equal(sensors[0].filePath, "/custom/auth.log");
  assert.equal(sensors[1].filePath, "/custom/syslog");
});

addTest("startSensors warns and skips missing files without crashing", async () => {
  const warnings = [];
  const logger = {
    warn(message) {
      warnings.push(message);
    },
    log() {},
    error() {}
  };

  const watchers = await startSensors({
    sensors: [
      {
        id: "authlog",
        filePath: "Z:/definitely-missing/auth.log",
        parseLine: () => null
      }
    ],
    onReport: async () => {},
    logger
  });

  assert.equal(watchers.length, 0);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /sensor authlog skipped/i);
});

addTest("authlog events with an IP update blacklist state", async () => {
  const { service, storage, notifications } = createTestService();

  const result = await service.processThreatReport({
    apiKey: "test-key",
    report: {
      source: "authlog",
      ip: "203.0.113.5",
      matchedAt: "2026-03-29T00:00:00.000Z",
      rawLine: "auth line",
      metadata: {
        sensorId: "authlog",
        eventCategory: "ssh_failed_password",
        severity: "medium",
        username: "root"
      }
    }
  });

  const blacklistEntry = await storage.getBlacklistByIp("203.0.113.5");

  assert.equal(result.blacklist?.ip, "203.0.113.5");
  assert.equal(result.threatEvent.ip, "203.0.113.5");
  assert.equal(blacklistEntry?.lastReportSource, "authlog");
  assert.equal(notifications.length, 2);
  assert.equal(result.notifications.length, 2);
});

addTest("syslog events without an IP skip blacklist updates but still notify", async () => {
  const { service, notifications } = createTestService();

  const result = await service.processThreatReport({
    apiKey: "test-key",
    report: {
      source: "syslog",
      matchedAt: "2026-03-29T00:01:00.000Z",
      rawLine: "syslog line",
      metadata: {
        sensorId: "syslog",
        eventCategory: "memory_pressure",
        severity: "critical",
        program: "kernel"
      }
    }
  });

  const updates = await service.getGlobalBlacklistUpdates({
    apiKey: "test-key",
    limit: 10
  });

  assert.equal(result.blacklist, null);
  assert.equal(result.threatEvent.ip, null);
  assert.equal(result.threatEvent.isGlobalThreat, false);
  assert.equal(notifications.length, 2);
  assert.equal(updates.scope, "guardian_global");
  assert.deepEqual(updates.updates, []);
});

addTest("squire sends raw log text to Discord only and receives no protection feed", async () => {
  const { service, notifications } = createTestService({
    clients: [
      {
        id: "squire-1",
        name: "Squire One",
        apiKey: "squire-key",
        discordChannelId: "channel-1",
        telegramChatId: "telegram-1",
        plan: "squire",
        accountCode: "acct-squire",
        enabled: true
      }
    ]
  });

  const result = await service.processThreatReport({
    apiKey: "squire-key",
    report: {
      source: "nginx",
      ip: "203.0.113.20",
      statusCode: 404,
      matchedAt: "2026-03-29T00:04:00.000Z",
      rawLine: "203.0.113.20 - - [29/Mar/2026:00:04:00 +0000] \"GET /wp-login.php HTTP/1.1\" 404 123",
      metadata: {
        sensorId: "nginx",
        eventCategory: "http_error",
        severity: "medium",
        path: "/wp-login.php"
      }
    }
  });

  const feed = await service.getGlobalBlacklistUpdates({
    apiKey: "squire-key",
    limit: 10
  });

  assert.equal(result.threatEvent.story, result.threatEvent.rawLog);
  assert.equal(notifications.length, 1);
  assert.equal(result.notifications[0].notifier, "discord");
  assert.equal(feed.scope, "none");
  assert.deepEqual(feed.updates, []);
});

addTest("knight shares account-local protection across its own servers", async () => {
  const { service } = createTestService({
    clients: [
      {
        id: "knight-1",
        name: "Knight Web 1",
        apiKey: "knight-1-key",
        discordChannelId: "channel-1",
        telegramChatId: "telegram-1",
        plan: "knight",
        accountCode: "acct-knight",
        enabled: true
      },
      {
        id: "knight-2",
        name: "Knight Web 2",
        apiKey: "knight-2-key",
        discordChannelId: "channel-1",
        telegramChatId: "telegram-1",
        plan: "knight",
        accountCode: "acct-knight",
        enabled: true
      }
    ]
  });

  const matchedAt = new Date().toISOString();
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();

  await service.processThreatReport({
    apiKey: "knight-1-key",
    report: {
      source: "fail2ban",
      ip: "198.51.100.5",
      matchedAt,
      rawLine: "Ban 198.51.100.5",
      metadata: {
        sensorId: "fail2ban",
        eventCategory: "ban",
        severity: "high",
        jail: "sshd"
      }
    }
  });

  const feed = await service.getGlobalBlacklistUpdates({
    apiKey: "knight-2-key",
    since,
    limit: 10
  });

  assert.equal(feed.scope, "knight_local");
  assert.equal(feed.updates.length, 1);
  assert.equal(feed.updates[0].ip, "198.51.100.5");
  assert.equal(feed.updates[0].globalThreat, false);
  assert.equal(feed.updates[0].scope, "account");
});

addTest("guardian receives shared global blacklist updates after fleet threshold is met", async () => {
  const { service } = createTestService({
    globalThreatMinDistinctClients: 2,
    clients: [
      {
        id: "guardian-a",
        name: "Guardian A",
        apiKey: "guardian-a-key",
        discordChannelId: "channel-a",
        telegramChatId: "telegram-a",
        plan: "guardian",
        accountCode: "acct-a",
        enabled: true
      },
      {
        id: "guardian-b",
        name: "Guardian B",
        apiKey: "guardian-b-key",
        discordChannelId: "channel-b",
        telegramChatId: "telegram-b",
        plan: "guardian",
        accountCode: "acct-b",
        enabled: true
      },
      {
        id: "guardian-c",
        name: "Guardian C",
        apiKey: "guardian-c-key",
        discordChannelId: "channel-c",
        telegramChatId: "telegram-c",
        plan: "guardian",
        accountCode: "acct-c",
        enabled: true
      }
    ]
  });

  await service.processThreatReport({
    apiKey: "guardian-a-key",
    report: {
      source: "authlog",
      ip: "198.51.100.42",
      matchedAt: "2026-03-29T00:06:00.000Z",
      rawLine: "Failed password",
      metadata: {
        sensorId: "authlog",
        eventCategory: "ssh_failed_password",
        severity: "medium"
      }
    }
  });

  const second = await service.processThreatReport({
    apiKey: "guardian-b-key",
    report: {
      source: "authlog",
      ip: "198.51.100.42",
      matchedAt: "2026-03-29T00:07:00.000Z",
      rawLine: "Failed password",
      metadata: {
        sensorId: "authlog",
        eventCategory: "ssh_failed_password",
        severity: "medium"
      }
    }
  });

  const feed = await service.getGlobalBlacklistUpdates({
    apiKey: "guardian-c-key",
    since: "2026-03-29T00:00:00.000Z",
    limit: 10
  });

  assert.equal(second.blacklist?.globalThreat, true);
  assert.equal(feed.scope, "guardian_global");
  assert.equal(feed.updates.length, 1);
  assert.equal(feed.updates[0].ip, "198.51.100.42");
  assert.equal(feed.updates[0].globalThreat, true);
});

addTest("plan server limits are enforced by account_code grouping", async () => {
  const { service } = createTestService({
    clients: [
      {
        id: "squire-limit-1",
        name: "Squire Limit 1",
        apiKey: "squire-limit-1",
        discordChannelId: "channel-1",
        plan: "squire",
        accountCode: "acct-limit",
        enabled: true
      },
      {
        id: "squire-limit-2",
        name: "Squire Limit 2",
        apiKey: "squire-limit-2",
        discordChannelId: "channel-1",
        plan: "squire",
        accountCode: "acct-limit",
        enabled: true
      }
    ]
  });

  await assert.rejects(
    service.processThreatReport({
      apiKey: "squire-limit-1",
      report: {
        source: "nginx",
        ip: "203.0.113.30",
        statusCode: 404,
        matchedAt: "2026-03-29T00:08:00.000Z",
        rawLine: "limit line",
        metadata: {
          sensorId: "nginx",
          eventCategory: "http_error",
          severity: "medium"
        }
      }
    }),
    /Plan limit exceeded/
  );
});

addTest("listGlobalBlacklist supports globalOnly and minDistinctClients filters", async () => {
  const { service } = createTestService({
    globalThreatMinDistinctClients: 2,
    clients: [
      {
        id: "blacklist-a",
        name: "Blacklist A",
        apiKey: "blacklist-a",
        discordChannelId: "channel-a",
        telegramChatId: "telegram-a",
        plan: "guardian",
        accountCode: "acct-a",
        enabled: true
      },
      {
        id: "blacklist-b",
        name: "Blacklist B",
        apiKey: "blacklist-b",
        discordChannelId: "channel-b",
        telegramChatId: "telegram-b",
        plan: "guardian",
        accountCode: "acct-b",
        enabled: true
      }
    ]
  });

  await service.processThreatReport({
    apiKey: "blacklist-a",
    report: {
      source: "authlog",
      ip: "203.0.113.50",
      matchedAt: "2026-03-29T00:09:00.000Z",
      rawLine: "event a",
      metadata: {
        sensorId: "authlog",
        eventCategory: "ssh_failed_password",
        severity: "medium"
      }
    }
  });

  await service.processThreatReport({
    apiKey: "blacklist-b",
    report: {
      source: "authlog",
      ip: "203.0.113.50",
      matchedAt: "2026-03-29T00:10:00.000Z",
      rawLine: "event b",
      metadata: {
        sensorId: "authlog",
        eventCategory: "ssh_failed_password",
        severity: "medium"
      }
    }
  });

  await service.processThreatReport({
    apiKey: "blacklist-a",
    report: {
      source: "authlog",
      ip: "203.0.113.51",
      matchedAt: "2026-03-29T00:11:00.000Z",
      rawLine: "event c",
      metadata: {
        sensorId: "authlog",
        eventCategory: "ssh_failed_password",
        severity: "medium"
      }
    }
  });

  const allEntries = await service.listGlobalBlacklist({
    limit: 10,
    globalOnly: false,
    minDistinctClients: 0
  });
  const globalEntries = await service.listGlobalBlacklist({
    limit: 10,
    globalOnly: true,
    minDistinctClients: 2
  });

  assert.equal(allEntries.length, 2);
  assert.equal(globalEntries.length, 1);
  assert.equal(globalEntries[0].ip, "203.0.113.50");
});

addTest("dashboard summary aggregates plans, sources, and severities", async () => {
  const { service } = createTestService({
    clients: [
      {
        id: "summary-guardian",
        name: "Summary Guardian",
        apiKey: "summary-guardian",
        discordChannelId: "channel-guardian",
        telegramChatId: "telegram-guardian",
        plan: "guardian",
        accountCode: "acct-summary",
        enabled: true
      },
      {
        id: "summary-knight",
        name: "Summary Knight",
        apiKey: "summary-knight",
        discordChannelId: "channel-knight",
        telegramChatId: "telegram-knight",
        plan: "knight",
        accountCode: "acct-knight",
        enabled: true
      }
    ]
  });

  await service.processThreatReport({
    apiKey: "summary-guardian",
    report: {
      source: "syslog",
      matchedAt: new Date().toISOString(),
      rawLine: "kernel oom",
      metadata: {
        sensorId: "syslog",
        eventCategory: "memory_pressure",
        severity: "critical",
        program: "kernel"
      }
    }
  });

  await service.processThreatReport({
    apiKey: "summary-knight",
    report: {
      source: "authlog",
      ip: "203.0.113.88",
      matchedAt: new Date().toISOString(),
      rawLine: "Failed password",
      metadata: {
        sensorId: "authlog",
        eventCategory: "ssh_failed_password",
        severity: "medium"
      }
    }
  });

  const summary = await service.getDashboardSummary({ windowHours: 48 });

  assert.equal(summary.totals.clients, 2);
  assert.equal(summary.totals.threatEvents, 2);
  assert.equal(summary.totals.systemAlerts, 1);
  assert.equal(summary.totals.ipEvents, 1);
  assert.equal(summary.planDistribution.length, 2);
  assert.equal(summary.sourceDistribution[0].count >= 1, true);
  assert.equal(summary.severityDistribution[0].count >= 1, true);
  assert.equal(summary.newestThreats.length, 2);
});

addTest("customer signup provisions a portal account and first server", async () => {
  const { service } = createTestService({
    clients: []
  });

  const signup = await service.createCustomerSignup({
    companyName: "Acme Hosting",
    contactEmail: "ops@acme.test",
    plan: "knight",
    firstServerName: "Acme Edge 1"
  });

  const overview = await service.getCustomerPortalOverview({
    accessToken: signup.account.portalAccessToken,
    windowHours: 24
  });

  assert.equal(signup.account.plan, "knight");
  assert.ok(signup.account.portalAccessToken.startsWith("sk_portal_"));
  assert.ok(signup.server.apiKey.startsWith("sk_live_"));
  assert.equal(overview.account.companyName, "Acme Hosting");
  assert.equal(overview.servers.length, 1);
  assert.equal(overview.servers[0].name, "Acme Edge 1");
});

addTest("customer settings propagate destinations and customer overview stays account scoped", async () => {
  const { service } = createTestService({
    clients: []
  });
  const firstEventTime = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const secondEventTime = new Date(Date.now() - 30 * 60 * 1000).toISOString();

  const signup = await service.createCustomerSignup({
    companyName: "Blue Harbor",
    contactEmail: "soc@blue-harbor.test",
    plan: "guardian",
    firstServerName: "Blue Harbor 1"
  });

  await service.updateCustomerSettings({
    accessToken: signup.account.portalAccessToken,
    discordChannelId: "discord-blue",
    telegramChatId: "-100123"
  });

  const secondServer = await service.provisionCustomerServer({
    accessToken: signup.account.portalAccessToken,
    name: "Blue Harbor 2"
  });

  await service.processThreatReport({
    apiKey: signup.server.apiKey,
    report: {
      source: "authlog",
      ip: "203.0.113.111",
      matchedAt: firstEventTime,
      rawLine: "Failed password",
      metadata: {
        sensorId: "authlog",
        eventCategory: "ssh_failed_password",
        severity: "medium"
      }
    }
  });

  const otherSignup = await service.createCustomerSignup({
    companyName: "Other Co",
    contactEmail: "ops@other.test",
    plan: "guardian",
    firstServerName: "Other 1"
  });

  await service.processThreatReport({
    apiKey: otherSignup.server.apiKey,
    report: {
      source: "authlog",
      ip: "198.51.100.44",
      matchedAt: secondEventTime,
      rawLine: "Failed password",
      metadata: {
        sensorId: "authlog",
        eventCategory: "ssh_failed_password",
        severity: "medium"
      }
    }
  });

  const overview = await service.getCustomerPortalOverview({
    accessToken: signup.account.portalAccessToken,
    windowHours: 48
  });

  assert.equal(secondServer.discordChannelId, "discord-blue");
  assert.equal(secondServer.telegramChatId, "-100123");
  assert.equal(overview.servers.length, 2);
  assert.equal(overview.events.length, 1);
  assert.equal(overview.events[0].clientName, "Blue Harbor 1");
});

addTest("customer portal provisioning respects plan server caps", async () => {
  const { service } = createTestService({
    clients: []
  });

  const signup = await service.createCustomerSignup({
    companyName: "Solo Site",
    contactEmail: "owner@solo.test",
    plan: "squire",
    firstServerName: "Solo 1"
  });

  await assert.rejects(
    service.provisionCustomerServer({
      accessToken: signup.account.portalAccessToken,
      name: "Solo 2"
    }),
    /Plan limit reached/
  );
});

addTest("customer workspace can delete one server without affecting another", async () => {
  const { service } = createTestService({
    clients: []
  });

  const signup = await service.createCustomerSignup({
    companyName: "Delete Test",
    contactEmail: "ops@delete.test",
    plan: "guardian",
    firstServerName: "Delete Node 1"
  });

  const secondServer = await service.provisionCustomerServer({
    accessToken: signup.account.portalAccessToken,
    name: "Delete Node 2"
  });

  const deleted = await service.deleteCustomerServer({
    accessToken: signup.account.portalAccessToken,
    serverId: secondServer.id
  });

  const overview = await service.getCustomerPortalOverview({
    accessToken: signup.account.portalAccessToken,
    windowHours: 24
  });

  assert.equal(deleted.id, secondServer.id);
  assert.equal(overview.servers.length, 1);
  assert.equal(overview.servers[0].name, "Delete Node 1");
});

addTest("customer workspace can delete the full account and invalidate access", async () => {
  const { service } = createTestService({
    clients: []
  });

  const signup = await service.createCustomerSignup({
    companyName: "Delete Account Co",
    contactEmail: "ops@delete-account.test",
    plan: "squire",
    firstServerName: "Delete Account Node"
  });

  const deleted = await service.deleteCustomerAccount({
    accessToken: signup.account.portalAccessToken
  });

  assert.equal(deleted.accountCode, signup.account.accountCode);

  await assert.rejects(
    service.getCustomerPortalOverview({
      accessToken: signup.account.portalAccessToken,
      windowHours: 24
    }),
    /Invalid customer access token/
  );
});

addTest("paid plans create Lemon checkout sessions and activate after webhook completion", async () => {
  const { service } = createTestService({
    clients: []
  });

  const checkout = await service.createBillingCheckoutSession({
    companyName: "Northwind Ops",
    contactEmail: "billing@northwind.test",
    plan: "knight",
    firstServerName: "Northwind Edge 1",
    managerUrl: "https://portal.security-knight.test"
  });

  assert.ok(checkout.checkoutUrl.includes("https://checkout.test/knight/"));
  assert.equal(checkout.session.status, "checkout_created");

  const activation = await service.activateCustomerBillingSession({
    sessionToken: checkout.session.sessionToken,
    lemonOrderId: "order_123",
    lemonSubscriptionId: "sub_123",
    lemonCustomerId: "cus_123"
  });

  assert.equal(activation.session.status, "activated");
  assert.equal(activation.account.plan, "knight");
  assert.equal(activation.account.billingStatus, "paid_active");
  assert.equal(activation.account.billingProvider, "lemon_squeezy");

  const overview = await service.getCustomerPortalOverview({
    accessToken: activation.account.portalAccessToken,
    windowHours: 24
  });

  assert.equal(overview.account.companyName, "Northwind Ops");
  assert.equal(overview.servers.length, 1);
  assert.equal(overview.servers[0].name, "Northwind Edge 1");
});

addTest("billing activation upgrades an existing free account instead of duplicating it", async () => {
  const { service } = createTestService({
    clients: []
  });

  const freeAccount = await service.createCustomerSignup({
    companyName: "Upgrade Co",
    contactEmail: "ops@upgrade.test",
    plan: "squire",
    firstServerName: "Upgrade 1"
  });

  const checkout = await service.createBillingCheckoutSession({
    companyName: "Upgrade Co",
    contactEmail: "ops@upgrade.test",
    plan: "guardian",
    firstServerName: "Upgrade 2",
    managerUrl: "https://portal.security-knight.test"
  });

  const activation = await service.activateCustomerBillingSession({
    sessionToken: checkout.session.sessionToken,
    lemonOrderId: "order_456",
    lemonSubscriptionId: "sub_456",
    lemonCustomerId: "cus_456"
  });

  assert.equal(activation.account.accountCode, freeAccount.account.accountCode);
  assert.equal(activation.account.plan, "guardian");

  const overview = await service.getCustomerPortalOverview({
    accessToken: freeAccount.account.portalAccessToken,
    windowHours: 24
  });

  assert.equal(overview.account.plan, "guardian");
  assert.equal(overview.servers.length, 1);
});

let passed = 0;

for (const { name, fn } of tests) {
  try {
    await fn();
    passed += 1;
    console.log(`ok - ${name}`);
  } catch (error) {
    console.error(`not ok - ${name}`);
    console.error(error);
    process.exitCode = 1;
  }
}

if (!process.exitCode) {
  console.log(`\n${passed}/${tests.length} tests passed`);
}
