-- pgTAP: only an APPROVED organization may insert dogs from the browser (20261210100000).
-- Run locally with: supabase test db      (local stack only; never --remote)
begin;
select plan(8);

insert into public.organizations (id, name, type, email, approval_status, is_test, is_active) values
  ('00000000-0000-0000-0000-0000000001a1', 'Approved Shelter', 'shelter', 'approved@example.org', 'approved', true, true),
  ('00000000-0000-0000-0000-0000000001a2', 'Pending Shelter',  'shelter', 'pending@example.org',  'pending',  true, true),
  ('00000000-0000-0000-0000-0000000001a3', 'Rejected Shelter', 'shelter', 'rejected@example.org', 'rejected', true, true);
insert into public.unclaimed_shelters (id, name, source, source_status) values
  ('00000000-0000-0000-0000-0000000001c1', 'Scraped Stub', 'approval-test-src', 'approved');

-- an approved shelter can post for itself, but not as someone else
select set_config('request.jwt.claims', '{"role":"authenticated","email":"approved@example.org"}', true);
set local role authenticated;
select lives_ok(
  $$ insert into public.dogs (shelter_id, name) values ('00000000-0000-0000-0000-0000000001a1', 'Approved Dog') $$,
  'an approved shelter can insert its own dog');
select throws_ok(
  $$ insert into public.dogs (shelter_id, name) values ('00000000-0000-0000-0000-0000000001a2', 'Impostor') $$,
  '42501', null, 'an approved shelter cannot insert a dog for another organization');
reset role;

-- a pending shelter cannot post
select set_config('request.jwt.claims', '{"role":"authenticated","email":"pending@example.org"}', true);
set local role authenticated;
select throws_ok(
  $$ insert into public.dogs (shelter_id, name) values ('00000000-0000-0000-0000-0000000001a2', 'Pending Dog') $$,
  '42501', null, 'a pending shelter cannot insert a dog');
reset role;

-- a rejected shelter cannot post
select set_config('request.jwt.claims', '{"role":"authenticated","email":"rejected@example.org"}', true);
set local role authenticated;
select throws_ok(
  $$ insert into public.dogs (shelter_id, name) values ('00000000-0000-0000-0000-0000000001a3', 'Rejected Dog') $$,
  '42501', null, 'a rejected shelter cannot insert a dog');
reset role;

-- anon cannot post at all
set local role anon;
select throws_ok(
  $$ insert into public.dogs (shelter_id, name) values ('00000000-0000-0000-0000-0000000001a1', 'Anon Dog') $$,
  '42501', null, 'anon cannot insert a dog');
reset role;

-- the server (service_role, used by the scraper, sync engine and dog APIs) is unaffected: it can write for a
-- pending organization (the API checks approval itself) and for a scraped stub
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select lives_ok(
  $$ insert into public.dogs (unclaimed_shelter_id, name, source, source_id) values ('00000000-0000-0000-0000-0000000001c1', 'Scraped Dog', 'approval-test-src', 'S1') $$,
  'service_role (the scraper) can still insert a scraped dog');
select lives_ok(
  $$ insert into public.dogs (shelter_id, name) values ('00000000-0000-0000-0000-0000000001a2', 'Server Dog') $$,
  'service_role can still insert for any organization');
reset role;

select is((select count(*)::int from public.dogs where name in ('Pending Dog', 'Rejected Dog', 'Impostor', 'Anon Dog')), 0,
  'no dog from an unapproved, impostor or anonymous insert exists');

select * from finish();
rollback;
