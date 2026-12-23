-- DOGSRUN: let the database accept every status the code writes.
--
-- DRAFT. FILE ONLY. Reviewed and applied locally with `supabase db reset`.
-- Do NOT run against the hosted project (db push / --linked) without Abel's explicit yes.
--
-- Why:
--  * The senders write alerts.status 'sending' then 'sent' or 'failed', but the constraint only allowed
--    'sent', 'opened', 'responded', 'declined'. /api/alerts failed before emailing, and digests emailed without
--    recording anything.
--  * The status dropdowns offer 'rescue_requested' and 'placed' for dogs, which the constraint rejected.
--
-- Only widens both lists, so existing rows stay valid and the current code keeps working.
-- NOT VALID then VALIDATE keeps the exclusive lock brief. No REVOKE EXECUTE (Postgres 17.6.1.104 segfault, ADR-0002).
set local lock_timeout = '3s';

alter table public.alerts drop constraint if exists alerts_status_check;
alter table public.alerts add constraint alerts_status_check check (
  status in ('sending', 'sent', 'failed', 'opened', 'responded', 'declined')) not valid;
alter table public.alerts validate constraint alerts_status_check;

alter table public.dogs drop constraint if exists dogs_status_check;
alter table public.dogs add constraint dogs_status_check check (
  status in ('available', 'urgent', 'pending', 'rescue_requested', 'placed', 'adopted', 'deceased', 'transferred')) not valid;
alter table public.dogs validate constraint dogs_status_check;
