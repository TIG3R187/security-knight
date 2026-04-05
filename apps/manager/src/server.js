import "dotenv/config";
import { createHmac, timingSafeEqual } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { SecurityKnightBot } from "./bot.js";
import { GeminiStoryService } from "./gemini-service.js";
import { NotificationDispatcher } from "./notifiers/notification-dispatcher.js";
import { TelegramNotifier } from "./notifiers/telegram.js";
import { listPlans } from "./plans.js";
import { SecurityService } from "./security-service.js";
import { createStorage } from "./storage.js";

function parseCsv(value) {
  return String(value || "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function sanitizeEnv(value) {
  const raw = String(value || "").trim();

  if (
    (raw.startsWith("\"") && raw.endsWith("\"") && raw.length > 1) ||
    (raw.startsWith("'") && raw.endsWith("'") && raw.length > 1)
  ) {
    return raw.slice(1, -1).trim();
  }

  return raw;
}

const config = {
  port: Number.parseInt(process.env.PORT || "4000", 10),
  managerAdminKey: sanitizeEnv(process.env.MANAGER_ADMIN_KEY) || "change-me",
  partnerApiKeys: parseCsv(sanitizeEnv(process.env.PARTNER_API_KEYS || "")),
  managerBaseUrl: sanitizeEnv(process.env.MANAGER_BASE_URL) || sanitizeEnv(process.env.PUBLIC_MANAGER_URL),
  publicSiteUrl: sanitizeEnv(process.env.PUBLIC_SITE_URL),
  railwayPublicDomain: sanitizeEnv(process.env.RAILWAY_PUBLIC_DOMAIN),
  lemonApiKey: sanitizeEnv(process.env.LEMON_SQUEEZY_API_KEY),
  lemonStoreId: sanitizeEnv(process.env.LEMON_SQUEEZY_STORE_ID),
  lemonKnightVariantId: sanitizeEnv(process.env.LEMON_SQUEEZY_KNIGHT_VARIANT_ID),
  lemonGuardianVariantId: sanitizeEnv(process.env.LEMON_SQUEEZY_GUARDIAN_VARIANT_ID),
  lemonWebhookSecret: sanitizeEnv(process.env.LEMON_SQUEEZY_WEBHOOK_SECRET),
  geminiApiKey: sanitizeEnv(process.env.GEMINI_API_KEY),
  geminiModel: sanitizeEnv(process.env.GEMINI_MODEL) || "gemini-2.5-flash",
  discordBotToken: sanitizeEnv(process.env.DISCORD_BOT_TOKEN),
  telegramBotToken: sanitizeEnv(process.env.TELEGRAM_BOT_TOKEN),
  telegramBotUsername: sanitizeEnv(process.env.TELEGRAM_BOT_USERNAME),
  supabaseUrl: sanitizeEnv(process.env.SUPABASE_URL),
  supabaseServiceRoleKey: sanitizeEnv(process.env.SUPABASE_SERVICE_ROLE_KEY),
  localClientsJson: sanitizeEnv(process.env.LOCAL_CLIENTS_JSON),
  globalThreatMinDistinctClients: Number.parseInt(
    process.env.GLOBAL_THREAT_MIN_DISTINCT_CLIENTS || "5",
    10
  ),
  globalThreatWindowHours: Number.parseInt(process.env.GLOBAL_THREAT_WINDOW_HOURS || "24", 10)
};
const currentDir = path.dirname(fileURLToPath(import.meta.url));
const dashboardDir = path.resolve(currentDir, "../../dashboard");
const customerAppDir = path.resolve(currentDir, "../../portal");
const siteDir = path.resolve(currentDir, "../../site");
const docsAppDir = path.resolve(currentDir, "../../docs");
const docsDir = path.resolve(currentDir, "../../../docs");
const dashboardLogoPath = path.resolve(currentDir, "../../../security knight icon.png");
const installScriptPath = path.resolve(currentDir, "../../../scripts/linux/install-agent.sh");

const storage = createStorage(config);
const lemonSqueezyProvider = {
  isReady() {
    return Boolean(
      config.lemonApiKey &&
        config.lemonStoreId &&
        config.lemonKnightVariantId &&
        config.lemonGuardianVariantId
    );
  },
  getVariantId(plan) {
    if (plan === "knight") {
      return config.lemonKnightVariantId;
    }

    if (plan === "guardian") {
      return config.lemonGuardianVariantId;
    }

    return "";
  },
  async createCheckout({ session, managerUrl, plan, companyName, contactEmail }) {
    const variantId = this.getVariantId(plan);

    if (!variantId) {
      throw new Error(`No Lemon Squeezy variant configured for ${plan}`);
    }

    const redirectUrl = `${managerUrl}/app/?billing_session=${encodeURIComponent(session.sessionToken)}`;
    const response = await fetch("https://api.lemonsqueezy.com/v1/checkouts", {
      method: "POST",
      headers: {
        Accept: "application/vnd.api+json",
        "Content-Type": "application/vnd.api+json",
        Authorization: `Bearer ${config.lemonApiKey}`
      },
      body: JSON.stringify({
        data: {
          type: "checkouts",
          attributes: {
            checkout_data: {
              email: contactEmail,
              name: companyName,
              custom: {
                session_token: session.sessionToken,
                company_name: companyName,
                requested_plan: plan
              }
            },
            product_options: {
              redirect_url: redirectUrl,
              receipt_button_text: "Open your Security Knight portal"
            }
          },
          relationships: {
            store: {
              data: {
                type: "stores",
                id: String(config.lemonStoreId)
              }
            },
            variant: {
              data: {
                type: "variants",
                id: String(variantId)
              }
            }
          }
        }
      })
    });

    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        payload?.errors?.[0]?.detail ||
          payload?.error ||
          `Lemon Squeezy checkout failed (${response.status})`
      );
    }

    const url = payload?.data?.attributes?.url;

    if (!url) {
      throw new Error("Lemon Squeezy checkout URL was not returned");
    }

    return {
      url
    };
  }
};
const storyService = new GeminiStoryService({
  apiKey: config.geminiApiKey,
  model: config.geminiModel
});
const securityService = new SecurityService({
  storage,
  storyService,
  notifier: null,
  billingProvider: lemonSqueezyProvider,
  globalThreatMinDistinctClients: config.globalThreatMinDistinctClients,
  globalThreatWindowHours: config.globalThreatWindowHours
});
const discordBot = new SecurityKnightBot({
  token: config.discordBotToken,
  securityService
});
const telegramNotifier = new TelegramNotifier({
  token: config.telegramBotToken
});
const notifier = new NotificationDispatcher({
  logger: console,
  notifiers: [discordBot, telegramNotifier]
});
securityService.notifier = notifier;

