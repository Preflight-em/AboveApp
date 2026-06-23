-- Distinguish completed condition checks from flights the user explicitly confirms.
-- Existing rows remain unconfirmed and valid.

alter table public.flights
  add column if not exists flight_confirmed boolean not null default false,
  add column if not exists flight_confirmed_at timestamptz,
  add column if not exists confirmed_against_recommendation boolean not null default false;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'flights_against_recommendation_requires_confirmation'
      and conrelid = 'public.flights'::regclass
  ) then
    alter table public.flights
      add constraint flights_against_recommendation_requires_confirmation
      check (flight_confirmed or not confirmed_against_recommendation);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'flights_confirmation_requires_timestamp'
      and conrelid = 'public.flights'::regclass
  ) then
    alter table public.flights
      add constraint flights_confirmation_requires_timestamp
      check (not flight_confirmed or flight_confirmed_at is not null);
  end if;
end $$;

create index if not exists flights_confirmed_user_date_idx
  on public.flights (user_id, created_at desc)
  where flight_confirmed = true;
