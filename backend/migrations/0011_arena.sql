-- ═══════════════════════════════════════════════════════════════
-- Enhanced Truth: the Arena.
--
-- A public post is broken into checkable factual claims; each claim gets a
-- status (supported | misleading | false | open), its sources, and a public
-- revision history. Anyone may appeal a claim with sources; an appeal that is
-- rejected raises the claim's resilience, an appeal that is upheld changes the
-- status and stays on the record.
--
-- Submission is open. Publication is gated: a case is 'pending' until an
-- editor publishes it, and "false" is never stamped without two independent
-- sources of which one is primary (enforced in src/arena-logic.js).
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS arena_cases (
    id TEXT PRIMARY KEY,
    slug TEXT UNIQUE,
    edit_token TEXT,                    -- lets the submitter finish a draft; never returned by reads
    state TEXT NOT NULL DEFAULT 'draft',-- draft | pending | published | rejected | withdrawn
    language TEXT NOT NULL DEFAULT 'he',
    post_url TEXT,
    post_platform TEXT,                 -- x | facebook | instagram | telegram | tiktok | youtube | other
    post_date TEXT,
    post_excerpt TEXT,                  -- short quote of the post, for context
    author_name TEXT,
    author_role TEXT,
    author_party TEXT,                  -- kept so the balance of what gets checked is public
    selection_note TEXT,                -- why this post was picked (reach, checkable claim)
    reach_estimate INTEGER,
    contributor_id TEXT,
    views INTEGER NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    published_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_arena_cases_state ON arena_cases(state, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_arena_cases_party ON arena_cases(author_party);

CREATE TABLE IF NOT EXISTS arena_claims (
    id TEXT PRIMARY KEY,
    case_id TEXT NOT NULL,
    position INTEGER NOT NULL DEFAULT 0,
    claim_text TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',    -- supported | misleading | false | open
    proposed_status TEXT,                   -- what the submitter's check said, before the gate
    gate_reason TEXT,                       -- why the gate changed it, if it did
    summary TEXT,
    what_would_change TEXT,
    sources_json TEXT,
    engine_status TEXT,                     -- raw fact-check status from the panel
    confidence REAL DEFAULT 0,
    revision INTEGER NOT NULL DEFAULT 1,
    resilience INTEGER NOT NULL DEFAULT 0,  -- appeals this verdict has survived
    updated_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_arena_claims_case ON arena_claims(case_id, position);

CREATE TABLE IF NOT EXISTS arena_appeals (
    id TEXT PRIMARY KEY,
    claim_id TEXT NOT NULL,
    case_id TEXT NOT NULL,
    contributor_id TEXT,
    argument TEXT,
    proposed_status TEXT,
    sources_json TEXT,
    panel_json TEXT,                        -- the appellant's own multi-AI check, if they ran one
    state TEXT NOT NULL DEFAULT 'pending',  -- pending | upheld | rejected | hidden
    resolution_note TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    resolved_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_arena_appeals_claim ON arena_appeals(claim_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_arena_appeals_state ON arena_appeals(state, created_at DESC);

CREATE TABLE IF NOT EXISTS arena_revisions (
    id TEXT PRIMARY KEY,
    claim_id TEXT NOT NULL,
    revision INTEGER NOT NULL,
    status_before TEXT,
    status_after TEXT,
    reason TEXT,
    appeal_id TEXT,
    created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_arena_revisions_claim ON arena_revisions(claim_id, revision);

-- Virality counters, one row per case / day / kind / channel. No user ids.
--   view      a case page was served to a person
--   arrival   a view that came through a share link (?r=<channel>)
--   share     a share button was pressed
--   appeal_open   the appeal form or the "challenge with your AIs" link was opened
--   appeal_filed  an appeal was accepted
--   source_click  a source link was followed
CREATE TABLE IF NOT EXISTS arena_events (
    case_id TEXT NOT NULL,
    day TEXT NOT NULL,
    kind TEXT NOT NULL,
    channel TEXT NOT NULL DEFAULT '',
    count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (case_id, day, kind, channel)
);