const app = express();
app.set("trust proxy", true);
app.use(
  express.json({
    verify(req, _res, buffer) {
      if (buffer?.length) {
        req.rawBody = Buffer.from(buffer);
      }
    }
  })
);
app.use("/ops", express.static(dashboardDir));
app.use("/app", express.static(customerAppDir));
app.use("/site", express.static(siteDir));
app.use("/docs", express.static(docsAppDir));
app.use("/docs-static", express.static(docsDir));
app.get("/ops/security-knight-icon.png", (_req, res) => {
  res.sendFile(dashboardLogoPath);
});
app.get("/app/security-knight-icon.png", (_req, res) => {
  res.sendFile(dashboardLogoPath);
});
app.get("/site/security-knight-icon.png", (_req, res) => {
  res.sendFile(dashboardLogoPath);
});
app.get("/docs/security-knight-icon.png", (_req, res) => {
  res.sendFile(dashboardLogoPath);
});
app.get("/install-agent.sh", (_req, res) => {
  res.type("text/x-shellscript");
  res.sendFile(installScriptPath);
});

function getApiKey(req) {
  const headerKey = req.get("x-api-key");

  if (headerKey) {
    return headerKey;
  }

  const authHeader = req.get("authorization");

  if (authHeader?.startsWith("Bearer ")) {
    return authHeader.slice("Bearer ".length);
  }

  return "";
}

