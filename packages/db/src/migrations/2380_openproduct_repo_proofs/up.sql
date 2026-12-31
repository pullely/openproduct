-- 2380
--
-- WHOSE A GITHUB REPOSITORY IS, AS FAR AS SOMEBODY HAS PROVEN IT HERE.
--
-- Context: openproduct
--
-- Two tables, because there are two facts. `repo_proof_codes` is a question
-- still open: a code was given out and nobody has found it in the repository
-- yet. `repo_proofs` is the answer. Asking for a new code must not disturb a
-- proof that already stands, so the two never share a row.
--
-- A REPOSITORY IS GITHUB'S NUMBER FOR IT. A name can be renamed and then used
-- by somebody else. `repo_name` is what it was called when last looked at.
--
-- ONE ROW PER PERSON AND REPOSITORY. Two people may both prove the same one,
-- and neither row says anything about the other.
--
-- THE CODE IS KEPT AS A HASH, and stays on the proof it made, because that is
-- what a later check looks for in the file.
--
-- A PROOF THAT STOPS BEING TRUE KEEPS ITS ROW. `lost_at` says since when and
-- `lost_reason` why, and both go if a later check finds it true again.
-- `checked_at` moves only when GitHub answered.
--
-- Additive, idempotent. Nothing reads or writes these until the gateway's
-- switch is on.

CREATE TABLE IF NOT EXISTS openproduct.repo_proof_codes (
  subject_id       TEXT        NOT NULL,
  github_repo_id   TEXT        NOT NULL,
  -- Who owned it when the code was asked for. A repository that changed hands
  -- since brings the file with it, and the code no longer says anything.
  github_owner_id  TEXT        NOT NULL,
  code_hash        TEXT        NOT NULL,
  created_at       TIMESTAMPTZ NOT NULL,
  expires_at       TIMESTAMPTZ NOT NULL,

  PRIMARY KEY (subject_id, github_repo_id),
  CONSTRAINT repo_proof_codes_ids_check
    CHECK (github_repo_id ~ '^[1-9][0-9]{0,19}$' AND github_owner_id ~ '^[1-9][0-9]{0,19}$'),
  CONSTRAINT repo_proof_codes_hash_check CHECK (code_hash ~ '^[0-9a-f]{64}$'),
  CONSTRAINT repo_proof_codes_window_check CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS openproduct_repo_proof_codes_expiry_idx
  ON openproduct.repo_proof_codes (expires_at);

CREATE TABLE IF NOT EXISTS openproduct.repo_proofs (
  subject_id       TEXT        NOT NULL,
  github_repo_id   TEXT        NOT NULL,
  repo_name        TEXT        NOT NULL,
  github_owner_id  TEXT        NOT NULL,
  is_fork          BOOLEAN     NOT NULL,
  method           TEXT        NOT NULL,
  code_hash        TEXT,
  proven_at        TIMESTAMPTZ NOT NULL,
  checked_at       TIMESTAMPTZ NOT NULL,
  lost_at          TIMESTAMPTZ,
  lost_reason      TEXT,

  PRIMARY KEY (subject_id, github_repo_id),
  CONSTRAINT repo_proofs_ids_check
    CHECK (github_repo_id ~ '^[1-9][0-9]{0,19}$' AND github_owner_id ~ '^[1-9][0-9]{0,19}$'),
  CONSTRAINT repo_proofs_method_check CHECK (method IN ('account', 'file')),
  CONSTRAINT repo_proofs_code_check
    CHECK ((method = 'file') = (code_hash IS NOT NULL)
           AND (code_hash IS NULL OR code_hash ~ '^[0-9a-f]{64}$')),
  CONSTRAINT repo_proofs_lost_check
    CHECK ((lost_at IS NULL) = (lost_reason IS NULL)
           AND (lost_reason IS NULL
                OR lost_reason IN ('not_public', 'owner_changed', 'github_disconnected', 'code_missing')))
);

COMMENT ON TABLE openproduct.repo_proof_codes IS
  'A code given to one person for one GitHub repository, waiting to be found in a file there: seven days, hash only, gone once it has proven something.';
COMMENT ON TABLE openproduct.repo_proofs IS
  'One row per person and GitHub repository they proved is theirs: how, when, when it was last checked, and since when it stopped being true.';
