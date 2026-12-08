-- DOGSRUN claimable shelter profiles (plan: vault 100 - Projects/DOGSRUN/PLAN-claimable-profiles.md)
--
-- DRAFT. FILE ONLY. Reviewed and applied locally with `supabase db reset`.
-- Do NOT run against the hosted project (db push / --linked) without Abel's explicit yes.
--
-- Design notes
-- * An unclaimed shelter is NOT an organization and NOT an auth user. It is a public-info stub.
-- * dogs.shelter_id stays a real FK to organizations (ON DELETE CASCADE, unchanged). An imported dog is
--   owned by exactly ONE of: a real organization, or an unclaimed shelter (CHECK below).
-- * New tables get row level security from the existing `ensure_rls` event trigger, with no policies,
--   so only the service-role key can touch them. All writes go through API routes (repo rule).
-- * Columns added to dogs are readable by anyone through the existing "Rescues see available dogs"
--   policy, so only public-safe values go there. Internal data lives in separate tables.
-- * Removal means hiding (dogs.status), never deleting an organization (CASCADE would delete its dogs).

-- Fail fast instead of queueing behind live traffic on the dogs table (Squawk: require-lock-timeout).
set lock_timeout = '5s';
set statement_timeout = '60s';

-- 1. Unclaimed shelters (one row per scraped source/shelter)
create table public.unclaimed_shelters (
  id                      uuid primary key default gen_random_uuid(),
  name                    text not null,
  website_url             text,
  city                    text,
  state                   text,
  public_contact_email    text,                       -- the shelter's PUBLIC adoption contact only
  phone                   text,
  source                  text not null unique,       -- adapter key, e.g. 'acct-shelterluv'
  source_status           text not null default 'pending_approval'
                          check (source_status in ('pending_approval', 'approved', 'paused', 'opted_out')),
  approved_by             text,
  approved_at             timestamptz,
  opted_out_at            timestamptz,                -- permanent opt-out registry: never scrape/list/email again
  opt_out_note            text,
  last_run_at             timestamptz,
  last_ok_at              timestamptz,                -- drives the public "last checked" label
  last_reported_total     integer,                    -- count the source itself reports (scrape self-check)
  consecutive_failures    integer not null default 0,
  claimed_org_id          uuid references public.organizations (id) on delete set null,
  claimed_at              timestamptz,
  created_at              timestamptz not null default now()
);
alter table public.unclaimed_shelters enable row level security;

-- 2. dogs: a second possible owner, plus source tracking and "needs rescue" flags
alter table public.dogs alter column shelter_id drop not null;

alter table public.dogs
  add column unclaimed_shelter_id uuid,
  add column source               text,
  add column source_id            text,
  add column source_url           text,
  add column photo_source_url     text,               -- original image URL; photo_url points at our copy
  add column last_checked_at      timestamptz,
  add column needs_rescue         boolean not null default false,
  add column needs_rescue_note    text,
  add column needs_rescue_by      date;

-- Squawk (constraint-missing-not-valid / adding-foreign-key-constraint): on a live table add constraints
-- NOT VALID first (brief lock), then VALIDATE (scans without blocking writes).
alter table public.dogs
  add constraint dogs_unclaimed_shelter_id_fkey
  foreign key (unclaimed_shelter_id) references public.unclaimed_shelters (id) on delete restrict not valid;
alter table public.dogs validate constraint dogs_unclaimed_shelter_id_fkey;

alter table public.dogs
  add constraint dogs_exactly_one_owner
  check ((shelter_id is not null) <> (unclaimed_shelter_id is not null)) not valid;
alter table public.dogs validate constraint dogs_exactly_one_owner;

-- source and source_id travel together: the unique index below ignores NULLs, so a half-set pair
-- would allow duplicate scraped dogs.
alter table public.dogs
  add constraint dogs_source_pair
  check ((source is null) = (source_id is null)) not valid;
alter table public.dogs validate constraint dogs_source_pair;

create unique index dogs_source_unique on public.dogs (source, source_id) where source is not null;
create index dogs_unclaimed_shelter_idx on public.dogs (unclaimed_shelter_id) where unclaimed_shelter_id is not null;

-- 3. The existing import_queue (previous migration) must be able to point at a stub too
alter table public.import_queue
  add column unclaimed_shelter_id uuid references public.unclaimed_shelters (id) on delete restrict;

