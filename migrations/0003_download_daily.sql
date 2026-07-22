-- Add the daily download-count table backing the last-N-days trend chart.
--
-- Apply once against an existing DB, e.g.:
--   wrangler d1 execute mirshare-db --remote --file=./migrations/0003_download_daily.sql
-- New databases created from schema.sql already have this table.

CREATE TABLE IF NOT EXISTS download_daily (
  file_id TEXT NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  day     TEXT NOT NULL,          -- 'YYYY-MM-DD', UTC
  count   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (file_id, day)
);
CREATE INDEX IF NOT EXISTS idx_download_daily_file ON download_daily(file_id);