function requireAdminKey(req, res, next) {
  const provided = req.get("x-manager-admin-key");

  if (provided !== config.managerAdminKey) {
    res.status(401).json({
      error: "Invalid manager admin key"
    });
    return;
  }

  next();
}

function requirePartnerKey(req, res, next) {
  const provided = req.get("x-partner-api-key");

  if (!provided || !config.partnerApiKeys.includes(provided)) {
    res.status(401).json({
      error: "Invalid partner API key"
    });
    return;
  }

  next();
}

function requireCustomerAccessToken(req, res, next) {
  const provided = req.get("x-customer-access-token");

  if (!provided) {
    res.status(401).json({
      error: "Missing customer access token"
    });
    return;
  }

  req.customerAccessToken = provided;
  next();
}

function parseBlacklistQuery(req) {
  return {
    limit: Number.parseInt(String(req.query.limit || "100"), 10),
    globalOnly: String(req.query.globalOnly || "false").toLowerCase() === "true",
    since: req.query.since ? String(req.query.since) : undefined,
    minDistinctClients: Number.parseInt(String(req.query.minDistinctClients || "0"), 10)
  };
}

function resolveRequestBaseUrl(req) {
  if (config.railwayPublicDomain) {
    return `https://${config.railwayPublicDomain}`.replace(/\/+$/, "");
  }

  return `${req.protocol}://${req.get("host")}`.replace(/\/+$/, "");
}

function getManagerBaseUrl(req) {
  if (config.managerBaseUrl) {
    return config.managerBaseUrl.replace(/\/+$/, "");
  }

  return resolveRequestBaseUrl(req);
}

function getPublicSiteUrl(req) {
  if (config.publicSiteUrl) {
    return config.publicSiteUrl.replace(/\/+$/, "");
  }

  return getManagerBaseUrl(req);
}

function buildPublicLinks(req) {
  const managerBaseUrl = getManagerBaseUrl(req);
  const publicSiteUrl = getPublicSiteUrl(req);

  return {
    publicSiteUrl,
    managerBaseUrl,
    customerAppUrl: `${managerBaseUrl}/app/`,
    operatorDashboardUrl: `${managerBaseUrl}/ops/`,
    installScriptUrl: `${managerBaseUrl}/install-agent.sh`,
    docsBaseUrl: `${managerBaseUrl}/docs/`
  };
}

function verifyLemonSignature(req) {
  if (!config.lemonWebhookSecret) {
    return false;
  }

  const provided = req.get("x-signature");

  if (!provided || !req.rawBody) {
    return false;
  }

  const expected = createHmac("sha256", config.lemonWebhookSecret)
    .update(req.rawBody)
    .digest("hex");

  try {
    return timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
  } catch {
    return false;
  }
}

function extractLemonBillingIds(payload) {
  const eventName = payload?.meta?.event_name || "";
  const dataId = payload?.data?.id ? String(payload.data.id) : null;
  const attributes = payload?.data?.attributes || {};

  return {
    eventName,
    orderId: eventName === "order_created" ? dataId : attributes.order_id || null,
    subscriptionId:
      eventName.startsWith("subscription_") ? dataId : attributes.subscription_id || null,
    customerId: attributes.customer_id || attributes.user_id || null,
    sessionToken: payload?.meta?.custom_data?.session_token || null
  };
}

