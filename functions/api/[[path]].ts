import { Hono, type Context, type Next } from "hono";
import { handle } from "hono/cloudflare-pages";
import { cors } from "hono/cors";
import type {
  AdminUserRow,
  DownloaderRecord,
  FileAccess,
  FileMeta,
  PublicUserInfo,
  UserProfile,
} from "../../shared/types";

// --- Environment bindings (see wrangler.toml) ---
interface Env {
  DB: D1Database;
  BUCKET: R2Bucket;
  MIRPASS_APP_ID: string;
  MIRPASS_API_URL: string;
  DEFAULT_STORAGE_LIMIT: string;
  MAX_FILE_SIZE: string;
}

// The authenticated user attached to the request context.
interface AuthUser {
  username: string;
  nickname: string | null;
  avatarUrl: string | null;
  is_admin: boolean;
  is_pro: boolean;
  storage_limit: number;
}

type Vars = { user?: AuthUser };

type AppContext = Context<{ Bindings: Env; Variables: Vars }>;

const app = new Hono<{ Bindings: Env; Variables: Vars }>().basePath("/api");

app.use("*", cors());

// Diagnostics: confirm the deployed Function actually received its bindings and
// vars. No secrets are exposed (app id and API url are public identifiers).
// Visit /api/health after deploying to debug auth/binding issues.
app.get("/health", (c) =>
  c.json({
    ok: true,
    hasDB: !!c.env.DB,
    hasBucket: !!c.env.BUCKET,
    appId: c.env.MIRPASS_APP_ID || null,
    apiUrl: c.env.MIRPASS_API_URL || null,
    defaultStorageLimit: c.env.DEFAULT_STORAGE_LIMIT || null,
  })
);

// ------------------------------------------------------------------
// Helpers
// ------------------------------------------------------------------

const now = () => Date.now();

function genId(len = 12): string {
  const alphabet =
    "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  let out = "";
  for (const b of bytes) out += alphabet[b % alphabet.length];
  return out;
}

function bearer(c: { req: { header: (n: string) => string | undefined } }) {
  const h = c.req.header("Authorization") || "";
  const m = h.match(/^Bearer\s+(.+)$/i);
  return m ? m[1] : null;
}

type VerifyResult =
  | { ok: true; username: string; nickname: string | null; avatarUrl: string | null }
  | { ok: false; status: number; error: string };

