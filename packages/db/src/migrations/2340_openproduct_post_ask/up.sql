-- 2340 (openproduct asks, AK-2)
--
-- A HELP WANTED POST NAMES THE ASK IT IS ABOUT.
--
-- Context: openproduct
--
-- AK-1 offered a draft Help wanted post for every ask and linked it to
-- nothing, so a post could not say which ask it was for and an edit could not
-- tell whether the ask already had one. AK-2 publishes that post when the ask
-- is opened, and the post links to the ask: its card offers "Help with this"
-- while the ask is open and says "Closed" after.
--
-- `ask_id` is the same shape as `role_opening_id` beside it: nullable,
-- opaque to a reader, and SET NULL with its target. An ask is never deleted
-- by a close (2335), so in practice it goes NULL only with its listing,
-- which takes the post with it.
--
-- It holds no subject id: nothing for the subject registry to classify.
--
-- Additive, idempotent.

ALTER TABLE openproduct.product_posts
  ADD COLUMN IF NOT EXISTS ask_id UUID
    REFERENCES openproduct.asks (id) ON DELETE SET NULL;

-- "Is there already a post about this ask" — asked before the system offers
-- one, as the milestone's and the seat's are.
CREATE INDEX IF NOT EXISTS openproduct_product_posts_ask_idx
  ON openproduct.product_posts (ask_id)
  WHERE ask_id IS NOT NULL;

COMMENT ON COLUMN openproduct.product_posts.ask_id IS
  'AK-2 (openproduct-asks) — the ask a Help wanted post is about. Written when the ask is opened and its post published; SET NULL with the ask.';
