-- 2390 (openproduct on its own, step 9)
--
-- JOINING A CREW ON OPENPRODUCT ITSELF.
--
-- Context: openproduct
--
-- A product with no Orunbase link needs its own way onto the crew. There are
-- two. A Lead invites somebody by their handle, and that is this table. Or a
-- person asks for an open seat, and that needs no table: it is an
-- `applications` row with no `jr_request_ref`, which says that this crew
-- decides it and nobody else does.
--
-- ONE ROW IS ONE OPEN INVITE, and there is no state column. Accepting puts the
-- person on the crew and removes the row. Declining and withdrawing remove it
-- too: as with the roster (1410), no record is kept that somebody was asked
-- and said no.
--
-- AN INVITE IS NOT PUBLIC, AND NEITHER IS A YES. It is read by the Leads and by
-- the person it is for. Joining a crew does not put a name on the product's
-- page; that still takes the roster's own yes.
--
-- `handle` is what the Lead typed, so that their list can name the invite when
-- the person's page is not public. A handle is never given to somebody else,
-- so it cannot come to mean another person.
--
-- `subject_id` and `invited_by` are classified in subject-registry.ts. The row
-- goes with its listing.
--
-- Additive, idempotent.

CREATE TABLE IF NOT EXISTS openproduct.crew_invites (
  profile_id  UUID        NOT NULL
              REFERENCES openproduct.profiles (id) ON DELETE CASCADE,
  subject_id  TEXT        NOT NULL,
  handle      TEXT        NOT NULL,
  invited_by  TEXT        NOT NULL,
  invited_at  TIMESTAMPTZ NOT NULL,

  CONSTRAINT crew_invites_pk PRIMARY KEY (profile_id, subject_id),
  CONSTRAINT crew_invites_handle_check
    CHECK (handle ~ '^[a-z0-9][a-z0-9-]{0,30}[a-z0-9]$')
);

-- "What have I been asked to join."
CREATE INDEX IF NOT EXISTS openproduct_crew_invites_subject_idx
  ON openproduct.crew_invites (subject_id, invited_at DESC);

COMMENT ON TABLE openproduct.crew_invites IS
  'An open invite to a product''s crew, sent by a Lead to one person. Accepting, declining and withdrawing all remove the row.';

-- ─── how somebody came onto the crew ───────────────────────────────────────

ALTER TABLE openproduct.listing_maintainers
  DROP CONSTRAINT IF EXISTS listing_maintainers_source_check;

ALTER TABLE openproduct.listing_maintainers
  ADD CONSTRAINT listing_maintainers_source_check
  CHECK (source IN ('creator', 'seat', 'orunbase', 'invite'));

-- ─── the trail on a product's page ─────────────────────────────────────────
--
-- A seat this crew accepted is written there as one accepted on Orunbase is.
-- `seam` would say that it came from the platform, so it has its own source.

ALTER TABLE openproduct.activity_events
  DROP CONSTRAINT IF EXISTS activity_events_source_check;

ALTER TABLE openproduct.activity_events
  ADD CONSTRAINT activity_events_source_check
  CHECK (source IN ('linked_repo', 'declared_repo', 'manifest', 'operator', 'seam', 'crew'));

-- ─── the inbox: three kinds about joining a crew ───────────────────────────
--
-- `crew.invite` tells a person they were invited. `crew.request` tells the
-- crew that somebody asked for a seat, and names nobody. `crew.answer` tells
-- that person the crew has answered, and not what the answer was. Every
-- earlier kind is kept; the CHECK is the whole list, as 2335 left it.

ALTER TABLE openproduct.notifications
  DROP CONSTRAINT IF EXISTS notifications_kind_check;

ALTER TABLE openproduct.notifications
  ADD CONSTRAINT notifications_kind_check
  CHECK (kind IN (
    'rank.first', 'post.reply', 'launch.topic', 'post.upvoted',
    'launch.listing',
    'thread.private', 'thread.private.reply', 'thread.private.answered',
    'ask.reply', 'ask.accepted', 'ask.thanked',
    'crew.invite', 'crew.request', 'crew.answer'
  ));