-- every queue row has exactly one owner: a real shelter, or an unclaimed stub
alter table public.import_queue
  add constraint import_queue_exactly_one_owner
  check (num_nonnulls(shelter_id, unclaimed_shelter_id) = 1);

-- 4. Claims: a person asks to take over a stub; a human approves
create table public.claims (
  id                  uuid primary key default gen_random_uuid(),
  unclaimed_shelter_id uuid not null references public.unclaimed_shelters (id) on delete cascade,
  org_id              uuid references public.organizations (id) on delete set null,  -- claimant's registered org
  claimant_name       text,
  claimant_email      text not null,
  domain_match        boolean,                         -- claimant email domain == shelter website domain
  status              text not null default 'pending'
                      check (status in ('pending', 'approved', 'rejected', 'disputed')),
  notes               text,
  decided_by          text,
  decided_at          timestamptz,
  created_at          timestamptz not null default now()
);
alter table public.claims enable row level security;
-- at most one approved claim per shelter; two competing pending claims are marked 'disputed' by the app
create unique index claims_one_approved on public.claims (unclaimed_shelter_id) where status = 'approved';

-- 5. Rescue requests on a dog ("Ask about this dog")
create table public.rescue_requests (
  id                 uuid primary key default gen_random_uuid(),
  dog_id             uuid not null references public.dogs (id) on delete cascade,
  rescue_id          uuid not null references public.organizations (id) on delete cascade,
  message            text,
  shelter_emailed_at timestamptz,
  created_at         timestamptz not null default now(),
  constraint rescue_requests_dog_rescue_unique unique (dog_id, rescue_id)
);
alter table public.rescue_requests enable row level security;

-- 6. Outreach log and email suppression list (STOP replies, opt-outs)
create table public.outreach_log (
  id                   uuid primary key default gen_random_uuid(),
  unclaimed_shelter_id uuid references public.unclaimed_shelters (id) on delete set null,
  kind                 text not null check (kind in ('first_notice', 'dog_request', 'followup')),
  to_email             text not null,
  provider_message_id  text,
  status               text not null default 'sent',
  sent_at              timestamptz not null default now()
);
alter table public.outreach_log enable row level security;
create index outreach_log_shelter_idx on public.outreach_log (unclaimed_shelter_id, sent_at desc);

create table public.email_suppressions (
  -- normalized: the CHECK makes a case/space variant impossible, so a lower-cased lookup always matches
  email      text primary key check (email = lower(btrim(email))),
  reason     text not null default 'stop',
  created_at timestamptz not null default now()
);
alter table public.email_suppressions enable row level security;

-- 7. Claim transfer: one transaction moves a stub's dogs to the claiming organization
create or replace function public.transfer_claimed_shelter(p_unclaimed_shelter_id uuid, p_org_id uuid)
  returns integer
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  moved integer;
  stub  public.unclaimed_shelters%rowtype;
begin
  -- Guard INSIDE the function. Do NOT revoke EXECUTE from anon/authenticated instead: on the local
  -- Postgres 17.6.1.104 image (same version the hosted project reports) calling a function the caller
  -- may not execute segfaults the server. A granted-but-guarded function fails with a normal error.
  -- Only a verified service_role JWT claim passes. (current_user is useless here: inside a SECURITY
  -- DEFINER function it is the owner.) For manual maintenance, set the claim:
  --   select set_config('request.jwt.claims', '{"role":"service_role"}', true);
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  -- Lock the stub first: two concurrent transfers (or a transfer racing a new dog, see dogs_guard)
  -- serialize here, and the loser sees claimed_org_id set and raises.
  select * into stub from public.unclaimed_shelters where id = p_unclaimed_shelter_id for update;
  if not found then
    raise exception 'unclaimed shelter % not found', p_unclaimed_shelter_id;
  end if;
  if stub.source_status = 'opted_out' then
    raise exception 'unclaimed shelter % has opted out', p_unclaimed_shelter_id;
  end if;
  if stub.claimed_org_id is not null then
    raise exception 'unclaimed shelter % is already claimed', p_unclaimed_shelter_id;
  end if;

  if not exists (select 1 from public.organizations
                  where id = p_org_id and type = 'shelter' and approval_status = 'approved') then
    raise exception 'organization % is not an approved shelter', p_org_id;
  end if;

  -- a human must have approved this exact claim
  if not exists (select 1 from public.claims
                  where unclaimed_shelter_id = p_unclaimed_shelter_id and org_id = p_org_id and status = 'approved') then
    raise exception 'no approved claim for shelter % by organization %', p_unclaimed_shelter_id, p_org_id;
  end if;

  update public.dogs
     set shelter_id = p_org_id, unclaimed_shelter_id = null
   where unclaimed_shelter_id = p_unclaimed_shelter_id;
  get diagnostics moved = row_count;

  update public.import_queue set shelter_id = p_org_id, unclaimed_shelter_id = null
   where unclaimed_shelter_id = p_unclaimed_shelter_id;

  update public.unclaimed_shelters
     set claimed_org_id = p_org_id, claimed_at = now()
   where id = p_unclaimed_shelter_id;

  return moved;
