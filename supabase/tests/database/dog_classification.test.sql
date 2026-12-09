-- pgTAP tests for 20261210000000_dog_classification.sql.
-- Run locally with: supabase test db      (local stack only; never --remote)
begin;
select plan(21);

select has_column('public', 'dogs', 'breed_canonical', 'dogs.breed_canonical exists');
select has_column('public', 'dogs', 'breed_group', 'dogs.breed_group exists');
select has_column('public', 'dogs', 'size_class', 'dogs.size_class exists');
select has_column('public', 'dogs', 'age_group', 'dogs.age_group exists');
select col_is_null('public', 'dogs', 'breed_group', 'a not-yet-classified dog is allowed (NULL)');
select has_index('public', 'dogs', 'dogs_breed_group_idx', 'index on breed_group');
select has_index('public', 'dogs', 'dogs_size_class_idx', 'index on size_class');
select has_index('public', 'dogs', 'dogs_age_group_idx', 'index on age_group');

-- fixtures (rolled back at the end)
insert into public.organizations (id, name, type, email, approval_status) values
  ('00000000-0000-0000-0000-0000000000a1', 'Real Shelter', 'shelter', 's@example.org', 'approved');
insert into public.dogs (id, shelter_id, name) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000a1', 'Plain Dog');

-- CHECK constraints (the table owner role here, so only the constraints are in play)
select lives_ok($$ update public.dogs set breed_canonical = 'Boxer', breed_group = 'working', size_class = 'large', age_group = 'adult' where id = '00000000-0000-0000-0000-0000000000d1' $$,
  'valid values are accepted');
select throws_ok($$ update public.dogs set breed_group = 'poodle' where id = '00000000-0000-0000-0000-0000000000d1' $$, '23514', null, 'bad breed_group is refused');
select throws_ok($$ update public.dogs set size_class = 'huge' where id = '00000000-0000-0000-0000-0000000000d1' $$, '23514', null, 'bad size_class is refused');
select throws_ok($$ update public.dogs set age_group = 'old' where id = '00000000-0000-0000-0000-0000000000d1' $$, '23514', null, 'bad age_group is refused');
select throws_ok($$ update public.dogs set breed_canonical = '  ' where id = '00000000-0000-0000-0000-0000000000d1' $$, '23514', null, 'blank breed_canonical is refused');
select lives_ok($$ update public.dogs set breed_canonical = null, breed_group = null, size_class = null, age_group = null where id = '00000000-0000-0000-0000-0000000000d1' $$,
  'NULL (not yet classified) is accepted');

-- the baseline has no UPDATE policy on dogs (edits go through the API); add one for this rolled-back test so the
-- UPDATE branch of the guard is exercised
create policy tmp_update_own_dogs on public.dogs for update to authenticated using (
  shelter_id in (select id from public.organizations where email = (auth.jwt() ->> 'email')));
select set_config('request.jwt.claims', '{"role":"authenticated","email":"s@example.org"}', true);
set local role authenticated;
select throws_ok($$ insert into public.dogs (shelter_id, name, breed_group) values ('00000000-0000-0000-0000-0000000000a1', 'Spoof', 'toy') $$,
  '42501', 'forbidden', 'a shelter cannot set breed_group on insert');
select throws_ok($$ update public.dogs set size_class = 'small' where id = '00000000-0000-0000-0000-0000000000d1' $$,
  '42501', 'forbidden', 'a shelter cannot set size_class on update');
select throws_ok($$ update public.dogs set breed_canonical = 'Boxer' where id = '00000000-0000-0000-0000-0000000000d1' $$,
  '42501', 'forbidden', 'a shelter cannot set breed_canonical on update');
select lives_ok($$ update public.dogs set name = 'Renamed' where id = '00000000-0000-0000-0000-0000000000d1' $$,
  'a shelter can still rename its own dog (guard still lets ordinary edits through)');
reset role;

set local role anon;
select throws_ok($$ insert into public.dogs (name, age_group) values ('AnonSpoof', 'puppy') $$, '42501', null, 'anon cannot insert a classified dog');
reset role;

-- the server may write them
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select lives_ok($$ update public.dogs set breed_canonical = 'Boxer', breed_group = 'working', size_class = 'large', age_group = 'adult' where id = '00000000-0000-0000-0000-0000000000d1' $$,
  'service_role can write the classification');
reset role;
select is((select breed_group from public.dogs where id = '00000000-0000-0000-0000-0000000000d1'), 'working', 'the value was stored');

select * from finish();
rollback;
