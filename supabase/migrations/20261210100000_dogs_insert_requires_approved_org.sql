-- DOGSRUN: an organization that is not approved must not be able to post dogs (ux-audit J-B2).
--
-- DRAFT. FILE ONLY. Reviewed and applied locally with `supabase migration up --local`.
-- Do NOT run against the hosted project (db push / --linked) without Abel's explicit yes.
--
-- Why: the baseline policy "Shelters insert own dogs" only checked that shelter_id belongs to the caller's own
-- organization (matched on the JWT email). A shelter still "pending" (or "rejected") could therefore insert dogs
-- straight from the browser, and they showed up on the public site. The approval column the app uses everywhere is
-- organizations.approval_status ('pending' | 'approved' | 'rejected'); the older boolean is_approved is not used.
--
-- What changes: the INSERT policy now also requires approval_status = 'approved'. Nothing else changes.
-- UPDATE: dogs has no UPDATE policy (the baseline never had one), so browser UPDATEs are already denied by RLS and
-- edits only go through /api/dogs/update (service role), which now also checks approval in the route.
-- The scraper / sync engine use service_role, which bypasses RLS, so it is unaffected.
-- No REVOKE EXECUTE anywhere (Postgres 17.6.1.104 segfault, ADR-0002); this only replaces one policy.
set local lock_timeout = '3s';
set local statement_timeout = '5s';

drop policy if exists "Shelters insert own dogs" on public.dogs;

create policy "Shelters insert own dogs" on public.dogs
  for insert
  to public
  with check (
    shelter_id in (
      select o.id
      from public.organizations o
      where o.email = (auth.jwt() ->> 'email'::text)
        and o.approval_status = 'approved'
    )
  );
