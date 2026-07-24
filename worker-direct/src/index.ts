// A standalone Worker (not part of the mirshare Pages project) that serves
// nothing but /d/<alias> — direct-download links. It's deployed on its own
// domain (see wrangler.toml) specifically so uploaded HTML/JS behind a
// direct link can never share an origin with the main app, and therefore
// can never reach the mirpass token sitting in the app's localStorage. The
// isolation is structural: this Worker simply doesn't contain the SPA,
// /api, or any auth code, so there's no path here that could serve them.

import { utcDay, withCharset } from "../../shared/direct";

interface Env {
  DB: D1Database;
  BUCKET: R2Bucket;
}

interface FileRow {
  id: string;
  filename: string;
  content_type: string;
  size: number;
}

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (request.method !== "GET") return jsonResponse({ error: "Not found" }, 404);

    const url = new URL(request.url);
    const match = url.pathname.match(/^\/d\/([^/]+)$/);
    if (!match) return jsonResponse({ error: "Not found" }, 404);
    const alias = match[1];

    const row = await env.DB.prepare(
      "SELECT id, filename, content_type, size FROM files WHERE direct_alias = ?"
    )
      .bind(alias)
      .first<FileRow>();
    if (!row) return jsonResponse({ error: "Not found" }, 404);

    const obj = await env.BUCKET.get(row.id);
    if (!obj) return jsonResponse({ error: "File data missing" }, 404);

    // Anonymous by design — no bearer token ever reaches this Worker, so
    // unlike the main app's authed download route, individual hits are
    // never logged, just counted (both the running total and the
    // day-bucketed series behind the trend chart).
    ctx.waitUntil(
      (async () => {
        await env.DB.prepare(
          "UPDATE files SET downloads = downloads + 1, direct_downloads = direct_downloads + 1 WHERE id = ?"
        )
          .bind(row.id)
          .run();
        await env.DB.prepare(
          `INSERT INTO download_daily (file_id, day, count) VALUES (?, ?, 1)
           ON CONFLICT (file_id, day) DO UPDATE SET count = count + 1`
        )
          .bind(row.id, utcDay())
          .run();
      })()
    );

    const headers = new Headers();
    headers.set("Content-Type", withCharset(row.content_type));
    headers.set("Content-Length", String(row.size));
    headers.set(
      "Content-Disposition",
      `inline; filename*=UTF-8''${encodeURIComponent(row.filename)}`
    );
    // Allow embedding in <img>, <video>, <iframe>, etc. on any origin.
    headers.set("Access-Control-Allow-Origin", "*");
    return new Response(obj.body, { headers });
  },
};
