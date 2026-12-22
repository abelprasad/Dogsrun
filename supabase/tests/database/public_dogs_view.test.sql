-- pgTAP tests for public.public_dogs (20261209200000_public_dogs_view.sql).
-- Run locally with: supabase test db      (local stack only; never --remote)
begin;
select plan(16);

-- fixtures (rolled back at the end)
insert into public.organizations (id, name, type, email, approval_status, is_test, is_active, city, state) values
  ('00000000-0000-0000-0000-0000000000a1', 'Live Shelter',     'shelter', 'live@example.org',   'approved', false, true,  'Philadelphia', 'PA'),
  ('00000000-0000-0000-0000-0000000000a2', 'Test Shelter',     'shelter', 'test@example.org',   'approved', true,  true,  'Nowhere',      'ZZ'),
  ('00000000-0000-0000-0000-0000000000a3', 'Inactive Shelter', 'shelter', 'off@example.org',    'approved', false, false, 'Nowhere',      'ZZ');
insert into public.unclaimed_shelters (id, name, source, source_status, city, state, website_url) values
  ('00000000-0000-0000-0000-0000000000c1', 'Approved Stub', 'ok-src',   'approved',         'Philadelphia', 'PA', 'https://ok.example.org'),
  ('00000000-0000-0000-0000-0000000000c2', 'Pending Stub',  'pend-src', 'pending_approval', 'Philadelphia', 'PA', null),
  ('00000000-0000-0000-0000-0000000000c3', 'Paused Stub',   'pause-src','paused',           'Philadelphia', 'PA', null);
insert into public.dogs (id, shelter_id, unclaimed_shelter_id, name, source, source_id, hidden_at) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000a1', null, 'OrgDog',        null, null, null),
  ('00000000-0000-0000-0000-0000000000d2', null, '00000000-0000-0000-0000-0000000000c1', 'ApprovedStubDog','ok-src', '1', null),
  ('00000000-0000-0000-0000-0000000000d3', null, '00000000-0000-0000-0000-0000000000c2', 'PendingStubDog', 'pend-src', '1', null),
  ('00000000-0000-0000-0000-0000000000d4', null, '00000000-0000-0000-0000-0000000000c3', 'PausedStubDog',  'pause-src', '1', null),
  ('00000000-0000-0000-0000-0000000000d5', null, '00000000-0000-0000-0000-0000000000c1', 'HiddenStubDog',  'ok-src', '2', now()),
  ('00000000-0000-0000-0000-0000000000d6', '00000000-0000-0000-0000-0000000000a2', null, 'TestOrgDog',     null, null, null),
  ('00000000-0000-0000-0000-0000000000d7', '00000000-0000-0000-0000-0000000000a3', null, 'InactiveOrgDog', null, null, null),
  ('00000000-0000-0000-0000-0000000000d8', '00000000-0000-0000-0000-0000000000a1', null, 'HiddenOrgDog',   null, null, now());

-- approval: only an approved organization's dogs are listed, and a later rejection removes them
insert into public.organizations (id, name, type, email, approval_status, is_test, is_active) values
  ('00000000-0000-0000-0000-0000000000a4', 'Pending Shelter', 'shelter', 'pend@example.org', 'pending',  false, true),
  ('00000000-0000-0000-0000-0000000000a5', 'Later Rejected',  'shelter', 'rej@example.org',  'approved', false, true);
insert into public.dogs (shelter_id, name) values
  ('00000000-0000-0000-0000-0000000000a4', 'PendingOrgDog'),
  ('00000000-0000-0000-0000-0000000000a5', 'RejectedOrgDog');
select is((select count(*)::int from public.public_dogs where name = 'PendingOrgDog'), 0, 'a dog of a pending organization is not published');
select is((select count(*)::int from public.public_dogs where name = 'RejectedOrgDog'), 1, 'published while the organization is approved');
update public.organizations set approval_status = 'rejected' where id = '00000000-0000-0000-0000-0000000000a5';
select is((select count(*)::int from public.public_dogs where name = 'RejectedOrgDog'), 0, 'a rejected organization''s dogs disappear');

-- what is published
select is((select count(*)::int from public.public_dogs where name = 'OrgDog'),         1, 'a dog of an active, non-test organization is published');
select is((select count(*)::int from public.public_dogs where name = 'ApprovedStubDog'),1, 'a dog of an approved stub is published');
select is((select count(*)::int from public.public_dogs where name = 'PendingStubDog'), 0, 'a dog of a pending stub is not published');
select is((select count(*)::int from public.public_dogs where name = 'PausedStubDog'),  0, 'a dog of a paused stub is not published');
select is((select count(*)::int from public.public_dogs where name = 'HiddenStubDog'),  0, 'a hidden stub dog is not published');
select is((select count(*)::int from public.public_dogs where name = 'HiddenOrgDog'),   0, 'a hidden organization dog is not published');
select is((select count(*)::int from public.public_dogs where name = 'TestOrgDog'),     0, 'a dog of a test organization is not published');
select is((select count(*)::int from public.public_dogs where name = 'InactiveOrgDog'),0, 'a dog of an inactive organization is not published');

-- who the public sees as the owner
select is((select owner_name from public.public_dogs where name = 'OrgDog'),          'Live Shelter',  'organization dog: owner is the organization');
select is((select owner_name from public.public_dogs where name = 'ApprovedStubDog'), 'Approved Stub', 'stub dog: owner is the stub');
select is((select listed_from_public_info from public.public_dogs where name = 'ApprovedStubDog'), true, 'stub dogs are flagged as listed from public info');

-- server-only: the public API roles cannot reach it
set local role anon;
select throws_ok($$ select count(*) from public.public_dogs $$, '42501', null, 'anon cannot read public_dogs');
reset role;
set local role authenticated;
select throws_ok($$ select count(*) from public.public_dogs $$, '42501', null, 'authenticated cannot read public_dogs');
reset role;

select * from finish();
rollback;