// Verify a mirpass access token by calling the /userinfo endpoint.
// On success returns the username plus profile fields; on failure returns a
// specific status + reason so the client isn't left guessing why it got a 401.
async function verifyToken(env: Env, token: string): Promise<VerifyResult> {
  if (!env.MIRPASS_API_URL) {
    return { ok: false, status: 500, error: "Server missing MIRPASS_API_URL" };
  }
  let res: Response;
  try {
    res = await fetch(`${env.MIRPASS_API_URL}/userinfo`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    return { ok: false, status: 502, error: "Auth server unreachable" };
  }
  if (!res.ok) {
    return { ok: false, status: 401, error: "Invalid or expired token" };
  }
  const data = (await res.json().catch(() => ({}))) as {
    sub?: string;
    preferred_username?: string;
    nickname?: string;
    avatar_url?: string;
  };
  const username = data.preferred_username || data.sub;
  if (!username) {
    return { ok: false, status: 401, error: "Token has no subject" };
  }
  return {
    ok: true,
    username,
    nickname: data.nickname ?? null,
    avatarUrl: data.avatar_url ?? null,
  };
}

// Fetch display profile (nickname/avatar) for a freshly seen user.
// Look up a user, creating the row on first sight.
async function getOrCreateUser(
  env: Env,
  username: string,
  profile: { nickname: string | null; avatarUrl: string | null }
): Promise<AuthUser> {
  const existing = await env.DB.prepare(
    "SELECT username, is_admin, is_pro, storage_limit FROM users WHERE username = ?"
  )
    .bind(username)
    .first<{ username: string; is_admin: number; is_pro: number; storage_limit: number }>();

  if (existing) {
    return {
      username: existing.username,
      nickname: profile.nickname,
      avatarUrl: profile.avatarUrl,
      is_admin: !!existing.is_admin,
      is_pro: !!existing.is_pro,
      storage_limit: existing.storage_limit,
    };
  }

  const limit = parseInt(env.DEFAULT_STORAGE_LIMIT || "104857600", 10);
  const t = now();
  await env.DB.prepare(
    `INSERT INTO users (username, is_admin, storage_limit, created_at, updated_at)
     VALUES (?, 0, ?, ?, ?)
     ON CONFLICT(username) DO NOTHING`
  )
    .bind(username, limit, t, t)
    .run();

  return {
    username,
    nickname: profile.nickname,
    avatarUrl: profile.avatarUrl,
    is_admin: false,
    is_pro: false,
    storage_limit: limit,
  };
}

async function storageUsed(env: Env, username: string): Promise<number> {
  const row = await env.DB.prepare(
    "SELECT COALESCE(SUM(size), 0) AS used FROM files WHERE owner = ?"
  )
    .bind(username)
    .first<{ used: number }>();
  return row?.used ?? 0;
}

// Require auth; sets c.var.user or returns a specific error status.
async function requireAuth(c: AppContext, next: Next) {
  const token = bearer(c);
  if (!token) return c.json({ error: "Not authenticated" }, 401);
  const result = await verifyToken(c.env, token);
  if (!result.ok) {
    return c.json({ error: result.error }, result.status as 401 | 500 | 502);
  }
  const user = await getOrCreateUser(c.env, result.username, {
    nickname: result.nickname,
    avatarUrl: result.avatarUrl,
  });
  c.set("user", user);
  await next();
}

// Optional auth: sets c.var.user if a valid token is present, else continues.
async function optionalAuth(c: AppContext, next: Next) {
  const token = bearer(c);
  if (token) {
    const result = await verifyToken(c.env, token);
    if (result.ok)
      c.set(
        "user",
        await getOrCreateUser(c.env, result.username, {
          nickname: result.nickname,
          avatarUrl: result.avatarUrl,
        })
      );
  }
  await next();
}

interface FileRow {
  id: string;
  owner: string;
  filename: string;
  content_type: string;
  size: number;
  access: FileAccess;
  track_downloads: number;
  direct_link: number;
  views: number;
  downloads: number;
  created_at: number;
  updated_at: number;
}

async function toFileMeta(
  env: Env,
  row: FileRow,
  viewer?: AuthUser
): Promise<FileMeta> {
  const likeRow = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM likes WHERE file_id = ?"
  )
    .bind(row.id)
    .first<{ n: number }>();

  let likedByMe: boolean | undefined;
  if (viewer) {
    const mine = await env.DB.prepare(
      "SELECT 1 FROM likes WHERE file_id = ? AND username = ?"
    )
      .bind(row.id, viewer.username)
      .first();
    likedByMe = !!mine;
  }

  return {
    id: row.id,
    owner: row.owner,
    filename: row.filename,
    content_type: row.content_type,
    size: row.size,
    access: row.access,
    track_downloads: !!row.track_downloads,
    direct_link: !!row.direct_link,
    views: row.views,
    downloads: row.downloads,
    likes: likeRow?.n ?? 0,
    created_at: row.created_at,
    updated_at: row.updated_at,
    liked_by_me: likedByMe,
    is_owner: viewer ? viewer.username === row.owner : undefined,
  };
}

// ------------------------------------------------------------------
// Auth / profile
// ------------------------------------------------------------------

app.get("/me", requireAuth, async (c) => {
  const user = c.get("user")!;

  const profile: UserProfile = {
    username: user.username,
    nickname: user.nickname,
    avatar_url: user.avatarUrl,
    is_admin: user.is_admin,
    is_pro: user.is_pro,
    storage_limit: user.storage_limit,
    storage_used: await storageUsed(c.env, user.username),
  };
  return c.json(profile);
});

