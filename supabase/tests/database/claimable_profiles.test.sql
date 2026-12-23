-- pgTAP tests for the claimable shelter profiles schema (20261209*_*.sql).
-- Run locally with: supabase test db      (local stack only; never --remote)
begin;
select plan(70);

-- fixtures (rolled back at the end)
insert into public.organizations (id, name, type, email, approval_status) values
  ('00000000-0000-0000-0000-0000000000a1', 'Real Shelter',    'shelter', 's@example.org', 'approved'),
  ('00000000-0000-0000-0000-0000000000a2', 'Pending Shelter', 'shelter', 'p@example.org', 'pending'),
  ('00000000-0000-0000-0000-0000000000b1', 'A Rescue',        'rescue',  'r@example.org', 'approved');
insert into public.unclaimed_shelters (id, name, source, source_status) values
  ('00000000-0000-0000-0000-0000000000c1', 'Stub Shelter',   'stub-src',   'approved'),
  ('00000000-0000-0000-0000-0000000000c2', 'Opted-out Stub', 'optout-src', 'opted_out'),
  ('00000000-0000-0000-0000-0000000000c3', 'Stub For Pending Org', 'c3-src', 'approved'),
  ('00000000-0000-0000-0000-0000000000c4', 'Stub With No Claim',   'c4-src', 'approved');
insert into public.dogs (id, unclaimed_shelter_id, name, source, source_id, status) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000c1', 'Rex', 'stub-src', 'D1', 'available');
insert into public.import_queue (id, source, source_id, source_url, payload, unclaimed_shelter_id) values
  ('00000000-0000-0000-0000-0000000000e1', 'stub-src', 'Q1', 'http://x', '{}', '00000000-0000-0000-0000-0000000000c1');

-- publication fixtures: dogs of a pending stub, of a stub that opted out after listing, a hidden dog, and an org dog
insert into public.unclaimed_shelters (id, name, source, source_status) values
  ('00000000-0000-0000-0000-0000000000c5', 'Pending Stub', 'pend-src', 'pending_approval'),
  ('00000000-0000-0000-0000-0000000000c6', 'Later Opted-out Stub', 'later-src', 'approved');
insert into public.dogs (id, unclaimed_shelter_id, name, source, source_id, status) values
  ('00000000-0000-0000-0000-0000000000d5', '00000000-0000-0000-0000-0000000000c5', 'PendingDog', 'pend-src', 'P1', 'available'),
  ('00000000-0000-0000-0000-0000000000d6', '00000000-0000-0000-0000-0000000000c6', 'OptedOutDog', 'later-src', 'L1', 'available');
update public.unclaimed_shelters set source_status = 'opted_out', opted_out_at = now()
  where id = '00000000-0000-0000-0000-0000000000c6';
insert into public.dogs (id, unclaimed_shelter_id, name, source, source_id, status, hidden_at) values
  ('00000000-0000-0000-0000-0000000000d7', '00000000-0000-0000-0000-0000000000c4', 'HiddenDog', 'c4-src', 'H1', 'available', now());
insert into public.dogs (id, shelter_id, name, status) values
  ('00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000a1', 'OrgDog', 'available');

-- 1. structure
select has_table('public', 'unclaimed_shelters', 'unclaimed_shelters exists');
select has_table('public', 'claims',              'claims exists');
select has_table('public', 'rescue_requests',     'rescue_requests exists');
select has_table('public', 'outreach_log',        'outreach_log exists');
select has_table('public', 'email_suppressions',  'email_suppressions exists');
select col_is_null('public', 'dogs', 'shelter_id', 'dogs.shelter_id is nullable (stub-owned dogs)');

-- 2. one owner per dog, no duplicate imports, stubs with dogs cannot be deleted
select throws_ok(
  $$ insert into public.dogs (shelter_id, unclaimed_shelter_id, name)
     values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c1', 'Both') $$,
  '23514', null, 'a dog cannot have two owners');
select throws_ok($$ insert into public.dogs (name) values ('Orphan') $$,
  '23514', null, 'a dog must have an owner');
select throws_ok(
  $$ insert into public.dogs (unclaimed_shelter_id, name, source, source_id)
     values ('00000000-0000-0000-0000-0000000000c1', 'Dup', 'stub-src', 'D1') $$,
  '23505', null, 'the same source + source_id cannot be imported twice');
select throws_ok(
  $$ delete from public.unclaimed_shelters where id = '00000000-0000-0000-0000-0000000000c1' $$,
  '23503', null, 'a stub that still has dogs cannot be deleted');

