-- DOGSRUN continuous scraping — Phase 0–1 (docs/continuous-scraping-plan.md §7).
--
-- MIGRATION FILE ONLY. Do NOT run against the hosted project without Abel's explicit yes.
-- Applies after 20261208062118_baseline_remote_schema.sql (it references organizations and dogs).
-- Reviewed 2026-12-08 (vault: 100 - Projects/DOGSRUN/REVIEW-import-queue-migration.md); never applied
-- to the hosted database.
--
-- Both tables get row level security from the baseline's `ensure_rls` event trigger, with no policies,
-- so only the service-role key can use them. All writes go through API routes with the service-role
-- key, per repo rules. Admin policies and the /admin/import-queue UI are Phase 1.
-- The owner rule (exactly one of shelter_id / unclaimed_shelter_id) is added in
-- 20261209100000_claimable_profiles.sql, where the second owner column is created.
create table public.import_queue (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  source_id text not null,
  source_url text not null,
  -- a queue row is meaningless without its shelter, so it goes with the organization
  shelter_id uuid references public.organizations (id) on delete cascade,
  payload jsonb not null,
  status text not null default 'pending_review'
    check (status in ('pending_review', 'approved', 'rejected', 'possible_duplicate')),
  -- never block deleting a dog because a review row points at it
  possible_duplicate_of uuid references public.dogs (id) on delete set null,
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (source, source_id)
);
create index import_queue_status_created_idx on public.import_queue (status, created_at);

create table public.sync_runs (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  dogs_seen int not null default 0,
  dogs_new int not null default 0,
  dogs_updated int not null default 0,
  dogs_removed int not null default 0,
  status text not null default 'running'
    check (status in ('running', 'ok', 'failed', 'blocked')),
  error text
);
create index sync_runs_source_started_idx on public.sync_runs (source, started_at desc);

-- RLS never gates TRUNCATE and TRUNCATE ... CASCADE follows foreign keys; internal tables need no such grants.
revoke truncate, references, trigger, maintain on public.import_queue, public.sync_runs from anon, authenticated;
