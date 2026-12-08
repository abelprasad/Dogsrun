-- pgTAP tests for the claimable shelter profiles schema (20261209*_*.sql).
-- Run locally with: supabase test db      (local stack only; never --remote)
begin;
select plan(23);

-- fixtures (rolled back at the end)
insert into public.organizations (id, name, type, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'Real Shelter',  'shelter', 's@example.org'),
  ('00000000-0000-0000-0000-0000000000b1', 'A Rescue',      'rescue',  'r@example.org');
insert into public.unclaimed_shelters (id, name, source) values
  ('00000000-0000-0000-0000-0000000000c1', 'Stub Shelter', 'stub-src');
insert into public.dogs (id, unclaimed_shelter_id, name, source, source_id, status) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000c1', 'Rex', 'stub-src', 'D1', 'available');
insert into public.import_queue (id, source, source_id, source_url, payload, unclaimed_shelter_id) values
  ('00000000-0000-0000-0000-0000000000e1', 'stub-src', 'Q1', 'http://x', '{}', '00000000-0000-0000-0000-0000000000c1');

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
insert into public.claims (unclaimed_shelter_id, claimant_email, status)
  values ('00000000-0000-0000-0000-0000000000c1', 'a@x.org', 'approved');
select throws_ok(
  $$ insert into public.claims (unclaimed_shelter_id, claimant_email, status)
     values ('00000000-0000-0000-0000-0000000000c1', 'b@x.org', 'approved') $$,
  '23505', null, 'a second approved claim on the same shelter is rejected');

-- 5. public access: anon can read a listed dog but none of the internal tables
set local role anon;
select is((select count(*)::int from public.dogs where source_id = 'D1'), 1, 'anon can read an available imported dog');
select is((select count(*)::int from public.unclaimed_shelters), 0, 'anon cannot read unclaimed_shelters');
select is((select count(*)::int from public.claims),             0, 'anon cannot read claims');
select is((select count(*)::int from public.import_queue),       0, 'anon cannot read import_queue');
-- the transfer function must refuse non-server callers WITHOUT a permission error
-- (calling a function the role may not EXECUTE segfaults this Postgres image; see DOGSRUN LEARNINGS)
select throws_ok(
  $$ select public.transfer_claimed_shelter('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1') $$,
  '42501', 'forbidden', 'anon cannot run the claim transfer');
reset role;

-- 6. claim transfer (service role) moves dogs and queue rows, and refuses non-shelters
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select throws_ok(
  $$ select public.transfer_claimed_shelter('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1') $$,
  'P0001', null, 'claim transfer refuses a rescue organization');
select is(
  public.transfer_claimed_shelter('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1'),
  1, 'claim transfer moves the stub''s dog');
select ok(
  (select shelter_id = '00000000-0000-0000-0000-0000000000a1' and unclaimed_shelter_id is null
     from public.import_queue where source_id = 'Q1'),
  'claim transfer also moves the stub''s queue rows');

select * from finish();
rollback;