end;
$$;

-- Intentionally NO revoke (see the guard above). Default EXECUTE for PUBLIC stays; the body rejects non-server callers.
-- Known limit: the guard trusts request.jwt.claims. Over the REST API that claim comes from the verified
-- token, but a session with direct SQL access can set it for itself. Never expose a SQL-injectable path.

-- 8. dogs guard (trigger functions cannot be called directly, so none of the EXECUTE trouble above applies)
-- (a) The public API role "authenticated" may insert its own dogs (existing policy, no column limits).
--     It must not be able to set scraper-only columns: squat a real (source, source_id) so the genuine
--     import fails, or spoof the public needs_rescue flags. current_user is the invoking role here (the
--     function is not SECURITY DEFINER) and cannot be forged from inside a session, unlike the JWT claim.
-- (b) A claimed stub accepts no new dogs. for share conflicts with the transfer's for update.
create function public.dogs_guard() returns trigger
  language plpgsql
  set search_path = public
as $$
declare
  claimed uuid;
  touched boolean;
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      touched := num_nonnulls(new.unclaimed_shelter_id, new.source, new.source_id, new.source_url,
                              new.photo_source_url, new.last_checked_at, new.needs_rescue_note,
                              new.needs_rescue_by) > 0 or new.needs_rescue;
    else
      touched := (new.unclaimed_shelter_id, new.source, new.source_id, new.source_url, new.photo_source_url,
                  new.last_checked_at, new.needs_rescue, new.needs_rescue_note, new.needs_rescue_by)
        is distinct from
                 (old.unclaimed_shelter_id, old.source, old.source_id, old.source_url, old.photo_source_url,
                  old.last_checked_at, old.needs_rescue, old.needs_rescue_note, old.needs_rescue_by);
    end if;
    if touched then
      raise exception 'forbidden' using errcode = '42501';
    end if;
  end if;

  if new.unclaimed_shelter_id is not null
     and (tg_op = 'INSERT' or new.unclaimed_shelter_id is distinct from old.unclaimed_shelter_id) then
    select claimed_org_id into claimed from public.unclaimed_shelters
     where id = new.unclaimed_shelter_id for share;
    if claimed is not null then
      raise exception 'unclaimed shelter % is already claimed', new.unclaimed_shelter_id;
    end if;
  end if;
  return new;
end;
$$;

create trigger dogs_guard before insert or update on public.dogs
  for each row execute function public.dogs_guard();

-- 9. The opt-out registry is permanent: an opted-out stub can neither leave that status nor be deleted.
--    Undoing an opt-out takes a deliberate migration that drops this trigger.
create function public.unclaimed_shelters_keep_opt_out() returns trigger
  language plpgsql
  set search_path = ''
as $$
begin
  if old.source_status = 'opted_out' and (tg_op = 'DELETE' or new.source_status <> 'opted_out') then
    raise exception 'unclaimed shelter % opted out; the opt-out is permanent', old.id;
  end if;
  return case tg_op when 'DELETE' then old else new end;
end;
$$;

create trigger unclaimed_shelters_keep_opt_out before update or delete on public.unclaimed_shelters
  for each row execute function public.unclaimed_shelters_keep_opt_out();

-- 10. RLS never gates TRUNCATE, and TRUNCATE ... CASCADE follows foreign keys. The Supabase default grants
--     give anon/authenticated these table privileges on every new table; internal tables need none of them.
--     (Table revokes are safe; only revoking EXECUTE on functions crashes this Postgres image.)
--     The five baseline tables carry the same grants: a separate, reviewed hardening migration.
revoke truncate, references, trigger on
  public.unclaimed_shelters, public.claims, public.rescue_requests,
  public.outreach_log, public.email_suppressions
  from anon, authenticated;
