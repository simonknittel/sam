-- A separate migration: PostgreSQL cannot use a new value of an enum in the
-- transaction that adds it, and the next migration uses it in a CHECK
-- constraint.

-- AlterEnum
ALTER TYPE "ShareGrantGranteeKind" ADD VALUE 'event_participants';
