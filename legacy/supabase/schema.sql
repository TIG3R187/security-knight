create extension if not exists pgcrypto;

create table if not exists clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  api_key text not null unique,
  discord_channel_id text,
  telegram_chat_id text,
  plan text not null default 'guardian',
  account_code text,
  enabled boolean not null default true,
  last_seen_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint clients_plan_check check (plan in ('squire', 'knight', 'guardian'))
);

alter table clients
  add column if not exists telegram_chat_id text;

alter table clients
  add column if not exists plan text not null default 'guardian';

alter table clients
  add column if not exists account_code text;

alter table clients
  add column if not exists enabled boolean not null default true;

alter table clients
  add column if not exists last_seen_at timestamptz;

alter table clients
  drop constraint if exists clients_plan_check;

alter table clients
  add constraint clients_plan_check
  check (plan in ('squire', 'knight', 'guardian'));

create index if not exists clients_account_code_idx on clients(account_code);
create index if not exists clients_enabled_idx on clients(enabled);
create index if not exists clients_last_seen_at_idx on clients(last_seen_at);

create table if not exists customer_accounts (
  id uuid primary key default gen_random_uuid(),
  account_code text not null unique,
  company_name text not null,
  contact_email text not null,
  plan text not null default 'squire',
  discord_channel_id text,
  telegram_chat_id text,
  portal_access_token text not null unique,
  billing_status text not null default 'manual_active',
  billing_provider text not null default 'manual',
  billing_customer_id text,
  billing_subscription_id text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint customer_accounts_plan_check check (plan in ('squire', 'knight', 'guardian'))
);

alter table customer_accounts
  add column if not exists discord_channel_id text;

alter table customer_accounts
  add column if not exists telegram_chat_id text;

alter table customer_accounts
  add column if not exists billing_status text not null default 'manual_active';

alter table customer_accounts
  add column if not exists billing_provider text not null default 'manual';

alter table customer_accounts
  add column if not exists billing_customer_id text;

alter table customer_accounts
  add column if not exists billing_subscription_id text;

alter table customer_accounts
  drop constraint if exists customer_accounts_plan_check;

alter table customer_accounts
  add constraint customer_accounts_plan_check
  check (plan in ('squire', 'knight', 'guardian'));

create index if not exists customer_accounts_contact_email_idx on customer_accounts(contact_email);
create index if not exists customer_accounts_plan_idx on customer_accounts(plan);

create table if not exists billing_sessions (
  id uuid primary key default gen_random_uuid(),
  session_token text not null unique,
  company_name text not null,
  contact_email text not null,
  requested_plan text not null,
  first_server_name text,
  status text not null default 'pending',
  checkout_url text,
  account_code text,
  portal_access_token text,
  lemon_order_id text,
  lemon_subscription_id text,
  lemon_customer_id text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint billing_sessions_requested_plan_check check (requested_plan in ('knight', 'guardian'))
);

alter table billing_sessions
  add column if not exists checkout_url text;

alter table billing_sessions
  add column if not exists account_code text;

alter table billing_sessions
  add column if not exists portal_access_token text;

alter table billing_sessions
  add column if not exists lemon_order_id text;

alter table billing_sessions
  add column if not exists lemon_subscription_id text;

alter table billing_sessions
  add column if not exists lemon_customer_id text;

alter table billing_sessions
  drop constraint if exists billing_sessions_requested_plan_check;

alter table billing_sessions
  add constraint billing_sessions_requested_plan_check
  check (requested_plan in ('knight', 'guardian'));

create index if not exists billing_sessions_contact_email_idx on billing_sessions(contact_email);
create index if not exists billing_sessions_status_idx on billing_sessions(status);

create table if not exists cancellation_feedback (
  id uuid primary key default gen_random_uuid(),
  account_code text not null,
  contact_email text,
  plan text,
  reduced_noise boolean,
  would_recommend boolean,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists cancellation_feedback_account_code_idx on cancellation_feedback(account_code);
create index if not exists cancellation_feedback_created_at_idx on cancellation_feedback(created_at);

create table if not exists global_blacklist (
  ip text primary key,
  status text not null default 'observed' check (status in ('observed', 'global', 'manual_global')),
  occurrence_count integer not null default 0,
  distinct_client_count integer not null default 0,
  client_ids uuid[] not null default '{}',
  first_seen_at timestamptz,
  last_seen_at timestamptz,
  last_report_source text,
  last_reason text,
  global_threat boolean not null default false,
  manually_blocked boolean not null default false,
  manually_blocked_by text,
  manually_blocked_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists threat_events (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients(id) on delete cascade,
  client_name text not null,
  source text not null check (source in ('nginx', 'fail2ban', 'authlog', 'syslog')),
  ip text,
  status_code integer,
  raw_log text not null,
  matched_at timestamptz not null,
  story text not null,
  is_global_threat boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

alter table threat_events
  alter column ip drop not null;

alter table threat_events
  drop constraint if exists threat_events_source_check;

alter table threat_events
  add constraint threat_events_source_check
  check (source in ('nginx', 'fail2ban', 'authlog', 'syslog'));

create index if not exists threat_events_ip_idx on threat_events(ip);
create index if not exists threat_events_client_id_idx on threat_events(client_id);
create index if not exists threat_events_matched_at_idx on threat_events(matched_at);

insert into clients (id, name, api_key, discord_channel_id, plan, account_code, enabled)
values (
  '11111111-1111-1111-1111-111111111111',
  'Knight',
  'sk-dev-key',
  '',
  'guardian',
  'demo-account',
  true
)
on conflict (api_key) do nothing;
