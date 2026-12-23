-- pgTAP: the browser roles cannot write organizations or rescue_criteria (20261222100000).
-- Run locally with: supabase test db      (local stack only; never --remote)
begin;
select plan(10);

insert into public.organizations (id, name, type, email, approval_status, is_test, is_active) values
  ('00000000-0000-0000-0000-0000000002a1', 'Pending Shelter', 'shelter', 'p@example.org', 'pending',  false, true),
  ('00000000-0000-0000-0000-0000000002a2', 'A Rescue',        'rescue',  'r@example.org', 'approved', false, true);
insert into public.rescue_criteria (rescue_id, states_served) values
  ('00000000-0000-0000-0000-0000000002a2', array['PA']);

-- A denied UPDATE matches zero rows instead of raising, so run it and then check the row as the owner of the table.
select set_config('request.jwt.claims', '{"role":"authenticated","email":"p@example.org"}', true);
set local role authenticated;
update public.organizations set approval_status = 'approved', type = 'rescue', is_test = true, is_active = false
  where id = '00000000-0000-0000-0000-0000000002a1';
select is((select count(*)::int from public.organizations where id = '00000000-0000-0000-0000-0000000002a1'), 1,
  'a pending org can still read itself');
reset role;

select is((select approval_status from public.organizations where id = '00000000-0000-0000-0000-0000000002a1'),
  'pending', 'a pending org cannot approve itself');
select is((select type from public.organizations where id = '00000000-0000-0000-0000-0000000002a1'),
  'shelter', 'a pending org cannot change its type');
select is((select is_test from public.organizations where id = '00000000-0000-0000-0000-0000000002a1'),
  false, 'a pending org cannot change is_test');
select is((select is_active from public.organizations where id = '00000000-0000-0000-0000-0000000002a1'),
  true, 'a pending org cannot change is_active');

select set_config('request.jwt.claims', '{"role":"authenticated","email":"r@example.org"}', true);
set local role authenticated;
select is((select count(*)::int from public.rescue_criteria), 1, 'a rescue can read its own criteria');
update public.rescue_criteria set states_served = null;
delete from public.rescue_criteria;
select is((select states_served from public.rescue_criteria), array['PA'],
  'a rescue cannot update or delete criteria from the browser');
select throws_ok(
  $$ insert into public.rescue_criteria (rescue_id) values ('00000000-0000-0000-0000-0000000002a2') $$,
  '42501', null, 'a rescue cannot insert criteria from the browser');
reset role;

select set_config('request.jwt.claims', '{"role":"authenticated","email":"p@example.org"}', true);
set local role authenticated;
select is((select count(*)::int from public.rescue_criteria), 0, 'another org cannot read those criteria');
reset role;

set local role service_role;
select lives_ok(
  $$ update public.organizations set approval_status = 'approved' where id = '00000000-0000-0000-0000-0000000002a1' $$,
  'the server (service_role) can still approve');
reset role;

select * from finish();
rollback;
