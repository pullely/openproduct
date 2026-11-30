-- 2320 (openproduct trust ladder, TS1 follow-up)
--
-- THE LADDER DECIDES INDEXING; THE SCHEMA STOPS CONTRADICTING IT.
--
-- Context: openproduct
--
-- 1370 replaced "public implies reviewed" with
-- `profiles_indexable_requires_review`: a public row must be unindexed or
-- reviewed. TS1 then made the trust ladder the authority on both questions
-- and stores its answer in `indexable` at publish time: an `established` or
-- `trusted` maker publishes a listing nobody has reviewed, INDEXED
-- (TRUST_POLICY in packages/contracts/src/trust.ts). The handler tests pin
-- that, against a faked repository.
--
-- Against the real table that publish violated 1370's CHECK, so every
-- unreviewed listing from an established maker failed with a 500 and no
-- reason, from the website and from MCP alike (2026-11-30, `freeploy`).
--
-- The guarantee 1370 kept is still kept, where the ladder now lives:
-- `publishProfile` writes `indexable` from the decision, a `new` maker's
-- unreviewed listing is always written unindexed, and a `restricted` maker
-- cannot publish at all. A CHECK cannot read the maker's level, so it can
-- only ever agree with the ladder or break it.
--
-- Idempotent.

ALTER TABLE openproduct.profiles
  DROP CONSTRAINT IF EXISTS profiles_indexable_requires_review;