// Public display info (nickname/avatar) for an arbitrary username, e.g. to
// show a hover card over a file's owner. Proxies the mirpass service so the
// API URL stays server-side; no auth required since it's public info.
app.get("/users/:username/public", async (c) => {
  const username = c.req.param("username")!;
  if (!c.env.MIRPASS_API_URL) {
    return c.json({ error: "Server missing MIRPASS_API_URL" }, 500);
  }

  let res: Response;
  try {
    res = await fetch(
      `${c.env.MIRPASS_API_URL}/user/info?username=${encodeURIComponent(username)}`
    );
  } catch {
    return c.json({ error: "Auth server unreachable" }, 502);
  }
  if (res.status === 404) return c.json({ error: "Not found" }, 404);
  if (!res.ok) return c.json({ error: "Auth server error" }, 502);

  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const data = (body.data ?? body) as Record<string, unknown>;
  const info: PublicUserInfo = {
    username: (data.username as string) ?? username,
    nickname: (data.nickname as string | null) ?? null,
    avatar_url: (data.avatar_url as string | null) ?? null,
  };
  return c.json(info);
});

// ------------------------------------------------------------------
// Files: listing & CRUD
// ------------------------------------------------------------------

// List the current user's own files (manage page).
app.get("/files", requireAuth, async (c) => {
  const user = c.get("user")!;
  const { results } = await c.env.DB.prepare(
    "SELECT * FROM files WHERE owner = ? ORDER BY updated_at DESC"
  )
    .bind(user.username)
    .all<FileRow>();
  const metas = await Promise.all(
    (results ?? []).map((r) => toFileMeta(c.env, r, user))
  );
  return c.json(metas);
});

// Upload a new file. Body is the raw file bytes (streamed to R2); metadata is
// passed via query params.
app.post("/files", requireAuth, async (c) => {
  const user = c.get("user")!;
  const url = new URL(c.req.url);
  const filename = (url.searchParams.get("filename") || "file").slice(0, 255);
  const access: FileAccess =
    url.searchParams.get("access") === "logged_in" ? "logged_in" : "everyone";
  const track = url.searchParams.get("track") === "1" ? 1 : 0;
  const directLink = url.searchParams.get("direct_link") === "1" ? 1 : 0;
  const contentType =
    c.req.header("Content-Type") || "application/octet-stream";

  // Only pro users can enable direct links or download tracking
  if (directLink && !user.is_pro) {
    return c.json({ error: "Direct links are a pro feature" }, 403);
  }
  if (track && !user.is_pro) {
    return c.json({ error: "Download tracking is a pro feature" }, 403);
  }

  if (!c.req.raw.body) return c.json({ error: "Empty body" }, 400);

  const maxFile = parseInt(c.env.MAX_FILE_SIZE || "0", 10);
  const declared = parseInt(c.req.header("Content-Length") || "0", 10);
  if (maxFile > 0 && declared > maxFile) {
    return c.json({ error: "File exceeds the maximum allowed size" }, 413);
  }

  const used = await storageUsed(c.env, user.username);
  if (declared > 0 && used + declared > user.storage_limit) {
    return c.json({ error: "Storage quota exceeded" }, 413);
  }

  const id = genId();
  const obj = await c.env.BUCKET.put(id, c.req.raw.body, {
    httpMetadata: { contentType },
  });
  const size = obj.size;

  // Re-validate against actual bytes stored (Content-Length may be absent/wrong).
  if (
    (maxFile > 0 && size > maxFile) ||
    used + size > user.storage_limit
  ) {
    await c.env.BUCKET.delete(id);
    return c.json({ error: "Storage quota exceeded" }, 413);
  }

  const t = now();
  await c.env.DB.prepare(
    `INSERT INTO files
       (id, owner, filename, content_type, size, access, track_downloads, direct_link, views, downloads, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)`
  )
    .bind(id, user.username, filename, contentType, size, access, track, directLink, t, t)
    .run();

  const row = await c.env.DB.prepare("SELECT * FROM files WHERE id = ?")
    .bind(id)
    .first<FileRow>();
  return c.json(await toFileMeta(c.env, row!, user), 201);
});

