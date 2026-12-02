-- Database-level double-booking prevention for active/expiring/grace seat allocations.
-- Requires PostgreSQL btree_gist extension (supported on Neon & standard Postgres).
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- Immutable helper so YYYY-MM-DD text dates can be indexed in a GiST exclusion constraint.
CREATE OR REPLACE FUNCTION to_immutable_date(text)
RETURNS date
LANGUAGE sql
IMMUTABLE
STRICT
AS $$
  SELECT to_date($1, 'YYYY-MM-DD');
$$;

-- Prevent overlapping active seat allocations for the same tenant, seat, and shift
-- across inclusive YYYY-MM-DD date ranges.
ALTER TABLE "Membership"
  DROP CONSTRAINT IF EXISTS "membership_no_overlapping_seat_shift";

ALTER TABLE "Membership"
  ADD CONSTRAINT "membership_no_overlapping_seat_shift"
  EXCLUDE USING gist (
    "tenantId" WITH =,
    "seatId" WITH =,
    "shiftId" WITH =,
    daterange(to_immutable_date("startDate"), to_immutable_date("endDate"), '[]') WITH &&
  )
  WHERE ("status" IN ('ACTIVE', 'EXPIRING', 'GRACE', 'PENDING'));
