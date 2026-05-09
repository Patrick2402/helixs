-- Organizations (tenants)
create table organizations (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  slug        text unique not null,
  created_at  timestamptz not null default now()
);

alter table organizations enable row level security;

-- User profiles linked to auth.users
create table profiles (
  id          uuid primary key references auth.users on delete cascade,
  org_id      uuid references organizations on delete cascade,
  full_name   text,
  role        text not null default 'member',
  created_at  timestamptz not null default now()
);

alter table profiles enable row level security;

-- AWS accounts registered by organizations
create table aws_accounts (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references organizations on delete cascade,
  account_id      text not null,
  account_alias   text,
  role_arn        text not null,
  external_id     text,
  status          text not null default 'pending',
  last_scanned_at timestamptz,
  created_at      timestamptz not null default now(),
  unique (org_id, account_id)
);

alter table aws_accounts enable row level security;

-- Findings from IAM analysis
create table findings (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references organizations on delete cascade,
  account_id  uuid not null references aws_accounts on delete cascade,
  type        text not null,
  severity    text not null,
  title       text not null,
  description text,
  resource    text,
  metadata    jsonb,
  status      text not null default 'open',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table findings enable row level security;

create index findings_org_id_idx on findings (org_id);
create index findings_account_id_idx on findings (account_id);
create index findings_severity_idx on findings (severity);
create index findings_status_idx on findings (status);

-- IAM snapshots
create table iam_snapshots (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references organizations on delete cascade,
  account_id  uuid not null references aws_accounts on delete cascade,
  users       jsonb not null default '[]',
  roles       jsonb not null default '[]',
  policies    jsonb not null default '[]',
  groups      jsonb not null default '[]',
  scanned_at  timestamptz not null default now()
);

alter table iam_snapshots enable row level security;

create index iam_snapshots_account_id_idx on iam_snapshots (account_id);

-- RLS Policies

create policy "org members can read own org"
  on organizations for select
  using (id in (select org_id from profiles where id = auth.uid()));

create policy "users can read own profile"
  on profiles for select
  using (id = auth.uid());

create policy "users can update own profile"
  on profiles for update
  using (id = auth.uid());

create policy "org members can read profiles"
  on profiles for select
  using (org_id in (select org_id from profiles where id = auth.uid()));

create policy "org members can read aws accounts"
  on aws_accounts for select
  using (org_id in (select org_id from profiles where id = auth.uid()));

create policy "org members can insert aws accounts"
  on aws_accounts for insert
  with check (org_id in (select org_id from profiles where id = auth.uid()));

create policy "org members can update aws accounts"
  on aws_accounts for update
  using (org_id in (select org_id from profiles where id = auth.uid()));

create policy "org members can read findings"
  on findings for select
  using (org_id in (select org_id from profiles where id = auth.uid()));

create policy "org members can update findings"
  on findings for update
  using (org_id in (select org_id from profiles where id = auth.uid()));

create policy "org members can read iam snapshots"
  on iam_snapshots for select
  using (org_id in (select org_id from profiles where id = auth.uid()));

-- Auto-update updated_at on findings
create or replace function update_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger findings_updated_at
  before update on findings
  for each row execute function update_updated_at();
