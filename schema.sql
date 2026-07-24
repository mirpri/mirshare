-- Mirshare D1 schema.
-- Apply with: npm run db:init         (remote)
--             npm run db:init:local   (local wrangler dev)

-- Users are keyed by their mirpass username. A row is created lazily the first
-- time an authenticated request is verified.
CREATE TABLE IF NOT EXISTS users (
  username       TEXT PRIMARY KEY,
  is_admin       INTEGER NOT NULL DEFAULT 0,   -- 0/1, toggled via SQL or admin page
  is_pro         INTEGER NOT NULL DEFAULT 0,   -- 0/1, pro users can enable direct links
  storage_limit  INTEGER NOT NULL,             -- bytes; seeded from DEFAULT_STORAGE_LIMIT
  created_at     INTEGER NOT NULL,             -- unix ms
  updated_at     INTEGER NOT NULL
);

-- Uploaded files. `id` doubles as the public share slug and the R2 object key.
CREATE TABLE IF NOT EXISTS files (
  id             TEXT PRIMARY KEY,
  owner          TEXT NOT NULL REFERENCES users(username) ON DELETE CASCADE,
  filename       TEXT NOT NULL,
  content_type   TEXT NOT NULL DEFAULT 'application/octet-stream',
  size           INTEGER NOT NULL,
  -- Who may download: 'everyone' or 'logged_in'.
  access         TEXT NOT NULL DEFAULT 'everyone',
  -- Whether to record the identity of each downloader (owner-visible).
  track_downloads INTEGER NOT NULL DEFAULT 0,
  -- Secret slug for unauthenticated direct downloads via /d/<alias> (pro-only).
  -- NULL means no direct link. Kept separate from `id` so the direct URL is an
  -- unguessable capability, not derivable from the public /f/<id> share link.
  direct_alias   TEXT UNIQUE,
  views          INTEGER NOT NULL DEFAULT 0,
  downloads      INTEGER NOT NULL DEFAULT 0,
  -- Subset of `downloads` served via the anonymous /d/<alias> direct link.
  direct_downloads INTEGER NOT NULL DEFAULT 0,
  created_at     INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_files_owner ON files(owner);
-- Lookups when serving /d/<alias>. UNIQUE above already indexes it, but keep
-- this explicit for clarity; IF NOT EXISTS makes it a no-op alongside the
-- implicit unique index.
CREATE INDEX IF NOT EXISTS idx_files_direct_alias ON files(direct_alias);

-- One row per (file, user) like. Only logged-in users can like.
CREATE TABLE IF NOT EXISTS likes (
  file_id    TEXT NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  username   TEXT NOT NULL REFERENCES users(username) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (file_id, username)
);

-- Daily download counts, per file, for the trend chart. One row per
-- (file, day) that saw at least one download; days with none simply have no
-- row (the API zero-fills gaps when it builds a chart series).
CREATE TABLE IF NOT EXISTS download_daily (
  file_id TEXT NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  day     TEXT NOT NULL,          -- 'YYYY-MM-DD', UTC
  count   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (file_id, day)
);
CREATE INDEX IF NOT EXISTS idx_download_daily_file ON download_daily(file_id);

-- Download audit log, populated only for files with track_downloads = 1.
CREATE TABLE IF NOT EXISTS download_logs (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  file_id       TEXT NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  username      TEXT,           -- NULL for anonymous downloads (only if access='everyone')
  downloaded_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_download_logs_file ON download_logs(file_id);
