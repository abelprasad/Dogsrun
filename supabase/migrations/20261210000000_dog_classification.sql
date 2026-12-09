-- Dog classification (internal data quality): breed_canonical, breed_group, size_class, age_group.
-- Plan: vault DOGSRUN/PLAN-dog-classification. Computed by the app (src/lib/classify.ts) and written only by
-- service_role (sync engine, dog APIs, scripts/backfill-classification.ts). Nothing here is shown to visitors.
--
-- Safe on the live ~1,435 row table:
--  * ADD COLUMN with no default is a catalog-only change (no table rewrite).
--  * CHECK constraints are added NOT VALID (no scan, brief lock) and then VALIDATEd (scan under SHARE UPDATE
--    EXCLUSIVE, which does not block reads or writes). All values are NULL now, so validation passes.
--  * lock_timeout makes a blocked ALTER fail fast instead of queueing behind a long transaction.
--  * Idempotent: add column if not exists; constraints and the guard are checked/replaced.
--  * No REVOKE EXECUTE on any function (Postgres 17.6.1.104 segfault, ADR-0002). The guard below is replaced in
--    place and keeps its default grants.
set local lock_timeout = '3s';

alter table public.dogs
  add column if not exists breed_canonical text,
  add column if not exists breed_group     text,
  add column if not exists size_class      text,
  add column if not exists age_group       text;

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.dogs'::regclass and conname = 'dogs_breed_group_check') then
    alter table public.dogs add constraint dogs_breed_group_check check (
      breed_group is null or breed_group in
        ('terrier', 'herding', 'hound', 'working', 'sporting', 'toy', 'non-sporting', 'mixed', 'unknown')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.dogs'::regclass and conname = 'dogs_size_class_check') then
    alter table public.dogs add constraint dogs_size_class_check check (
      size_class is null or size_class in ('small', 'medium', 'large', 'xlarge', 'unknown')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.dogs'::regclass and conname = 'dogs_age_group_check') then
    alter table public.dogs add constraint dogs_age_group_check check (
      age_group is null or age_group in ('puppy', 'young', 'adult', 'senior', 'unknown')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.dogs'::regclass and conname = 'dogs_breed_canonical_check') then
    alter table public.dogs add constraint dogs_breed_canonical_check check (
      breed_canonical is null or btrim(breed_canonical) <> '') not valid;
  end if;
end $$;

alter table public.dogs validate constraint dogs_breed_group_check;
alter table public.dogs validate constraint dogs_size_class_check;
alter table public.dogs validate constraint dogs_age_group_check;
alter table public.dogs validate constraint dogs_breed_canonical_check;

-- The table is small (about a thousand rows), so a plain CREATE INDEX is instant and can run inside the migration
-- transaction (CONCURRENTLY cannot).
-- squawk-ignore require-concurrent-index-creation
create index if not exists dogs_breed_group_idx on public.dogs (breed_group);
-- squawk-ignore require-concurrent-index-creation
create index if not exists dogs_size_class_idx on public.dogs (size_class);
-- squawk-ignore require-concurrent-index-creation
create index if not exists dogs_age_group_idx on public.dogs (age_group);

-- dogs_guard (20261209100000): the API roles may not set scraper-owned columns. The four classification columns
-- join that list, so a shelter's own UPDATE policy cannot write them from the browser; only service_role can.
-- Same function, same trigger, same grants; only the column lists grow.
create or replace function public.dogs_guard() returns trigger
  language plpgsql
  set search_path = public
as $$
declare
  touched boolean;
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      touched := num_nonnulls(new.unclaimed_shelter_id, new.source, new.source_id, new.source_url,
                              new.photo_source_url, new.last_checked_at, new.needs_rescue_note,
                              new.needs_rescue_by, new.hidden_at,
                              new.breed_canonical, new.breed_group, new.size_class, new.age_group) > 0
                 or new.needs_rescue;
    else
      touched := (new.unclaimed_shelter_id, new.source, new.source_id, new.source_url, new.photo_source_url,
                  new.last_checked_at, new.needs_rescue, new.needs_rescue_note, new.needs_rescue_by, new.hidden_at,
                  new.breed_canonical, new.breed_group, new.size_class, new.age_group)
        is distinct from
                 (old.unclaimed_shelter_id, old.source, old.source_id, old.source_url, old.photo_source_url,
                  old.last_checked_at, old.needs_rescue, old.needs_rescue_note, old.needs_rescue_by, old.hidden_at,
                  old.breed_canonical, old.breed_group, old.size_class, old.age_group);
    end if;
    if touched then
      raise exception 'forbidden' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;