app.get("/healthz", (_req, res) => {
  res.json({
    ok: true,
    storage: config.supabaseUrl && config.supabaseServiceRoleKey ? "supabase" : "memory",
    discord: Boolean(config.discordBotToken),
    telegram: Boolean(config.telegramBotToken),
    gemini: Boolean(config.geminiApiKey),
    partnerApi: config.partnerApiKeys.length > 0,
    billing: securityService.isBillingReady(),
    globalThreatMinDistinctClients: config.globalThreatMinDistinctClients,
    globalThreatWindowHours: config.globalThreatWindowHours
  });
});

app.get("/", (_req, res) => {
  res.sendFile(path.join(siteDir, "index.html"));
});

app.get("/app", (_req, res) => {
  res.redirect("/app/");
});

app.get("/ops", (_req, res) => {
  res.redirect("/ops/");
});

app.get("/docs", (_req, res) => {
  res.redirect("/docs/");
});

app.use("/dashboard", (req, res) => {
  const suffix = req.originalUrl.slice("/dashboard".length) || "/";
  res.redirect(301, `/ops${suffix}`);
});

app.use("/portal", (req, res) => {
  const suffix = req.originalUrl.slice("/portal".length) || "/";
  res.redirect(301, `/app${suffix}`);
});

app.get("/api/v1/plans", (_req, res) => {
  const links = buildPublicLinks(_req);
  res.json({
    ok: true,
    billing: {
      provider: securityService.isBillingReady() ? "lemon_squeezy" : "manual",
      checkoutEnabled: securityService.isBillingReady(),
      partnerApiOptional: true
    },
    links,
    plans: listPlans().map((plan) => ({
      ...plan,
      signupFlow: plan.priceUsdMonthly === 0 ? "instant" : "checkout",
      checkoutEnabled: plan.priceUsdMonthly === 0 ? true : securityService.isBillingReady()
    }))
  });
});

app.post("/api/v1/billing/checkout", async (req, res) => {
  try {
    const plan = String(req.body?.plan || "");

    if (plan === "squire") {
      res.status(400).json({
        error: "Squire is the free plan and does not use checkout"
      });
      return;
    }

    const result = await securityService.createBillingCheckoutSession({
      companyName: req.body?.companyName,
      contactEmail: req.body?.contactEmail,
      plan,
      firstServerName: req.body?.firstServerName,
      managerUrl: getManagerBaseUrl(req)
    });

    res.status(201).json({
      ok: true,
      session: result.session,
      checkoutUrl: result.checkoutUrl,
      links: buildPublicLinks(req)
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      error: error.message
    });
  }
});

app.get("/api/v1/billing/session", async (req, res) => {
  try {
    const session = await securityService.getBillingSessionStatus({
      sessionToken: req.query.token
    });

    res.json({
      ok: true,
      session,
      links: buildPublicLinks(req)
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      error: error.message
    });
  }
});

app.post("/api/v1/webhooks/lemonsqueezy", async (req, res) => {
  if (!verifyLemonSignature(req)) {
    res.status(401).json({
      error: "Invalid Lemon Squeezy webhook signature"
    });
    return;
  }

  try {
    const ids = extractLemonBillingIds(req.body);

    if (!ids.sessionToken) {
      res.json({
        ok: true,
        ignored: true
      });
      return;
    }

    if (!["order_created", "subscription_created", "subscription_updated"].includes(ids.eventName)) {
      res.json({
        ok: true,
        ignored: true
      });
      return;
    }

    const result = await securityService.activateCustomerBillingSession({
      sessionToken: ids.sessionToken,
      lemonOrderId: ids.orderId,
      lemonSubscriptionId: ids.subscriptionId,
      lemonCustomerId: ids.customerId
    });

    res.json({
      ok: true,
      session: result.session,
      account: result.account,
      links: buildPublicLinks(req)
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      error: error.message
    });
  }
});