-- 3. import_queue / sync_runs guards
select throws_ok(
  $$ insert into public.import_queue (source, source_id, source_url, payload, status, unclaimed_shelter_id)
     values ('stub-src', 'Q2', 'http://x', '{}', 'banana', '00000000-0000-0000-0000-0000000000c1') $$,
  '23514', null, 'import_queue rejects an unknown status');
select throws_ok(
  $$ insert into public.import_queue (source, source_id, source_url, payload) values ('stub-src', 'Q3', 'http://x', '{}') $$,
  '23514', null, 'import_queue rows need an owner');
select throws_ok(
  $$ insert into public.import_queue (source, source_id, source_url, payload, shelter_id, unclaimed_shelter_id)
     values ('stub-src', 'Q4', 'http://x', '{}', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c1') $$,
  '23514', null, 'import_queue rows cannot have two owners');
select throws_ok($$ insert into public.sync_runs (source, status) values ('stub-src', 'banana') $$,
  '23514', null, 'sync_runs rejects an unknown status');

-- 4. claims: at most one approved claim per shelter
insert into public.claims (unclaimed_shelter_id, org_id, claimant_email, status) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'a@x.org', 'approved'),
  ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000a2', 'p@x.org', 'approved');
select throws_ok(
  $$ insert into public.claims (unclaimed_shelter_id, claimant_email, status)
     values ('00000000-0000-0000-0000-0000000000c1', 'b@x.org', 'approved') $$,
  '23505', null, 'a second approved claim on the same shelter is rejected');

-- 4b. data-integrity checks
select throws_ok(
  $$ insert into public.dogs (unclaimed_shelter_id, name, source) values ('00000000-0000-0000-0000-0000000000c1', 'HalfA', 'x') $$,
  '23514', null, 'a dog with source but no source_id is rejected (would dodge the unique index)');
select throws_ok(
  $$ insert into public.dogs (unclaimed_shelter_id, name, source_id) values ('00000000-0000-0000-0000-0000000000c1', 'HalfB', 'x') $$,
  '23514', null, 'a dog with source_id but no source is rejected');
select throws_ok($$ insert into public.email_suppressions (email) values ('Owner@X.com') $$,
  '23514', null, 'suppressed emails must be stored lower-case (a STOP cannot be bypassed by case)');
select throws_like(
  $$ update public.unclaimed_shelters set source_status = 'approved' where id = '00000000-0000-0000-0000-0000000000c2' $$,
  '%permanent%', 'an opt-out cannot be reversed');
select throws_like(
  $$ delete from public.unclaimed_shelters where id = '00000000-0000-0000-0000-0000000000c2' $$,
  '%permanent%', 'an opted-out stub cannot be deleted');
select throws_ok($$ insert into public.email_suppressions (email) values ('a@x.test' || chr(9)) $$,
  '23514', null, 'a trailing tab is rejected (btrim only strips spaces)');
select throws_ok($$ insert into public.email_suppressions (email) values ('a@x.test' || chr(10)) $$,
  '23514', null, 'a trailing newline is rejected');
select throws_ok($$ insert into public.email_suppressions (email) values ('a@x.test' || chr(160)) $$,
  '23514', null, 'a trailing no-break space is rejected');
select throws_like(
  $$ update public.unclaimed_shelters set source = 'renamed-src' where id = '00000000-0000-0000-0000-0000000000c2' $$,
  '%permanent%', 'an opted-out stub cannot be renamed (its source is the registry key)');
select throws_like(
  $$ update public.unclaimed_shelters set opt_out_note = 'edited' where id = '00000000-0000-0000-0000-0000000000c2' $$,
  '%permanent%', 'the opt-out evidence cannot be rewritten');
select throws_like(
  $$ update public.unclaimed_shelters set id = '00000000-0000-0000-0000-0000000000cc' where id = '00000000-0000-0000-0000-0000000000c2' $$,
  '%permanent%', 'an opted-out stub keeps its id');
select throws_ok(
  $$ update public.unclaimed_shelters set claimed_org_id = '00000000-0000-0000-0000-0000000000a1' where id = '00000000-0000-0000-0000-0000000000c4' $$,
  '23514', null, 'claimed_org_id cannot be set without claimed_at (the guards read claimed_at)');
select lives_ok(
  $$ update public.unclaimed_shelters set last_run_at = now() where id = '00000000-0000-0000-0000-0000000000c2' $$,
  'unrelated columns of an opted-out stub stay writable');
select throws_like($$ truncate public.unclaimed_shelters cascade $$,
  '%permanent%', 'TRUNCATE cannot wipe the opt-out registry');
