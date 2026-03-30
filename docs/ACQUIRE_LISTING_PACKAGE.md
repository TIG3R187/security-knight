# Acquire Listing Package

This file is the sale package draft for listing Security Knight as a pre-revenue SaaS asset on Acquire.

It is written for the product in its current state:

- functional multi-tenant SaaS + agent architecture
- customer portal at `/portal/`
- operator dashboard at `/dashboard/`
- agent-based log monitoring on customer VPS machines
- Discord and Telegram delivery
- Supabase-backed threat history and blacklist data
- Lemon Squeezy-ready paid plan checkout flow

Use this as the base listing copy, then replace any placeholders with real numbers before publishing.

## 1. Listing Basics

- Startup name: `Security Knight`
- Category: `SaaS`, `AI`, `Cybersecurity`, `Developer Tools`
- Stage: `Pre-revenue` or `Early revenue` depending on live sales at listing time
- Business model: `B2B SaaS`
- Monetization:
  - `Knight` at `$19/month`
  - `Guardian` at `$49/month`
- Delivery model:
  - central manager SaaS
  - per-server Linux agent
  - shared blacklist / DaaS layer

## 2. One-Line Pitch

Security Knight is a multi-tenant server security SaaS that converts Nginx, Fail2Ban, SSH, and system log noise into readable incident alerts, then turns repeated threat data into a shared bad-IP defense layer across customer fleets.

## 3. Short Public Teaser

Security Knight is a working cybersecurity SaaS for VPS operators, indie SaaS teams, agencies, and managed hosts. It monitors live server logs through lightweight Linux agents, sends readable incident alerts to customer-owned Discord and Telegram destinations, and builds a shared blacklist that can be used as a future data product.

## 4. Full Listing Description

Security Knight is a functional SaaS and DaaS hybrid built for operators who host their own infrastructure and want clearer attack visibility without building a full SOC workflow.

The product has two layers:

1. SaaS layer
- A central manager receives events from lightweight Linux agents installed on customer VPS machines.
- The system watches Nginx, Fail2Ban, SSH auth logs, and selected syslog anomalies.
- Threats are turned into readable stories and delivered to customer-owned Discord and Telegram destinations.
- Customers have a self-serve portal for plan selection, account access, server provisioning, and notification settings.

2. DaaS layer
- IP-based threat events are stored centrally.
- Repeated abuse across multiple clients can be promoted into a shared global blacklist.
- Guardian-tier customers receive shared protection feed updates their agents can apply locally.
- This creates a defensible intelligence asset beyond simple alerting.

The current product includes:

- Node.js / Express manager
- customer portal
- operator dashboard
- Discord bot integration
- Telegram bot integration
- Supabase schema and persistence layer
- Lemon Squeezy-ready checkout flow for paid plans
- Linux agent install scripts and local firewall hook scripts

This is a real, transferable software asset, not just a landing page or un-deployed code repository.

## 5. Problem and Customer

### Problem

Most small operators and hosting-focused teams only notice attacks after manually checking logs, and raw logs are hard to turn into action quickly.

### Customer

Security Knight is built for:

- VPS operators
- indie hackers running production servers
- agencies managing client infrastructure
- small SaaS teams with Linux workloads
- managed service providers and hosts

### Value

Customers get:

- readable incident alerts instead of raw noise
- centralized visibility across multiple servers
- customer-owned Discord and Telegram alert routing
- plan-based protection feeds
- future shared blacklisting value for higher tiers

## 6. Product and Technical Highlights

- Multi-tenant manager and customer portal
- Plan-aware entitlement logic: `Squire`, `Knight`, `Guardian`
- Agent sensors for:
  - `nginx`
  - `fail2ban`
  - `authlog`
  - `syslog`
- Discord and Telegram notification delivery
- AI-ready story generation flow
- Supabase-backed threat and blacklist storage
- Shared blacklist logic and agent sync polling
- Customer account model with per-server API keys
- Railway-friendly manager deployment path

## 7. Why It Is Interesting To A Buyer

- Sits at the intersection of cybersecurity, AI summarization, and infrastructure tooling
- Has a clear niche and a defined buyer profile
- Includes a future data monetization angle through shared blacklist intelligence
- Already has the core product surfaces built:
  - landing and portal
  - customer onboarding
  - operator dashboard
  - agent installer
  - notification channels
  - billing integration path
- Can be improved either as:
  - a standalone SaaS
  - a managed hosting value-add
  - a portfolio product for a cybersecurity buyer

## 8. Revenue and Traction Section

Use the version that matches reality.

### Recommended wording if listing now

- Revenue: `$450-$500 total beta revenue`
- Status: `Early-revenue functional SaaS`
- Customers: `Manual beta / early adopter interest / no scaled subscriber base yet`
- Notes: `Revenue to date comes from early validation and beta-stage interest, not from a mature recurring subscriber base yet.`

### If still truly pre-revenue

