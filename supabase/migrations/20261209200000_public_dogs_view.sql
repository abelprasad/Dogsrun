-- DOGSRUN: one place that says which dogs are publicly listed, and who the public sees as the owner.
--
-- DRAFT. FILE ONLY. Reviewed and applied locally with `supabase db reset`.
-- Do NOT run against the hosted project (db push / --linked) without Abel's explicit yes.
--
-- Why: a dog is owned by an organization OR by an unclaimed-shelter stub (20261209100000). Server pages read
-- with the service role, which bypasses the "Hide unpublished and hidden dogs" policy, so every public query
-- would otherwise need to repeat the publish rule (and a forgotten copy leaks unapproved scraped data).
-- Public server code reads this view instead of `dogs` for anything shown to the public or sent in a digest.
--
-- Published = not hidden AND ( owned by an active, non-test organization OR owned by an APPROVED stub ).
-- Server-only: anon and authenticated get no access (the public API must not reach it; security_invoker means
-- it would be RLS-filtered anyway). Table-level revokes are safe on this Postgres image (only function EXECUTE
-- revokes crash it).
-- Note: `d.*` is expanded when the view is created. A column added to dogs later is not in the view until it
-- is re-created.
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
    (o.id is not null and o.is_test = false and o.is_active = true)
    or (u.id is not null and u.source_status = 'approved')
  );

revoke all on public.public_dogs from anon, authenticated;