select throws_like($$ truncate public.organizations cascade $$,
  '%permanent%', 'TRUNCATE ... CASCADE from organizations cannot reach the registry either');

-- 4c. anon/authenticated hold no TRUNCATE on internal tables
select is(has_table_privilege('anon',          'public.claims',       'TRUNCATE'), false, 'anon cannot TRUNCATE claims');
select is(has_table_privilege('authenticated', 'public.claims',       'TRUNCATE'), false, 'authenticated cannot TRUNCATE claims');
select is(has_table_privilege('anon',          'public.import_queue', 'TRUNCATE'), false, 'anon cannot TRUNCATE import_queue');
select is(has_table_privilege('anon',          'public.claims', 'MAINTAIN'), false, 'anon cannot LOCK/VACUUM/ANALYZE claims (PG17 MAINTAIN)');
select is(has_table_privilege('authenticated', 'public.import_queue', 'MAINTAIN'), false, 'authenticated cannot LOCK/VACUUM/ANALYZE import_queue');
select throws_like(
  $$ insert into public.dogs (unclaimed_shelter_id, name) values ('00000000-0000-0000-0000-0000000000c2', 'Zombie') $$,
  '%opted out%', 'an opted-out stub accepts no new dogs');
select throws_like(
  $$ insert into public.import_queue (source, source_id, source_url, payload, unclaimed_shelter_id)
     values ('optout-src', 'Q1', 'http://x', '{}', '00000000-0000-0000-0000-0000000000c2') $$,
  '%opted out%', 'an opted-out stub accepts no new queue rows');

-- 4d. a registered shelter (authenticated; dogs policies match on the JWT email) cannot touch scraper-only dog columns
-- the browser has no INSERT or UPDATE policy on dogs (writes go through the API); add both for this rolled-back
-- test so the guard trigger stays covered if a policy ever comes back
create policy tmp_insert_own_dogs on public.dogs for insert to authenticated with check (
  shelter_id in (select id from public.organizations where email = (auth.jwt() ->> 'email')));
create policy tmp_update_own_dogs on public.dogs for update to authenticated using (
  shelter_id in (select id from public.organizations where email = (auth.jwt() ->> 'email')));
select set_config('request.jwt.claims', '{"role":"authenticated","email":"s@example.org"}', true);
set local role authenticated;
select throws_ok(
  $$ insert into public.dogs (shelter_id, name, source, source_id) values ('00000000-0000-0000-0000-0000000000a1', 'Squat', 'stub-src', 'Z9') $$,
  '42501', 'forbidden', 'a shelter cannot squat a source/source_id');
select throws_ok(
  $$ insert into public.dogs (shelter_id, name, needs_rescue) values ('00000000-0000-0000-0000-0000000000a1', 'Spoof', true) $$,
  '42501', 'forbidden', 'a shelter cannot set needs_rescue');
select is((select count(*)::int from public.dogs where name = 'PendingDog'),  0, 'authenticated cannot read a dog of a pending stub');
select is((select count(*)::int from public.dogs where source_id = 'D1'),     1, 'authenticated (a rescue) can read a dog of an approved stub');
select throws_ok(
  $$ insert into public.dogs (shelter_id, name, hidden_at) values ('00000000-0000-0000-0000-0000000000a1', 'HideMe', now()) $$,
  '42501', 'forbidden', 'a shelter cannot set hidden_at');
select lives_ok(
  $$ insert into public.dogs (id, shelter_id, name) values ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000a1', 'Own Dog') $$,
  'a shelter can still add its own plain dog');
select throws_ok(
  $$ update public.dogs set needs_rescue = true where id = '00000000-0000-0000-0000-0000000000d2' $$,
  '42501', 'forbidden', 'a shelter cannot flip needs_rescue on its own dog');
select lives_ok(
  $$ update public.dogs set name = 'Renamed' where id = '00000000-0000-0000-0000-0000000000d2' $$,
  'a shelter can still rename its own dog');
reset role;

-- the server (service_role) may set them
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select lives_ok(
  $$ insert into public.dogs (unclaimed_shelter_id, name, source, source_id, needs_rescue)
     values ('00000000-0000-0000-0000-0000000000c1', 'Imported', 'stub-src', 'D2', true) $$,
  'service_role can import a dog with scraper columns');
reset role;