- Revenue: `$0`
- Status: `Pre-revenue functional SaaS`
- Customers: `Manual beta / early interest / no paying subscribers yet`
- Notes: `Core product is built and functional, but recurring subscription revenue has not started yet.`

### If you get early traction first

- MRR: `$100-$300 MRR`
- Active customers: `3-8`
- Active monitored servers: `5-20`
- Threat events processed monthly: `500-5,000+`

### Stronger early traction version

- MRR: `$300-$1,000 MRR`
- Active customers: `8-20`
- Active monitored servers: `15-60`
- Threat events processed monthly: `2,000-15,000+`

Do not inflate this section. Acquire reviews early-stage and pre-revenue listings for realism.

## 9. Asking Price Guidance

This section is a recommendation, not a fixed rule.

Because Acquire currently allows functional pre-revenue SaaS listings but notes that most successful pre-revenue listings are priced conservatively, often under `$25,000`, Security Knight should be priced like an early-stage but real software asset, not like a mature SaaS.

Suggested positioning:

- Floor case: `$8,000-$12,000`
  - codebase only
  - rough onboarding
  - no real users
  - no live production proof

- Strong listing case: `$12,000-$18,000`
  - functional product
  - portal, dashboard, manager, and agent all working
  - early beta revenue or strong validation
  - clearer docs and deployment path

- Better buyer-ready case: `$15,000-$22,000`
  - live deployment
  - working portal and checkout
  - clean docs
  - transferable infra setup
  - demo video and buyer-ready handoff

- Stretch case: `$20,000-$35,000`
  - only if you have actual MRR, active customers, and real usage proof

Recommended list price if selling now:

- `List at $14,900` if you want a realistic, buyer-friendly number
- `List at $17,500` if the product is live, polished, and you can show convincing demos and handoff readiness

If listing before meaningful MRR, do not price it like a mature SaaS.

## 10. Reason For Selling


I built Security Knight to validate the idea of combining server-log monitoring, readable incident delivery, and a shared blacklist layer. The core product is now functional, but I want to focus on other projects and would rather hand it off to a buyer who can push distribution, onboarding, and commercialization faster.

## 11. Assets Included In Sale

- source code repository
- brand name `Security Knight`
- design assets and icon
- customer portal
- operator dashboard
- manager backend
- agent code and installer scripts
- Supabase schema
- docs and onboarding docs
- Lemon Squeezy integration path
- deployment notes

Clarify separately whether the following are included or only transferable by reconfiguration:

- domain
- Railway project
- Supabase project
- Discord application
- Telegram bot
- Lemon Squeezy store setup

In most cases, buyers will prefer to connect their own accounts.

## 12. Risks and Incomplete Areas


- still early-stage
- onboarding is better but not fully no-code
- Slack support is not implemented yet
- customer support workflows are not mature yet
- production scale has not yet been heavily battle-tested
- install flow still benefits from a stronger remote bootstrap experience

## 13. Ideal Buyer

Best fit buyers:

- solo operators buying and growing small SaaS products
- hosting providers
- cybersecurity founders who want a head start
- agencies or infra-focused teams with relevant audiences
- existing security tool operators who want a customer-facing log product

## 14. Transition Offer

Recommended transition terms:

- 2-4 weeks async handover support
- one architecture walkthrough call
- one deployment walkthrough call
- one post-transfer support window for urgent blockers

## 15. Suggested Private Listing Fields

### Headline

AI-powered server security SaaS with customer portal, Discord/Telegram alerts, and shared blacklist engine

### Subtitle

Functional pre-revenue cybersecurity SaaS for VPS operators with multi-tenant manager, Linux agent, customer portal, and DaaS-style threat intelligence layer

### Business Summary

Security Knight is a working B2B SaaS that monitors customer server logs through lightweight Linux agents, converts incidents into readable alerts, and routes them to customer-owned Discord and Telegram destinations. The platform also stores repeated bad-IP activity centrally and supports a shared blacklist model for higher-tier customers.

### Tech Stack

- Node.js
- Express
- Supabase
- Discord.js
- Telegram Bot API
- Lemon Squeezy
- Linux agent scripts

### Growth Opportunities

- finish fully no-code bootstrap installer
- add Slack
- add Stripe or deeper billing analytics
- ship polished analytics dashboard
- partner API for shared blacklist export
- target hosting providers and managed service firms

## 16. Demo Video Outline

Record a short 3-5 minute walkthrough:

1. landing page and plan section
2. customer portal signup
3. settings for Discord and Telegram
4. server provisioning and generated install key
5. dashboard / operator view
6. live test event hitting Discord or Telegram
7. shared blacklist / protection feed view

This materially improves buyer confidence.

## 17. Listing Readiness Checklist

Before listing:

- deploy manager publicly
- confirm `/portal/` works on a live domain
- confirm `/dashboard/` works on a live domain
- confirm Lemon Squeezy checkout works
- confirm at least one Discord alert works
- confirm at least one Telegram alert works
- create demo video
- clean docs
- rotate exposed secrets
- prepare buyer handoff notes
