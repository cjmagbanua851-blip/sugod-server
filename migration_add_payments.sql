-- Run this in your Supabase SQL editor if your tasks table already exists
-- from before real PayMongo payments were added.

alter table tasks add column if not exists checkout_session_id text;

alter table tasks drop constraint if exists tasks_status_check;
alter table tasks add constraint tasks_status_check
  check (status in ('payment_pending','open','accepted','submitted','confirmed','disputed','cancelled'));

alter table tasks alter column status set default 'payment_pending';
