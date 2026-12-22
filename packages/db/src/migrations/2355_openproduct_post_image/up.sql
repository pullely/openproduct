-- 2355 (openproduct redesign, RD-4)
--
-- A POST CAN CARRY ONE PICTURE.
--
-- Context: openproduct
--
-- The picture is stored where every other one is (R2, under its own hash)
-- and these columns hold its address, its size and the words that say what it
-- shows. ALL FOUR OR NONE: a picture without a description leaves somebody
-- who cannot see it with nothing, and one without its size makes the feed
-- jump while it loads, so the CHECK allows neither.
--
-- ON THE POST rather than in `product_media`: that table is the listing's
-- own gallery, with its slots and its limits, and a post's picture belongs to
-- the post and leaves with it.
--
-- No column here holds a subject id: nothing for the subject registry.
--
-- Additive, idempotent.

ALTER TABLE openproduct.product_posts
  ADD COLUMN IF NOT EXISTS image_ref TEXT,
  ADD COLUMN IF NOT EXISTS image_alt TEXT,
  ADD COLUMN IF NOT EXISTS image_width INTEGER,
  ADD COLUMN IF NOT EXISTS image_height INTEGER;

ALTER TABLE openproduct.product_posts
  DROP CONSTRAINT IF EXISTS product_posts_image_check;
ALTER TABLE openproduct.product_posts
  ADD CONSTRAINT product_posts_image_check
  CHECK (
    (image_ref IS NULL AND image_alt IS NULL AND image_width IS NULL AND image_height IS NULL)
    OR (image_ref IS NOT NULL AND image_alt IS NOT NULL AND btrim(image_alt) <> ''
        AND image_width IS NOT NULL AND image_width > 0
        AND image_height IS NOT NULL AND image_height > 0)
  );

COMMENT ON COLUMN openproduct.product_posts.image_ref IS
  'RD-4 — the content reference of the post''s picture ({sha256}.{format}); its alt text and size are the three columns beside it, all four or none.';
