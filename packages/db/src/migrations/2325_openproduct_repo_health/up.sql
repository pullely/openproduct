-- 2325 (openproduct repo health)
--
-- THREE OF REPO HEALTH'S FIVE ITEMS WERE NEVER READ. "Builds", "README
-- present" and "Tests present" drew a dash on every listing, with a note
-- that the ingestion sweep would read them — and nothing did. 1810 left
-- `repo_tests` out because a declared repository was thought to have no way
-- to see CI. It has one: GitHub answers a PUBLIC repository's check runs,
-- tree and README without any token or App.
--
-- Context: openproduct
--
-- Three more columns in the `repo_*` family, meaning what the others mean:
-- observed by the gateway and written down, never typed by anybody. NULL is
-- "not read" (an outage, a private repository, a tree too large to answer),
-- which the page keeps as a dash; FALSE is an answer.
--
--   repo_has_readme      a README file at the default branch's root
--   repo_has_tests       a test folder or test file anywhere in its tree
--   repo_builds_passing  the latest check runs on its head: TRUE when they
--                        passed, FALSE when one failed, NULL when there
--                        were none to read

ALTER TABLE openproduct.profiles
  ADD COLUMN IF NOT EXISTS repo_has_readme     BOOLEAN,
  ADD COLUMN IF NOT EXISTS repo_has_tests      BOOLEAN,
  ADD COLUMN IF NOT EXISTS repo_builds_passing BOOLEAN;
