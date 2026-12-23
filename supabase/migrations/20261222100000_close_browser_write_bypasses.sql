-- DOGSRUN: close the browser write paths that skip server validation, and require approval in public_dogs.
--
-- DRAFT. FILE ONLY. Reviewed and applied locally with `supabase db reset`.
-- Do NOT run against the hosted project (db push / --linked) without Abel's explicit yes.
--
-- Why:
--  * "Orgs can update themselves" limited rows, not columns, so a pending organization could set its own
--    approval_status, type, is_active or is_test straight from the browser.
--  * "Shelters insert own dogs" let an approved shelter skip the validation in /api/dogs/create.
--  * "Rescues manage own criteria" was FOR ALL, so a rescue could skip /api/criteria/save validation.
--    It is also the only SELECT policy on that table, so it is replaced by a SELECT-only one, not just dropped
--    (the criteria and welcome pages read criteria with the user's own session).
--  * public_dogs ignored approval_status, so a shelter rejected after approval kept its dogs public.
--
-- The app already writes all three tables through API routes with the service role, which bypasses RLS.
-- No REVOKE EXECUTE anywhere (Postgres 17.6.1.104 segfault, ADR-0002).
set local lock_timeout = '3s';
set local statement_timeout = '5s';

drop policy if exists "Orgs can update themselves" on public.organizations;

drop policy if exists "Shelters insert own dogs" on public.dogs;

drop policy if exists "Rescues manage own criteria" on public.rescue_criteria;
create policy "Rescues read own criteria" on public.rescue_criteria
  for select
  to public
  using (
    rescue_id in (
      select o.id
      from public.organizations o
      where o.email = (auth.jwt() ->> 'email'::text)
    )
  );

-- Drop and recreate, not `create or replace`: columns were added to dogs after the view was first created, so
-- `d.*` now expands to a different column list and replace would fail. The runner applies this file in one
-- transaction, so readers never see the view missing.
drop view if exists public.public_dogs;
create view public.public_dogs with (security_invoker = true) as
select
  d.*,
  coalesce(o.name,  u.name)  as owner_name,
  coalesce(o.city,  u.city)  as owner_city,
  coalesce(o.state, u.state) as owner_state,
  (d.unclaimed_shelter_id is not null) as listed_from_public_info,
  u.website_url as owner_website_url
from public.dogs d
left join public.organizations     o on o.id = d.shelter_id
left join public.unclaimed_shelters u on u.id = d.unclaimed_shelter_id
where d.hidden_at is null
  and (
    (o.id is not null and o.is_test = false and o.is_active = true and o.approval_status = 'approved')
    or (u.id is not null and u.source_status = 'approved')
  );

revoke all on public.public_dogs from anon, authenticated;
