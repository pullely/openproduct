-- 2350 (openproduct redesign, RD-1 and RD-3)
--
-- A POLL IS AN ASK WITH CHOICES, A VOTE IS A REPLY THAT NAMES ONE, AND AN
-- ASK OR A SEAT CAN BE TALKED ABOUT.
--
-- Context: openproduct
--
-- Three of the asks open today are polls in every way but one: the choices
-- are in the sentence ("Pick one: (A) …, (B) …") and a vote is a letter
-- typed into a box, so nothing can be counted. `poll_choices` holds the
-- choices as a list, and `choice` holds which one a reply picked, counted
-- from zero.
--
-- NOT A VOTES TABLE. A vote is one per person per ask, private to the crew,
-- credited and told to the inbox exactly as a reply is, and all of that is
-- already true of `ask_replies`. The number of votes is a count of its rows
-- and never a stored total, so it cannot drift.
--
-- `thread_id` on an ask and on a seat is the public conversation about it.
-- It is written with the first comment (repository `openHelpThread`), so an
-- item nobody has talked about has no empty thread, and an item whose post
-- already has one keeps using that.
--
-- NOTHING ALREADY WRITTEN IS CHANGED. The three polls get their choices in
-- the new column, each written as its own sentence lists them, and only while
-- it is empty; their titles, descriptions and questions stay as they are. A
-- reply that already answered one with a letter is counted as the vote it is,
-- in the new column beside the words the person wrote.
--
-- No column here holds a subject id: nothing for the subject registry.
--
-- Additive, idempotent. A database without these rows updates nothing.

ALTER TABLE openproduct.asks
  ADD COLUMN IF NOT EXISTS poll_choices JSONB,
  ADD COLUMN IF NOT EXISTS thread_id UUID;

ALTER TABLE openproduct.asks
  DROP CONSTRAINT IF EXISTS asks_poll_choices_check;
ALTER TABLE openproduct.asks
  ADD CONSTRAINT asks_poll_choices_check
  CHECK (
    poll_choices IS NULL
    OR CASE WHEN jsonb_typeof(poll_choices) = 'array'
            THEN jsonb_array_length(poll_choices) BETWEEN 2 AND 6
            ELSE false END
  );

ALTER TABLE openproduct.ask_replies
  ADD COLUMN IF NOT EXISTS choice SMALLINT;

ALTER TABLE openproduct.ask_replies
  DROP CONSTRAINT IF EXISTS ask_replies_choice_check;
ALTER TABLE openproduct.ask_replies
  ADD CONSTRAINT ask_replies_choice_check CHECK (choice IS NULL OR choice BETWEEN 0 AND 5);

ALTER TABLE openproduct.role_openings
  ADD COLUMN IF NOT EXISTS thread_id UUID;

UPDATE openproduct.asks a
   SET poll_choices = poll.choices::jsonb
  FROM (VALUES
    -- freeploy: which part of Coolify do you need working first?
    ('1e1b8b55-f495-485c-8a00-d9cb5dfca25c'::uuid,
     '["Applications from Git with previews and rollbacks", "Databases with scheduled backups", "The one-click services catalog", "Teams, roles and the API", "Something else"]'),
    -- openproduct-live: what kind of help would you give a product here?
    ('6683e8ea-80d8-447e-8122-0ed4a8d256db'::uuid,
     '["Try it and give feedback", "Review it as an expert", "Write code or design", "Help with marketing, SEO or copy", "Advise"]'),
    -- broke-crm: what should BrokeCRM build next?
    ('a2c9b704-afeb-4c0b-ba54-8a280305faa1'::uuid,
     '["Two-way email sync", "Reports and dashboards", "A mobile app", "Calendar and meeting links", "Something else"]')
  ) AS poll (ask_id, choices)
 WHERE a.id = poll.ask_id
   AND a.poll_choices IS NULL;

UPDATE openproduct.ask_replies r
   SET choice = strpos('ABCDEF', upper(btrim(r.answer_1, ' ().'))) - 1
  FROM openproduct.asks a
 WHERE a.id = r.ask_id
   AND a.poll_choices IS NOT NULL
   AND r.choice IS NULL
   AND upper(btrim(r.answer_1, ' ().')) ~ '^[A-F]$'
   AND strpos('ABCDEF', upper(btrim(r.answer_1, ' ().'))) <= jsonb_array_length(a.poll_choices);

COMMENT ON COLUMN openproduct.asks.poll_choices IS
  'RD-1 — the choices, when the ask is a poll: a list of two to six strings, in the order they are drawn. NULL for an ask answered in words.';
COMMENT ON COLUMN openproduct.asks.thread_id IS
  'RD-3 — the public conversation about the ask, written with its first comment. NULL until then, or while the thread of its post is used.';
COMMENT ON COLUMN openproduct.ask_replies.choice IS
  'RD-1 — which of the poll''s choices this reply picked, counted from zero. NULL on an ask that is not a poll.';
COMMENT ON COLUMN openproduct.role_openings.thread_id IS
  'RD-3 — the public conversation about the seat, written with its first comment. NULL until then, or while the thread of its post is used.';
