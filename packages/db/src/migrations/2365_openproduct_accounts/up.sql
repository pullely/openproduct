-- 2365 (openproduct on its own, step 3)
--
-- OPENPRODUCT'S OWN RECORD OF AN ACCOUNT, AND OF THE WAYS INTO IT.
--
-- Context: openproduct
--
-- Until now an account here was a subject id somebody else made, and this
-- schema kept no list of them. That works while there is one maker of ids. An
-- account made on openproduct itself has nobody else to remember it, so it
-- needs a row; and a person who can come in two ways needs one place that says
-- both lead to the same account.
--
-- `home` SAYS WHO MADE THE ID. `orunbase`: the platform did, and Continue with
-- Orunbase leads to it. `openproduct`: this product did. Ids keep one shape
-- (`usr_` and 32 hex digits) whoever made them, so nothing that holds one has
-- to change.
--
-- ONE COLUMN PER WAY, NOT A TABLE OF WAYS, and the last constraint is why. An
-- account whose every way in is gone is an account nobody can open again. Held
-- on one row, "never the last one" is a CHECK the database keeps even when two
-- removals race; spread over rows it is a count somebody has to remember, and
-- the executor these queries run on has no transaction to count inside.
--
-- NO ADDRESS (I3). A way is the provider's own opaque id for the person, and
-- the shape check refuses anything holding an `@`.
--
-- AN ACCOUNT WITH NO ROW IS STILL AN ACCOUNT. Somebody who arrives from the
-- platform for the first time has none until they add a way in. The reads
-- answer such a person as `home = 'orunbase'`, so nobody is locked out by a
-- missing row.
--
-- Additive, idempotent. Nothing that exists is changed.

CREATE TABLE IF NOT EXISTS openproduct.accounts (
  subject_id       TEXT        PRIMARY KEY,
  home             TEXT        NOT NULL,
  github_id        TEXT,
  github_added_at  TIMESTAMPTZ,
  google_id        TEXT,
  google_added_at  TIMESTAMPTZ,
  -- When this row was written. For the accounts below that is the migration,
  -- not the day the person joined, which nobody here ever recorded.
  recorded_at      TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT accounts_home_check CHECK (home IN ('orunbase', 'openproduct')),
  CONSTRAINT accounts_github_check
    CHECK ((github_id IS NULL) = (github_added_at IS NULL)
           AND (github_id IS NULL OR github_id ~ '^[A-Za-z0-9._-]{1,255}$')),
  CONSTRAINT accounts_google_check
    CHECK ((google_id IS NULL) = (google_added_at IS NULL)
           AND (google_id IS NULL OR google_id ~ '^[A-Za-z0-9._-]{1,255}$')),
  -- Never the last way in.
  CONSTRAINT accounts_way_in_check
    CHECK (home = 'orunbase' OR github_id IS NOT NULL OR google_id IS NOT NULL)
);

-- One account per person at a provider: signing in finds exactly one.
CREATE UNIQUE INDEX IF NOT EXISTS openproduct_accounts_github_idx
  ON openproduct.accounts (github_id) WHERE github_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS openproduct_accounts_google_idx
  ON openproduct.accounts (google_id) WHERE google_id IS NOT NULL;

-- Everybody this schema already knows by name, handle, password, session or
-- place on a crew. All of them came from the platform: nothing else made ids.
INSERT INTO openproduct.accounts (subject_id, home)
SELECT DISTINCT subject_id, 'orunbase'
  FROM (
    SELECT subject_id FROM openproduct.contributors
    UNION ALL SELECT subject_id FROM openproduct.handles
    UNION ALL SELECT subject_id FROM openproduct.credentials
    UNION ALL SELECT subject_id FROM openproduct.auth_sessions
    UNION ALL SELECT subject_id FROM openproduct.listing_maintainers
    UNION ALL SELECT subject_id FROM openproduct.product_people
  ) known
 WHERE subject_id ~ '^usr_[0-9a-f]{32}$'
ON CONFLICT DO NOTHING;

COMMENT ON TABLE openproduct.accounts IS
  'One row per account openproduct has recorded: who made its id, and the ways into it that openproduct checks itself. Never an address.';
