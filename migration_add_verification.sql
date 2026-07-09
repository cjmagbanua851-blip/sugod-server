-- Run this in your Supabase SQL editor if you already ran schema.sql before
-- the ID-verification feature was added. Safe to run even if some of these
-- already exist.

alter table profiles add column if not exists verification_status text default 'unverified';
alter table profiles add column if not exists id_type text;
alter table profiles add column if not exists id_number text;

-- Re-add the check constraint safely (drop first in case it already exists
-- under a different name from a partial previous run).
alter table profiles drop constraint if exists profiles_verification_status_check;
alter table profiles add constraint profiles_verification_status_check
  check (verification_status in ('unverified','pending','verified'));
