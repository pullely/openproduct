-- 2370 (openproduct on its own, step 5)
--
-- A WAY IN THAT IS WAITING FOR AN ANSWER.
--
-- Context: openproduct
--
-- Somebody comes back from GitHub or Google and the id leads to no account.
-- Before anything is made they are asked whether they have one already; before
-- a way in is added to an account they are asked whether they mean this one.
-- This row holds the provider's id for as long as the question is open.
--
-- The token is in their browser and only its hash is here. It is spent once,
-- in the statement that acts on it, and it lasts fifteen minutes. There is no
-- subject id, because which account it is for is the question.
--
-- Additive, idempotent.

CREATE TABLE IF NOT EXISTS openproduct.pending_ways (
  token_hash   TEXT        PRIMARY KEY,
  provider     TEXT        NOT NULL,
  provider_id  TEXT        NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL,
  expires_at   TIMESTAMPTZ NOT NULL,

  CONSTRAINT pending_ways_provider_check CHECK (provider IN ('github', 'google')),
  CONSTRAINT pending_ways_id_check CHECK (provider_id ~ '^[A-Za-z0-9._-]{1,255}$'),
  CONSTRAINT pending_ways_window_check CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS openproduct_pending_ways_expiry_idx
  ON openproduct.pending_ways (expires_at);

COMMENT ON TABLE openproduct.pending_ways IS
  'A GitHub or Google id that has been proven and not yet answered for: fifteen minutes, spent once, then gone.';
