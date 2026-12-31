-- 2360 (openproduct on its own, step 2)
--
-- THE LINK TO AN ORUNBASE PROJECT IS ITS OWN RECORD.
--
-- Context: openproduct
--
-- Until now a listing WAS a project on Orunbase: the workspace and project
-- ids are columns of the listing itself, and the proof that they belong
-- together is a JSON value beside them. A listing that never came from
-- Orunbase has nowhere to be. This table holds the link on its own, one row
-- for a linked listing and none for any other, so that being linked can
-- become something a listing HAS rather than something it is.
--
-- NOTHING IS TAKEN AWAY. `profiles.org_id`, `project_id` and `link_grant` stay
-- as they are and are still written, so the code that is running when this
-- lands keeps working, and so does going back to it.
--
-- WHAT THE READS DO ABOUT THE GAP. A listing linked by the old code between
-- this migration and the new code has a grant and no row here. The reads that
-- take a listing down when its workspace goes private ask BOTH, so that gap
-- can never leave a private workspace's page up.
--
-- `granted_by` holds a subject id and is classified in subject-registry.ts.
-- The row goes with its listing (the foreign key), which is also how the
-- workspace purge removes it.
--
-- Additive, idempotent.

CREATE TABLE IF NOT EXISTS openproduct.orunbase_links (
  profile_id  UUID        PRIMARY KEY
              REFERENCES openproduct.profiles (id) ON DELETE CASCADE,
  org_id      UUID        NOT NULL,
  project_id  UUID        NOT NULL,
  door_ref    TEXT        NOT NULL,
  granted_by  TEXT        NOT NULL,
  granted_at  TIMESTAMPTZ NOT NULL,
  linked_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One listing per project, as `openproduct_profiles_project_idx` says today.
CREATE UNIQUE INDEX IF NOT EXISTS openproduct_orunbase_links_project_idx
  ON openproduct.orunbase_links (project_id);
CREATE INDEX IF NOT EXISTS openproduct_orunbase_links_org_idx
  ON openproduct.orunbase_links (org_id);

-- Every listing that holds a well-formed grant today. A grant this pattern
-- does not recognise is left where it is, and the reads above still see it.
INSERT INTO openproduct.orunbase_links
  (profile_id, org_id, project_id, door_ref, granted_by, granted_at)
SELECT id, org_id, project_id,
       link_grant ->> 'doorRef',
       link_grant ->> 'grantedBy',
       (link_grant ->> 'grantedAt')::timestamptz
  FROM openproduct.profiles
 WHERE jsonb_typeof(link_grant) = 'object'
   AND link_grant ->> 'doorRef' IS NOT NULL
   AND link_grant ->> 'grantedBy' IS NOT NULL
   AND link_grant ->> 'workspaceVisibility' = 'public'
   AND link_grant ->> 'grantedAt' ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$'
ON CONFLICT DO NOTHING;

COMMENT ON TABLE openproduct.orunbase_links IS
  'The link from a listing to the Orunbase project it follows: one row per linked listing, none for a listing that is not linked.';