app.post("/api/v1/customer/signup", async (req, res) => {
  try {
    if (String(req.body?.plan || "") !== "squire") {
      res.status(400).json({
        error: "Paid plans use checkout. Choose Knight or Guardian, then continue to Lemon Squeezy."
      });
      return;
    }

    const result = await securityService.createCustomerSignup({
      companyName: req.body?.companyName,
      contactEmail: req.body?.contactEmail,
      plan: req.body?.plan,
      firstServerName: req.body?.firstServerName
    });

    res.status(201).json({
      ok: true,
      account: result.account,
      server: result.server,
      onboarding: {
        ...buildPublicLinks(req),
        telegramBotUsername: config.telegramBotUsername || null
      }
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      error: error.message
    });
  }
});

app.post("/api/v1/customer/access", async (req, res) => {
  try {
    const result = await securityService.openCustomerAccess({
      contactEmail: req.body?.contactEmail,
      accessToken: req.body?.accessToken
    });

    res.json({
      ok: true,
      account: result.account,
      onboarding: {
        ...buildPublicLinks(req),
        telegramBotUsername: config.telegramBotUsername || null
      }
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      error: error.message
    });
  }
});

app.get("/api/v1/customer/overview", requireCustomerAccessToken, async (req, res) => {
  try {
    const windowHours = Number.parseInt(String(req.query.windowHours || "72"), 10);
    const result = await securityService.getCustomerPortalOverview({
      accessToken: req.customerAccessToken,
      windowHours,
      eventLimit: Number.parseInt(String(req.query.eventLimit || "20"), 10)
    });

    res.json({
      ok: true,
      ...result,
      onboarding: {
        ...buildPublicLinks(req),
        telegramBotUsername: config.telegramBotUsername || null
      }
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      error: error.message
    });
  }
});

app.patch("/api/v1/customer/settings", requireCustomerAccessToken, async (req, res) => {
  try {
    const account = await securityService.updateCustomerSettings({
      accessToken: req.customerAccessToken,
      companyName: req.body?.companyName,
      contactEmail: req.body?.contactEmail,
      discordChannelId: req.body?.discordChannelId,
      telegramChatId: req.body?.telegramChatId
    });

    res.json({
      ok: true,
      account
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      error: error.message
    });
  }
});

app.post("/api/v1/customer/servers", requireCustomerAccessToken, async (req, res) => {
  try {
    const server = await securityService.provisionCustomerServer({
      accessToken: req.customerAccessToken,
      name: req.body?.name
    });

    res.status(201).json({
      ok: true,
      server
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      error: error.message
    });
  }
});

app.delete("/api/v1/customer/servers/:serverId", requireCustomerAccessToken, async (req, res) => {
  try {
    const server = await securityService.deleteCustomerServer({
      accessToken: req.customerAccessToken,
      serverId: req.params.serverId
    });

    res.json({
      ok: true,
      server
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      error: error.message
    });
  }
});

app.delete("/api/v1/customer/account", requireCustomerAccessToken, async (req, res) => {
  try {
    const account = await securityService.deleteCustomerAccount({
      accessToken: req.customerAccessToken
    });

    res.json({
      ok: true,
      account
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      error: error.message
    });
  }
});

app.post("/api/v1/customer/cancel", requireCustomerAccessToken, async (req, res) => {
  try {
    const account = await securityService.cancelCustomerAccount({
      accessToken: req.customerAccessToken,
      reducedNoise: req.body?.reducedNoise,
      recommend: req.body?.recommend
    });

    res.json({
      ok: true,
      account
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      error: error.message
    });
  }
});

app.post("/api/v1/admin/demo-customer", requireAdminKey, async (req, res) => {
  try {
    const result = await securityService.createAdminCustomer({
      companyName: req.body?.companyName,
      contactEmail: req.body?.contactEmail,
      plan: req.body?.plan,
      firstServerName: req.body?.firstServerName
    });

    res.status(201).json({
      ok: true,
      account: result.account,
      server: result.server
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      error: error.message
    });
  }
});

app.get("/api/v1/clients", requireAdminKey, async (req, res) => {
  try {
    const limit = Number.parseInt(String(req.query.limit || "100"), 10);
    const clients = await securityService.listClients({ limit });

    res.json({
      ok: true,
      clients
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      error: error.message
    });
  }
});

