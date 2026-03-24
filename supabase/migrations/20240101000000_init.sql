-- Above — initial schema
-- Run via: supabase db push

-- ── Extensions ────────────────────────────────────────────────────────────────
create extension if not exists "pgcrypto";

-- ── Users (device-based, no Supabase Auth required) ──────────────────────────
create table if not exists public.users (
  id            uuid        primary key default gen_random_uuid(),
  device_id     text        unique not null,
  name          text        not null default 'Above User',
  email         text        not null default '',
  license_type  text        not null default '',
  drone_model   text        not null default '',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Service-role key is used in all Edge Functions; RLS is not needed yet.
alter table public.users disable row level security;

-- ── Flights ───────────────────────────────────────────────────────────────────
create table if not exists public.flights (
  id                 uuid        primary key default gen_random_uuid(),
  user_id            uuid        references public.users(id) on delete cascade,
  name               text,
  status             text        not null,
  check_type         text        not null default 'immediate',
  polygon            jsonb,
  location_name      text,
  flight_date        timestamptz,
  permitted_altitude integer,
  log                jsonb,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

alter table public.flights disable row level security;

create index if not exists flights_user_id_idx    on public.flights(user_id);
create index if not exists flights_created_at_idx on public.flights(created_at desc);
