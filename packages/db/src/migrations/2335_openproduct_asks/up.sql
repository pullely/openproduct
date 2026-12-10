-- 2335 (openproduct asks, AK-1)
--
-- ONE-OFF HELP A PRODUCT'S CREW ASKS FOR, AND WHAT PEOPLE ANSWERED.
--
-- Context: openproduct
--
-- A seat (`role_openings`) is ongoing and joins the crew. An ask is a
-- one-off: somebody tries the product, reviews it, reads the copy cold or
-- writes an epic, and they are done. Nobody joins anything. Two tables.
--
-- ─── asks ──────────────────────────────────────────────────────────────────
--
-- What the crew wrote: what is needed, its tag (product, build, test, grow,
-- advise), how long it takes, what the crew gets back and what the helper
-- gets, who may answer (`anyone`, up to `slots` people, or `one` person the
-- crew picks), and the two questions a helper answers. `credit_line` is what
-- the product's page says about somebody who did it.
--
-- AUTHORED, like a seat: no observation and no ranking input. An ask is
-- `open` or `closed`; closing keeps the row, so a credit keeps its ask.
--
-- ─── ask_replies ───────────────────────────────────────────────────────────
--
-- What one person answered, once per ask (`UNIQUE (ask_id, subject_id)`).
-- PRIVATE TO THE CREW: no public query reads `answer_1`, `answer_2` or
-- `rating`.
--
-- CREDIT TAKES TWO PEOPLE, AND THE ROW HOLDS BOTH HALVES. `status` is the
-- crew's (`new`, then `accepted`, `thanked` or `passed`); `named` is the
-- helper's own answer to "show your name?", NULL until they give one, and a
-- CHECK keeps it NULL on anything but an accepted reply. A name is public
-- only where `status = 'accepted' AND named IS TRUE`.
--
-- `profile_id` is on the reply as well as on its ask, so the crew's reads
-- and a listing's delete are one indexed predicate each. Both cascade from
-- `profiles` (the role_openings precedent): the workspace purge reaches them
-- through it, and nothing here points outside the schema.
--
-- `subject_id` is the subject registry's: the reply is its author's own
-- (`theirs`), exported with them and deleted with them.
--
-- Additive, idempotent. Dormant until AK-1's routes ship.

CREATE TABLE IF NOT EXISTS openproduct.asks (
  id            UUID        PRIMARY KEY,
  profile_id    UUID        NOT NULL
                  REFERENCES openproduct.profiles (id) ON DELETE CASCADE,
  title         TEXT        NOT NULL,
  tag           TEXT        NOT NULL,
  time_label    TEXT,
  description   TEXT,
  crew_gets     TEXT,
  helper_gets   TEXT,
  audience      TEXT        NOT NULL DEFAULT 'anyone',
  slots         INTEGER     NOT NULL DEFAULT 10,
  prompt_1      TEXT        NOT NULL,
  prompt_2      TEXT,
  asks_rating   BOOLEAN     NOT NULL DEFAULT false,
  credit_line   TEXT        NOT NULL,
  status        TEXT        NOT NULL DEFAULT 'open',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at     TIMESTAMPTZ,

  CONSTRAINT asks_tag_check CHECK (tag IN ('product', 'build', 'test', 'grow', 'advise')),
  CONSTRAINT asks_audience_check CHECK (audience IN ('anyone', 'one')),
  CONSTRAINT asks_slots_check CHECK (slots BETWEEN 1 AND 50),
  CONSTRAINT asks_status_check CHECK (status IN ('open', 'closed')),
  CONSTRAINT asks_closed_check CHECK ((status = 'closed') = (closed_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS openproduct_asks_profile_idx
  ON openproduct.asks (profile_id, status, created_at DESC);
COMMENT ON TABLE openproduct.asks IS
  'One-off help a listed product asks for (openproduct-asks AK-1). Authored by its crew; '
  'open or closed, never deleted by a close, so a credit keeps the ask it was for.';

CREATE TABLE IF NOT EXISTS openproduct.ask_replies (
  id            UUID        PRIMARY KEY,
  ask_id        UUID        NOT NULL
                  REFERENCES openproduct.asks (id) ON DELETE CASCADE,
  profile_id    UUID        NOT NULL
                  REFERENCES openproduct.profiles (id) ON DELETE CASCADE,
  subject_id    TEXT        NOT NULL,
  answer_1      TEXT        NOT NULL,
  answer_2      TEXT,
  rating        TEXT,
  status        TEXT        NOT NULL DEFAULT 'new',
  named         BOOLEAN,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at    TIMESTAMPTZ,
  named_at      TIMESTAMPTZ,

  CONSTRAINT ask_replies_one_per_person UNIQUE (ask_id, subject_id),
  CONSTRAINT ask_replies_rating_check CHECK (rating IS NULL OR rating IN ('yes', 'maybe', 'no')),
  CONSTRAINT ask_replies_status_check CHECK (status IN ('new', 'accepted', 'thanked', 'passed')),
  CONSTRAINT ask_replies_decided_check CHECK ((status = 'new') = (decided_at IS NULL)),
  CONSTRAINT ask_replies_named_check CHECK (named IS NULL OR status = 'accepted')
);
CREATE INDEX IF NOT EXISTS openproduct_ask_replies_profile_idx
  ON openproduct.ask_replies (profile_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS openproduct_ask_replies_subject_idx
  ON openproduct.ask_replies (subject_id, created_at DESC);
COMMENT ON TABLE openproduct.ask_replies IS
  'What one person answered to an ask (openproduct-asks AK-1). Private to the crew. '
  'A name is public only where status = accepted AND named IS TRUE: the crew accepts, the helper agrees.';

-- ─── the inbox: three kinds about an ask ───────────────────────────────────
--
-- `ask.reply` tells the crew somebody replied (nobody is named: who replied
-- is read where the crew reads the reply). `ask.accepted` and `ask.thanked`
-- tell the helper what the crew decided — `ask.accepted` is how they learn
-- there is a name to agree to. A reply the crew passes on writes nothing.
-- Every earlier kind is kept; the CHECK is the whole list, as 2280 left it.

ALTER TABLE openproduct.notifications
  DROP CONSTRAINT IF EXISTS notifications_kind_check;

ALTER TABLE openproduct.notifications
  ADD CONSTRAINT notifications_kind_check
  CHECK (kind IN (
    'rank.first', 'post.reply', 'launch.topic', 'post.upvoted',
    'launch.listing',
    'thread.private', 'thread.private.reply', 'thread.private.answered',
    -- AK-1 — an ask got a reply (to the crew); the crew accepted or thanked
    -- a reply (to its author).
    'ask.reply', 'ask.accepted', 'ask.thanked'
  ));