app.get("/api/v1/cancellation-feedback", requireAdminKey, async (req, res) => {
  try {
    const limit = Number.parseInt(String(req.query.limit || "50"), 10);
    const entries = await securityService.listCancellationFeedback({ limit });

    res.json({
      ok: true,
      entries
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      error: error.message
    });
  }
});

app.get("/api/v1/threat-events", requireAdminKey, async (req, res) => {
  try {
    const limit = Number.parseInt(String(req.query.limit || "50"), 10);
    const since = req.query.since ? String(req.query.since) : undefined;
    const source = req.query.source ? String(req.query.source) : undefined;
    const events = await securityService.listThreatEvents({
      limit,
      since,
      source
    });

    res.json({
      ok: true,
      events
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      error: error.message
    });
  }
});

app.get("/api/v1/dashboard/summary", requireAdminKey, async (req, res) => {
  try {
    const windowHours = Number.parseInt(String(req.query.windowHours || "24"), 10);
    const summary = await securityService.getDashboardSummary({
      windowHours
    });

    res.json({
      ok: true,
      summary
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      error: error.message
    });
  }
});

app.post("/api/v1/logs", async (req, res) => {
  try {
    const result = await securityService.processThreatReport({
      apiKey: getApiKey(req),
      report: req.body
    });

    res.status(202).json({
      ok: true,
      client: result.client,
      blacklist: result.blacklist,
      threatEvent: result.threatEvent,
      notifications: result.notifications
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      error: error.message
    });
  }
});

app.get("/api/v1/global-blacklist/updates", async (req, res) => {
  try {
    const since = req.query.since ? String(req.query.since) : undefined;
    const limit = Number.parseInt(String(req.query.limit || "100"), 10);
    const result = await securityService.getGlobalBlacklistUpdates({
      apiKey: getApiKey(req),
      since,
      limit
    });

    res.json({
      ok: true,
      scope: result.scope,
      updates: result.updates
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      error: error.message
    });
  }
});

app.get("/api/v1/global-blacklist", requireAdminKey, async (req, res) => {
  try {
    const entries = await securityService.listGlobalBlacklist(parseBlacklistQuery(req));

    res.json({
      ok: true,
      entries
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      error: error.message
    });
  }
});

app.get("/api/v1/partner/global-blacklist", requirePartnerKey, async (req, res) => {
  try {
    const entries = await securityService.listGlobalBlacklist({
      ...parseBlacklistQuery(req),
      globalOnly: true
    });

    res.json({
      ok: true,
      entries
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      error: error.message
    });
  }
});

app.post("/api/v1/global-blacklist/manual-block", requireAdminKey, async (req, res) => {
  try {
    const blacklist = await securityService.promoteIpToGlobal({
      ip: req.body?.ip,
      threatId: req.body?.threatId,
      actor: req.body?.actor || "manager-admin",
      reason: req.body?.reason || "manual_manager_api"
    });

    res.json({
      ok: true,
      blacklist
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      error: error.message
    });
  }
});

app.listen(config.port, async () => {
  console.log(`[manager] listening on http://localhost:${config.port}`);

  if (config.discordBotToken) {
    try {
      await discordBot.start();
    } catch (error) {
      console.error("[discord] failed to start bot", error);
    }
  } else {
    console.log("[discord] bot disabled; DISCORD_BOT_TOKEN is not set");
  }

  if (!config.telegramBotToken) {
    console.log("[telegram] notifier disabled; TELEGRAM_BOT_TOKEN is not set");
  }

  if (!securityService.isBillingReady()) {
    console.log("[billing] Lemon Squeezy checkout disabled; paid plans will not open checkout");
  }

  if (!config.partnerApiKeys.length) {
    console.log("[partner-api] export disabled; PARTNER_API_KEYS is optional and not set");
  }
});