// Public metadata for a share page. Increments the view counter.
app.get("/files/:id", optionalAuth, async (c) => {
  const id = c.req.param("id")!;
  const row = await c.env.DB.prepare("SELECT * FROM files WHERE id = ?")
    .bind(id)
    .first<FileRow>();
  if (!row) return c.json({ error: "Not found" }, 404);

  c.executionCtx.waitUntil(
    c.env.DB.prepare("UPDATE files SET views = views + 1 WHERE id = ?")
      .bind(id)
      .run()
  );
  row.views += 1;
  return c.json(await toFileMeta(c.env, row, c.get("user")));
});

// Update metadata (and optionally replace the file bytes) — owner only.
app.patch("/files/:id", requireAuth, async (c) => {
  const user = c.get("user")!;
  const id = c.req.param("id")!;
  const row = await c.env.DB.prepare("SELECT * FROM files WHERE id = ?")
    .bind(id)
    .first<FileRow>();
  if (!row) return c.json({ error: "Not found" }, 404);
  if (row.owner !== user.username) return c.json({ error: "Forbidden" }, 403);

  const url = new URL(c.req.url);
  let filename = row.filename;
  let access = row.access;
  let track = row.track_downloads;
  let directLink = row.direct_link;
  let size = row.size;
  let contentType = row.content_type;

  if (url.searchParams.has("filename"))
    filename = url.searchParams.get("filename")!.slice(0, 255);
  if (url.searchParams.has("access"))
    access =
      url.searchParams.get("access") === "logged_in" ? "logged_in" : "everyone";
  if (url.searchParams.has("track")) {
    const newTrack = url.searchParams.get("track") === "1" ? 1 : 0;
    // Only pro users can enable download tracking
    if (newTrack && !user.is_pro) {
      return c.json({ error: "Download tracking is a pro feature" }, 403);
    }
    track = newTrack;
  }
  if (url.searchParams.has("direct_link")) {
    const newDirectLink = url.searchParams.get("direct_link") === "1" ? 1 : 0;
    // Only pro users can enable direct links
    if (newDirectLink && !user.is_pro) {
      return c.json({ error: "Direct links are a pro feature" }, 403);
    }
    directLink = newDirectLink;
  }

  // If a new body is supplied, replace the stored object.
  if (c.req.raw.body && c.req.header("Content-Length") !== "0") {
    contentType = c.req.header("Content-Type") || contentType;
    const maxFile = parseInt(c.env.MAX_FILE_SIZE || "0", 10);
    const used = (await storageUsed(c.env, user.username)) - row.size;
    const obj = await c.env.BUCKET.put(id, c.req.raw.body, {
      httpMetadata: { contentType },
    });
    size = obj.size;
    if ((maxFile > 0 && size > maxFile) || used + size > user.storage_limit) {
      // Roll back to keep quota consistent is non-trivial; reject and warn.
      await c.env.BUCKET.delete(id);
      await c.env.DB.prepare("DELETE FROM files WHERE id = ?").bind(id).run();
      return c.json({ error: "Storage quota exceeded; file removed" }, 413);
    }
  }

  const t = now();
  await c.env.DB.prepare(
    `UPDATE files SET filename = ?, access = ?, track_downloads = ?, direct_link = ?, size = ?, content_type = ?, updated_at = ?
     WHERE id = ?`
  )
    .bind(filename, access, track, directLink, size, contentType, t, id)
    .run();

  const updated = await c.env.DB.prepare("SELECT * FROM files WHERE id = ?")
    .bind(id)
    .first<FileRow>();
  return c.json(await toFileMeta(c.env, updated!, user));
});

