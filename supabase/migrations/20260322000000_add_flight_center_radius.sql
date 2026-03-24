-- Add center point and radius columns to flights.
-- The old `polygon` column is kept as nullable for backward compatibility
-- with existing records. New records will populate center_lat/center_lon/radius_m
-- and leave polygon null.

ALTER TABLE public.flights
  ADD COLUMN IF NOT EXISTS center_lat double precision,
  ADD COLUMN IF NOT EXISTS center_lon double precision,
  ADD COLUMN IF NOT EXISTS radius_m   integer;
