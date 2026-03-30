const PLAN_DEFINITIONS = {
  squire: {
    id: "squire",
    name: "Squire",
    priceUsdMonthly: 0,
    maxServers: 1,
    aiStories: false,
    channels: {
      discord: true,
      telegram: false
    },
    localProtection: false,
    sharedBlacklist: false,
    partnerApi: false,
    dashboard: "basic_list",
    support: "community"
  },
  knight: {
    id: "knight",
    name: "Knight",
    priceUsdMonthly: 19,
    maxServers: 5,
    aiStories: true,
    channels: {
      discord: true,
      telegram: true
    },
    localProtection: true,
    sharedBlacklist: false,
    partnerApi: false,
    dashboard: "war_map",
    support: "email"
  },
  guardian: {
    id: "guardian",
    name: "Guardian",
    priceUsdMonthly: 49,
    maxServers: 20,
    aiStories: true,
    channels: {
      discord: true,
      telegram: true
    },
    localProtection: true,
    sharedBlacklist: true,
    partnerApi: true,
    dashboard: "analytics_history",
    support: "setup_call"
  }
};

export function normalizePlan(plan) {
  return PLAN_DEFINITIONS[plan] ? plan : "guardian";
}

export function getPlanFeatures(plan) {
  return PLAN_DEFINITIONS[normalizePlan(plan)];
}

export function listPlans() {
  return Object.values(PLAN_DEFINITIONS);
}