// Delete a file — owner only.
app.delete("/files/:id", requireAuth, async (c) => {
  const user = c.get("user")!;
  const id = c.req.param("id")!;
  const row = await c.env.DB.prepare("SELECT owner FROM files WHERE id = ?")
    .bind(id)
    .first<{ owner: string }>();
  if (!row) return c.json({ error: "Not found" }, 404);
  if (row.owner !== user.username) return c.json({ error: "Forbidden" }, 403);

  await c.env.BUCKET.delete(id);
  await c.env.DB.prepare("DELETE FROM files WHERE id = ?").bind(id).run();
  return c.json({ ok: true });
});

// Stream the file bytes. Enforces access control, counts the download, and
// records the downloader when tracking is enabled.
async function handleDownload(c: AppContext) {
  const id = c.req.param("id")!;
  const row = await c.env.DB.prepare("SELECT * FROM files WHERE id = ?")
    .bind(id)
    .first<FileRow>();
  if (!row) return c.json({ error: "Not found" }, 404);

  const viewer = c.get("user");
  // Allow download if: access is everyone, OR user is logged in, OR file has direct_link enabled
  if (row.access === "logged_in" && !viewer && !row.direct_link) {
    return c.json({ error: "Login required to download this file" }, 401);
  }

  const obj = await c.env.BUCKET.get(id);
  if (!obj) return c.json({ error: "File data missing" }, 404);

  c.executionCtx.waitUntil(
    (async () => {
      await c.env.DB.prepare(
        "UPDATE files SET downloads = downloads + 1 WHERE id = ?"
      )
        .bind(id)
        .run();
      if (row.track_downloads) {
        await c.env.DB.prepare(
          "INSERT INTO download_logs (file_id, username, downloaded_at) VALUES (?, ?, ?)"
        )
          .bind(id, viewer?.username ?? null, now())
          .run();
      }
    })()
  );

  const headers = new Headers();
  headers.set("Content-Type", row.content_type);
  headers.set("Content-Length", String(row.size));
  headers.set(
    "Content-Disposition",
    `attachment; filename*=UTF-8''${encodeURIComponent(row.filename)}`
  );
  return new Response(obj.body, { headers });
}

app.get("/files/:id/download", optionalAuth, handleDownload);

// Owner-only list of who downloaded a tracked file.
app.get("/files/:id/downloaders", requireAuth, async (c) => {
  const user = c.get("user")!;
  const id = c.req.param("id")!;
  const row = await c.env.DB.prepare("SELECT owner FROM files WHERE id = ?")
    .bind(id)
    .first<{ owner: string }>();
  if (!row) return c.json({ error: "Not found" }, 404);
  if (row.owner !== user.username) return c.json({ error: "Forbidden" }, 403);

  const { results } = await c.env.DB.prepare(
    "SELECT username, downloaded_at FROM download_logs WHERE file_id = ? ORDER BY downloaded_at DESC"
  )
    .bind(id)
    .all<DownloaderRecord>();
  return c.json(results ?? []);
});

// ------------------------------------------------------------------
// Likes
// ------------------------------------------------------------------

app.post("/files/:id/like", requireAuth, async (c) => {
  const user = c.get("user")!;
  const id = c.req.param("id")!;
  const exists = await c.env.DB.prepare("SELECT 1 FROM files WHERE id = ?")
    .bind(id)
    .first();
  if (!exists) return c.json({ error: "Not found" }, 404);

  const liked = await c.env.DB.prepare(
    "SELECT 1 FROM likes WHERE file_id = ? AND username = ?"
  )
    .bind(id, user.username)
    .first();

  if (liked) {
    await c.env.DB.prepare(
      "DELETE FROM likes WHERE file_id = ? AND username = ?"
    )
      .bind(id, user.username)
      .run();
  } else {
    await c.env.DB.prepare(
      "INSERT INTO likes (file_id, username, created_at) VALUES (?, ?, ?)"
    )
      .bind(id, user.username, now())
      .run();
  }

  const n = await c.env.DB.prepare(
    "SELECT COUNT(*) AS n FROM likes WHERE file_id = ?"
  )
    .bind(id)
    .first<{ n: number }>();
  return c.json({ liked: !liked, likes: n?.n ?? 0 });
});

