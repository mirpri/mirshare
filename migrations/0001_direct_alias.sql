-- Migrate the direct-link feature from a boolean flag to a secret alias slug.
--
-- Before: files.direct_link INTEGER (0/1). The direct URL was /d/<id>, which
-- anyone could derive from the public /f/<id> share link.
-- After:  files.direct_alias TEXT UNIQUE. The direct URL is /d/<alias>, an
-- unguessable slug decoupled from the public id and only revealed to
-- logged-in viewers.
--
-- Apply once against an existing DB, e.g.:
--   wrangler d1 execute mirshare-db --remote --file=./migrations/0001_direct_alias.sql
-- New databases created from schema.sql already have direct_alias and should
-- NOT run this migration.

ALTER TABLE files ADD COLUMN direct_alias TEXT;

-- Backfill: mint an alias for files that currently have a direct link enabled.
-- randomblob() is evaluated per row, so each gets a distinct 8-char hex slug.
UPDATE files SET direct_alias = lower(hex(randomblob(4))) WHERE direct_link = 1;

CREATE UNIQUE INDEX IF NOT EXISTS idx_files_direct_alias ON files(direct_alias);

ALTER TABLE files DROP COLUMN direct_link;
