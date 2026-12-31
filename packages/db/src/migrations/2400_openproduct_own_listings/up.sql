-- 2400 (openproduct on its own, step 7)
--
-- A LISTING THAT BELONGS TO NO WORKSPACE.
--
-- Context: openproduct
--
-- Until now every listing was made in somebody's workspace, and `org_id` and
-- `project_id` say which. A listing made on openproduct itself has neither.
--
-- IT HOLDS ITS OWN ID IN BOTH COLUMNS. `org_id = id` is the whole of "no
-- workspace", and the first check keeps the two columns saying the same thing.
-- Both stay NOT NULL, so the code that was running when this landed can read
-- such a row, `project_id` stays unique, and every maker route finds the
-- listing by the pair it always used.
--
-- WHAT KEEPS IT OUT OF A WORKSPACE'S HANDS. Everything a workspace does here
-- is keyed by the workspace's id, and no workspace has this one. The check
-- also refuses a workspace's grant on such a row, which is what the check
-- every ten minutes looks for. The purge leaves these rows out by the same
-- rule (`purge.ts`).
--
-- `github_repo_id` IS THE REPOSITORY IT WAS LISTED FOR: GitHub's number, as in
-- `repo_proofs`. Null on every listing that belongs to a workspace.
--
-- ONE LIVE LISTING PER REPOSITORY, kept by an index, so two people pressing
-- Publish at once cannot both win. Drafts are not counted: two people may each
-- be preparing one, and neither has to know about the other.
--
-- `review_asked_at` is when its crew sent it for review.
--
-- No column here holds a person. Every row there is passes both checks: a
-- random id is never equal to another. Additive, idempotent.

ALTER TABLE openproduct.profiles
  ADD COLUMN IF NOT EXISTS github_repo_id  TEXT,
  ADD COLUMN IF NOT EXISTS review_asked_at TIMESTAMPTZ;

ALTER TABLE openproduct.profiles
  DROP CONSTRAINT IF EXISTS profiles_no_workspace_check,
  DROP CONSTRAINT IF EXISTS profiles_github_repo_check;

ALTER TABLE openproduct.profiles
  ADD CONSTRAINT profiles_no_workspace_check
    CHECK ((org_id = id) = (project_id = id)
           AND (org_id <> id OR link_grant IS NULL)),
  ADD CONSTRAINT profiles_github_repo_check
    CHECK (github_repo_id IS NULL
           OR (org_id = id AND github_repo_id ~ '^[1-9][0-9]{0,19}$'));

CREATE UNIQUE INDEX IF NOT EXISTS openproduct_profiles_live_repo_idx
  ON openproduct.profiles (github_repo_id)
  WHERE visibility = 'public' AND github_repo_id IS NOT NULL;

-- The reviewer's queue, longest wait first.
CREATE INDEX IF NOT EXISTS openproduct_profiles_review_queue_idx
  ON openproduct.profiles (review_asked_at)
  WHERE review_asked_at IS NOT NULL AND reviewed_at IS NULL;

COMMENT ON COLUMN openproduct.profiles.org_id IS
  'The workspace the listing belongs to, or the listing''s own id where it belongs to none (2400). Opaque, no foreign key.';
COMMENT ON COLUMN openproduct.profiles.github_repo_id IS
  'GitHub''s number for the repository a listing with no workspace was made for. Null on any other.';
COMMENT ON COLUMN openproduct.profiles.review_asked_at IS
  'When the crew of a listing with no workspace sent it for review.';
