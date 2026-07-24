-- Split direct-link downloads out into their own counter.
--
-- Before: /d/<alias> downloads were folded into the same `downloads` counter
-- as authenticated downloads, with an opt-in per-user log entry (always
-- username=NULL since that route never checked a bearer token).
-- After:  `direct_downloads` tracks that route separately (still included in
-- `downloads` too), and no per-download log row is written for it anymore.
--
-- Apply once against an existing DB, e.g.:
--   wrangler d1 execute mirshare-db --remote --file=./migrations/0002_direct_downloads.sql
-- New databases created from schema.sql already have this column.

ALTER TABLE files ADD COLUMN direct_downloads INTEGER NOT NULL DEFAULT 0;