-- 5. public access: anon can read a listed dog but none of the internal tables
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select is((select count(*)::int from public.dogs where source_id = 'D1'), 1, 'anon can read an available imported dog');
select is((select count(*)::int from public.dogs where name = 'PendingDog'),  0, 'anon cannot read a dog of a pending (unapproved) stub');
select is((select count(*)::int from public.dogs where name = 'OptedOutDog'), 0, 'anon cannot read a dog of a stub that opted out');
select is((select count(*)::int from public.dogs where name = 'HiddenDog'),   0, 'anon cannot read a hidden dog');
select is((select count(*)::int from public.dogs where name = 'OrgDog'),      1, 'anon still reads a normal organization dog');
select is((select count(*)::int from public.unclaimed_shelters), 0, 'anon cannot read unclaimed_shelters');
select is((select count(*)::int from public.claims),             0, 'anon cannot read claims');
select is((select count(*)::int from public.import_queue),       0, 'anon cannot read import_queue');
-- the transfer function must refuse non-server callers WITHOUT a permission error
-- (calling a function the role may not EXECUTE segfaults this Postgres image; see DOGSRUN LEARNINGS)
select throws_ok(
  $$ select public.transfer_claimed_shelter('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1') $$,
  '42501', 'forbidden', 'anon cannot run the claim transfer');
reset role;

-- 6. claim transfer (service role): preconditions, then the happy path
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select throws_like(
  $$ select public.transfer_claimed_shelter('00000000-0000-0000-0000-00000000ffff', '00000000-0000-0000-0000-0000000000a1') $$,
  '%not found%', 'transfer refuses an unknown stub');
select throws_like(
  $$ select public.transfer_claimed_shelter('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000a1') $$,
  '%opted out%', 'transfer refuses an opted-out stub');
select throws_like(
  $$ select public.transfer_claimed_shelter('00000000-0000-0000-0000-0000000000c4', '00000000-0000-0000-0000-0000000000a1') $$,
  '%no approved claim%', 'transfer refuses a stub with no approved claim');
insert into public.claims (unclaimed_shelter_id, org_id, claimant_email, status)
  values ('00000000-0000-0000-0000-0000000000c5', '00000000-0000-0000-0000-0000000000a1', 'pend@x.org', 'approved');
select throws_like(
  $$ select public.transfer_claimed_shelter('00000000-0000-0000-0000-0000000000c5', '00000000-0000-0000-0000-0000000000a1') $$,
  '%not approved%', 'transfer refuses a stub whose source was never approved (it would publish its dogs)');
select throws_like(
  $$ select public.transfer_claimed_shelter('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1') $$,
  '%not an approved shelter%', 'transfer refuses a rescue organization');
select throws_like(
  $$ select public.transfer_claimed_shelter('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000a2') $$,
  '%not an approved shelter%', 'transfer refuses a pending (unapproved) organization');
select is(
  public.transfer_claimed_shelter('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1'),
  2, 'claim transfer moves the stub''s dogs (Rex and Imported)');
select ok(
  (select shelter_id = '00000000-0000-0000-0000-0000000000a1' and unclaimed_shelter_id is null
     from public.import_queue where source_id = 'Q1'),
  'claim transfer also moves the stub''s queue rows');
select throws_like(
  $$ select public.transfer_claimed_shelter('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1') $$,
  '%already claimed%', 'a second transfer on the same stub is refused');
select throws_like(
  $$ insert into public.dogs (unclaimed_shelter_id, name) values ('00000000-0000-0000-0000-0000000000c1', 'Late') $$,
  '%already claimed%', 'a claimed stub accepts no new dogs');

select throws_like(
  $$ insert into public.import_queue (source, source_id, source_url, payload, unclaimed_shelter_id)
     values ('stub-src', 'Q9', 'http://x', '{}', '00000000-0000-0000-0000-0000000000c1') $$,
  '%already claimed%', 'a claimed stub accepts no new queue rows');
select throws_like(
  $$ update public.claims set status = 'rejected'
      where unclaimed_shelter_id = '00000000-0000-0000-0000-0000000000c1' and status = 'approved' $$,
  '%cannot change%', 'the approved claim of a claimed stub cannot be rejected afterwards');
select throws_like(
  $$ delete from public.claims where unclaimed_shelter_id = '00000000-0000-0000-0000-0000000000c1' and status = 'approved' $$,
  '%cannot change%', 'the approved claim of a claimed stub cannot be deleted either');
select throws_like($$ truncate public.claims $$,
  '%cannot be truncated%', 'TRUNCATE cannot wipe approved claims of claimed stubs');
select throws_like(
  $$ delete from public.organizations where id = '00000000-0000-0000-0000-0000000000a1' $$,
  '%cannot change%', 'an organization that claimed a stub cannot be deleted (it would un-claim the stub)');

select * from finish();
rollback;
