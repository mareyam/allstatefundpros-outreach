-- Allstate Fund Pros Outreach — Database Schema
-- Run this against the NEW Supabase project only.
-- Never run against the existing CRM database.

-- SMS Campaigns
create table if not exists sms_campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  status text not null default 'draft' check (status in ('draft','active','paused','completed')),
  morning_message text not null default '',
  evening_message text not null default '',
  morning_time time not null default '09:00',
  evening_time time not null default '16:00',
  daily_limit int not null default 5000,
  batch_size int not null default 100,
  batch_delay_ms int not null default 1000,
  response_window_hours int not null default 48,
  total_uploaded int not null default 0,
  total_eligible int not null default 0,
  sendillo_from_number text not null default '',
  csv_filename text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- SMS Campaign Contacts (temporary — cleaned up after response window)
create table if not exists sms_campaign_contacts (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references sms_campaigns(id) on delete cascade,
  phone text not null,
  first_name text,
  last_name text,
  extra_data jsonb,
  morning_sent boolean not null default false,
  morning_sent_at timestamptz,
  morning_provider_id text,
  morning_status text not null default 'pending',
  evening_sent boolean not null default false,
  evening_sent_at timestamptz,
  evening_provider_id text,
  evening_status text not null default 'pending',
  reply_status text not null default 'none',
  eligible boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists idx_campaign_contacts_campaign on sms_campaign_contacts(campaign_id);
create index if not exists idx_campaign_contacts_phone on sms_campaign_contacts(phone);
create index if not exists idx_campaign_contacts_eligible on sms_campaign_contacts(campaign_id, eligible);
create index if not exists idx_campaign_contacts_morning on sms_campaign_contacts(campaign_id, morning_sent) where eligible = true;
create index if not exists idx_campaign_contacts_evening on sms_campaign_contacts(campaign_id, evening_sent) where eligible = true;
create unique index if not exists idx_campaign_contacts_unique on sms_campaign_contacts(campaign_id, phone);

-- SMS Messages (log of every SMS sent/received)
create table if not exists sms_messages (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid references sms_campaigns(id) on delete set null,
  contact_id uuid references sms_campaign_contacts(id) on delete set null,
  direction text not null check (direction in ('outbound','inbound')),
  phone text,
  body text not null,
  provider_id text,
  status text not null default 'pending',
  send_type text check (send_type in ('morning','evening')),
  created_at timestamptz not null default now()
);
create unique index if not exists idx_sms_messages_provider on sms_messages(provider_id) where provider_id is not null;
create index if not exists idx_sms_messages_campaign on sms_messages(campaign_id);

-- SMS Replies
create table if not exists sms_replies (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid references sms_campaigns(id) on delete set null,
  contact_id uuid references sms_campaign_contacts(id) on delete set null,
  phone text not null,
  body text not null,
  classification text not null default 'other',
  classified_by text not null default 'keyword',
  provider_id text,
  processed boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists idx_sms_replies_provider on sms_replies(provider_id) where provider_id is not null;
create index if not exists idx_sms_replies_campaign on sms_replies(campaign_id);

-- SMS Suppressions (permanent — never auto-deleted)
create table if not exists sms_suppressions (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique,
  reason text not null check (reason in ('stop','unsubscribe','complaint')),
  source_campaign_id uuid references sms_campaigns(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Qualified Contacts (people who replied positively — permanent)
create table if not exists qualified_contacts (
  id uuid primary key default gen_random_uuid(),
  phone text not null,
  first_name text,
  last_name text,
  reply_body text,
  reply_date timestamptz,
  source_campaign_id uuid references sms_campaigns(id) on delete set null,
  extra_data jsonb,
  status text not null default 'new' check (status in ('new','contacted','converted')),
  created_at timestamptz not null default now()
);
create index if not exists idx_qualified_contacts_phone on qualified_contacts(phone);

-- SMS Delivery Events
create table if not exists sms_delivery_events (
  id uuid primary key default gen_random_uuid(),
  message_id uuid references sms_messages(id) on delete set null,
  provider_id text,
  event_type text not null,
  raw_payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- Voice Call Lists
create table if not exists voice_call_lists (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  status text not null default 'active' check (status in ('active','paused','completed')),
  assistant_id text not null,
  phone_number_id text not null,
  total_contacts int not null default 0,
  completed_calls int not null default 0,
  created_at timestamptz not null default now()
);

-- Voice Call List Contacts
create table if not exists voice_call_list_contacts (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references voice_call_lists(id) on delete cascade,
  phone text not null,
  name text,
  extra_data jsonb,
  status text not null default 'pending' check (status in ('pending','calling','completed','failed','skipped')),
  attempts int not null default 0,
  max_attempts int not null default 3,
  last_attempt_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_call_list_contacts_list on voice_call_list_contacts(list_id);
create index if not exists idx_call_list_contacts_status on voice_call_list_contacts(list_id, status);

-- Voice Calls
create table if not exists voice_calls (
  id uuid primary key default gen_random_uuid(),
  list_id uuid references voice_call_lists(id) on delete set null,
  contact_id uuid references voice_call_list_contacts(id) on delete set null,
  vapi_call_id text unique,
  phone text not null,
  assistant_id text not null,
  phone_number_id text not null,
  status text not null default 'queued',
  duration_seconds int,
  ended_reason text,
  outcome text,
  recording_url text,
  stereo_recording_url text,
  transcript text,
  cost decimal,
  created_at timestamptz not null default now(),
  ended_at timestamptz
);
create index if not exists idx_voice_calls_list on voice_calls(list_id);
create index if not exists idx_voice_calls_vapi on voice_calls(vapi_call_id);

-- Voice Call Events
create table if not exists voice_call_events (
  id uuid primary key default gen_random_uuid(),
  call_id uuid references voice_calls(id) on delete set null,
  vapi_call_id text not null,
  event_type text not null,
  raw_payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- App Settings
create table if not exists app_settings (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  value jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

-- Job Queue
create table if not exists job_queue (
  id uuid primary key default gen_random_uuid(),
  type text not null,
  campaign_id uuid references sms_campaigns(id) on delete set null,
  status text not null default 'pending' check (status in ('pending','running','completed','failed')),
  payload jsonb not null default '{}',
  attempts int not null default 0,
  max_attempts int not null default 3,
  last_error text,
  locked_at timestamptz,
  locked_by text,
  scheduled_for timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_job_queue_status on job_queue(status, scheduled_for);
