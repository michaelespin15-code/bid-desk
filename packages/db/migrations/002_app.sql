create table company (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  trades text[] not null default '{}',
  can_post_bond boolean not null default false,
  licenses text not null default '',
  created_at timestamptz not null default now()
);

-- one company per user; the name is kept here so history needs no read of the login tables
create table member (
  user_id text primary key references "user"(id) on delete cascade,
  company_id uuid not null references company(id) on delete cascade,
  role text not null check (role in ('owner', 'reviewer')),
  name text not null,
  created_at timestamptz not null default now()
);

create table invite (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references company(id) on delete cascade,
  role text not null check (role in ('owner', 'reviewer')),
  created_by text not null references "user"(id),
  expires_at timestamptz not null,
  used_at timestamptz
);

create table notice (
  id text primary key,
  agency text not null,
  title text not null,
  category text,
  method text,
  pin text,
  start_date date,
  official_due_at text,
  text text not null,
  created_at timestamptz not null default now()
);
create index notice_pin on notice (pin);

create table run (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references company(id) on delete cascade,
  notice_id text not null references notice(id),
  status text not null default 'queued'
    check (status in ('queued', 'running', 'waiting', 'done', 'failed')),
  model text,
  tool_calls jsonb not null default '[]',
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  cost_usd numeric(10, 6) not null default 0,
  seconds numeric(10, 3) not null default 0,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, company_id)
);
-- a second worker cannot start (and pay for) the same notice while one is live
create unique index run_one_live on run (company_id, notice_id) where status in ('queued', 'running');

create table review (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references company(id) on delete cascade,
  notice_id text not null references notice(id),
  run_id uuid,
  findings jsonb not null,
  suggestion text not null check (suggestion in ('bid', 'skip', 'ask_city')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'corrected')),
  version integer not null default 1,
  created_at timestamptz not null default now(),
  unique (company_id, notice_id),
  unique (id, company_id),
  -- foreign keys ignore row-level security, so the company is part of the key
  foreign key (run_id, company_id) references run (id, company_id)
);

create table decision (
  id bigint generated always as identity primary key,
  company_id uuid not null,
  review_id uuid not null,
  user_id text not null references "user"(id),
  user_name text not null,
  action text not null check (action in ('approve', 'correct')),
  from_version integer not null,
  previous_findings jsonb not null,
  previous_suggestion text not null,
  findings jsonb not null,
  suggestion text not null,
  created_at timestamptz not null default now(),
  unique (review_id, from_version),
  foreign key (review_id, company_id) references review (id, company_id) on delete cascade
);
