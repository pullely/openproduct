-- 2330 (openproduct tip links, TP1)
--
-- WHERE PEOPLE CAN SUPPORT A MAKER, OR A PRODUCT.
--
-- Context: openproduct
--
-- The owner's ask on 2026-12-03: a person and a product can each show links
-- to Patreon or another tip platform. One column on each, the same shape.
--
-- ─── contributors.tip_links, profiles.tip_links ──────────────────────────
--
-- A JSON array of at most eight `{ "platform": text, "url": text }` objects,
-- in the author's order: one per known platform (Patreon, Ko-fi, Buy Me a
-- Coffee, GitHub Sponsors, Open Collective, Liberapay, PayPal) and one
-- `other`. Core validates before it writes (`parseTipLinks`): an https
-- address of at most 200 characters, the platform READ FROM THE ADDRESS and
-- never typed, so a "Patreon" button can only lead to patreon.com. Reads
-- re-check every row by the same rules (`tipLinksOf`).
--
-- AUTHORED, like the site link and the product's own links: no observation,
-- no ranking input, and nothing is paid through this site.
--
-- Additive, idempotent. Nobody has a tip link until they write one.

ALTER TABLE openproduct.contributors
  ADD COLUMN IF NOT EXISTS tip_links JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE openproduct.profiles
  ADD COLUMN IF NOT EXISTS tip_links JSONB NOT NULL DEFAULT '[]'::jsonb;
