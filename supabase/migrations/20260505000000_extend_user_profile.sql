-- Extend users table with split name fields, drone weight, and registration number.
-- Run via: supabase db push
--
-- REQUIRES MANUAL SETUP: run this migration against your Supabase project before
-- deploying the updated Edge Function and mobile app.
--
-- Safe to run multiple times (IF NOT EXISTS / default values protect existing rows).

alter table public.users
  add column if not exists first_name               text not null default '',
  add column if not exists last_name                text not null default '',
  add column if not exists drone_weight_grams       integer,
  add column if not exists drone_registration_number text;

-- Back-fill first_name from existing name for rows that have no first_name yet.
update public.users
  set first_name = split_part(name, ' ', 1)
  where first_name = '' and name <> '' and name <> 'Above User';

update public.users
  set last_name = trim(substring(name from position(' ' in name)))
  where last_name = '' and name <> '' and name <> 'Above User' and name like '% %';