// ------------------------------------------------------------------
// Admin
// ------------------------------------------------------------------

async function requireAdmin(c: AppContext, next: Next) {
  const user = c.get("user")!;
  if (!user.is_admin) return c.json({ error: "Admin only" }, 403);
  await next();
}

app.get("/admin/users", requireAuth, requireAdmin, async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT u.username, u.is_admin, u.is_pro, u.storage_limit, u.created_at,
            COALESCE(SUM(f.size), 0) AS storage_used,
            COUNT(f.id) AS file_count
     FROM users u
     LEFT JOIN files f ON f.owner = u.username
     GROUP BY u.username
     ORDER BY u.created_at DESC`
  ).all<{
    username: string;
    is_admin: number;
    is_pro: number;
    storage_limit: number;
    created_at: number;
    storage_used: number;
    file_count: number;
  }>();

  const rows: AdminUserRow[] = (results ?? []).map((r) => ({
    username: r.username,
    is_admin: !!r.is_admin,
    is_pro: !!r.is_pro,
    storage_limit: r.storage_limit,
    storage_used: r.storage_used,
    file_count: r.file_count,
    created_at: r.created_at,
  }));
  return c.json(rows);
});

// Full file listing across all users (admin file management).
app.get("/admin/files", requireAuth, requireAdmin, async (c) => {
  const user = c.get("user")!;
  const { results } = await c.env.DB.prepare(
    "SELECT * FROM files ORDER BY created_at DESC"
  ).all<FileRow>();
  const metas = await Promise.all(
    (results ?? []).map((r) => toFileMeta(c.env, r, user))
  );
  return c.json(metas);
});

// Delete any file, regardless of owner.
app.delete("/admin/files/:id", requireAuth, requireAdmin, async (c) => {
  const id = c.req.param("id")!;
  const row = await c.env.DB.prepare("SELECT id FROM files WHERE id = ?")
    .bind(id)
    .first<{ id: string }>();
  if (!row) return c.json({ error: "Not found" }, 404);

  await c.env.BUCKET.delete(id);
  await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM download_logs WHERE file_id = ?").bind(id),
    c.env.DB.prepare("DELETE FROM likes WHERE file_id = ?").bind(id),
    c.env.DB.prepare("DELETE FROM files WHERE id = ?").bind(id),
  ]);
  return c.json({ ok: true });
});

app.patch("/admin/users/:username", requireAuth, requireAdmin, async (c) => {
  const target = c.req.param("username")!;
  const body = (await c.req.json().catch(() => ({}))) as {
    storage_limit?: number;
    is_admin?: boolean;
    is_pro?: boolean;
  };

  const exists = await c.env.DB.prepare(
    "SELECT 1 FROM users WHERE username = ?"
  )
    .bind(target)
    .first();
  if (!exists) return c.json({ error: "Not found" }, 404);

  const sets: string[] = [];
  const binds: (string | number)[] = [];
  if (typeof body.storage_limit === "number" && body.storage_limit >= 0) {
    sets.push("storage_limit = ?");
    binds.push(Math.floor(body.storage_limit));
  }
  if (typeof body.is_admin === "boolean") {
    sets.push("is_admin = ?");
    binds.push(body.is_admin ? 1 : 0);
  }
  if (typeof body.is_pro === "boolean") {
    sets.push("is_pro = ?");
    binds.push(body.is_pro ? 1 : 0);
  }
  if (sets.length === 0) return c.json({ error: "Nothing to update" }, 400);

  sets.push("updated_at = ?");
  binds.push(now(), target);
  await c.env.DB.prepare(
    `UPDATE users SET ${sets.join(", ")} WHERE username = ?`
  )
    .bind(...binds)
    .run();
  return c.json({ ok: true });
});

// Delete a user and cascade-remove everything tied to them: their files (and
// each file's R2 object, likes, download logs), plus their likes/download
// records left on other users' files.
app.delete("/admin/users/:username", requireAuth, requireAdmin, async (c) => {
  const admin = c.get("user")!;
  const target = c.req.param("username")!;
  if (target === admin.username) {
    return c.json({ error: "You cannot delete your own account" }, 400);
  }

  const exists = await c.env.DB.prepare(
    "SELECT 1 FROM users WHERE username = ?"
  )
    .bind(target)
    .first();
  if (!exists) return c.json({ error: "Not found" }, 404);

  const { results: ownedFiles } = await c.env.DB.prepare(
    "SELECT id FROM files WHERE owner = ?"
  )
    .bind(target)
    .all<{ id: string }>();

  await Promise.all(
    (ownedFiles ?? []).map((f) => c.env.BUCKET.delete(f.id))
  );

  await c.env.DB.batch([
    c.env.DB.prepare(
      "DELETE FROM download_logs WHERE file_id IN (SELECT id FROM files WHERE owner = ?)"
    ).bind(target),
    c.env.DB.prepare(
      "DELETE FROM likes WHERE file_id IN (SELECT id FROM files WHERE owner = ?)"
    ).bind(target),
    c.env.DB.prepare("DELETE FROM likes WHERE username = ?").bind(target),
    c.env.DB.prepare("DELETE FROM download_logs WHERE username = ?").bind(
      target
    ),
    c.env.DB.prepare("DELETE FROM files WHERE owner = ?").bind(target),
    c.env.DB.prepare("DELETE FROM users WHERE username = ?").bind(target),
  ]);

  return c.json({ ok: true });
});

app.notFound((c) => c.json({ error: "Not found" }, 404));

// Direct download route for files with direct_link enabled (no auth required)
const directApp = new Hono<{ Bindings: Env; Variables: Vars }>();

directApp.get("/d/:id", async (c) => {
  const id = c.req.param("id")!;
  const row = await c.env.DB.prepare("SELECT * FROM files WHERE id = ?")
    .bind(id)
    .first<FileRow>();
  if (!row) return c.json({ error: "Not found" }, 404);

  // Only allow direct downloads if direct_link is enabled
  if (!row.direct_link) {
    return c.json({ error: "Direct download not enabled for this file" }, 403);
  }

  const obj = await c.env.BUCKET.get(id);
  if (!obj) return c.json({ error: "File data missing" }, 404);

  c.executionCtx.waitUntil(
    (async () => {
      await c.env.DB.prepare(
        "UPDATE files SET downloads = downloads + 1 WHERE id = ?"
      )
        .bind(id)
        .run();
      if (row.track_downloads) {
        await c.env.DB.prepare(
          "INSERT INTO download_logs (file_id, username, downloaded_at) VALUES (?, ?, ?)"
        )
          .bind(id, null, now())
          .run();
      }
    })()
  );

  const headers = new Headers();
  headers.set("Content-Type", row.content_type);
  headers.set("Content-Length", String(row.size));
  headers.set(
    "Content-Disposition",
    `attachment; filename*=UTF-8''${encodeURIComponent(row.filename)}`
  );
  return new Response(obj.body, { headers });
});

directApp.notFound((c) => c.json({ error: "Not found" }, 404));

// Combine both apps
const combinedApp = new Hono<{ Bindings: Env; Variables: Vars }>();
combinedApp.route("/", directApp);
combinedApp.route("/", app);

export const onRequest = handle(combinedApp);
