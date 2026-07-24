// Logic shared between the main app's Pages Functions (functions/_handler.ts)
// and the standalone direct-download Worker (worker-direct/src/index.ts) —
// both read and write the same D1 database, so anything that shapes what
// goes in it has to stay identical across the two deployments.

// 'YYYY-MM-DD' in UTC — the bucket key for the daily download chart.
export function utcDay(ts = Date.now()): string {
  return new Date(ts).toISOString().slice(0, 10);
}

// Uploaded files are always stored/read as UTF-8 text. Browsers set e.g. just
// "text/html" (no charset) on upload, and without a charset in the response
// header they fall back to guessing the encoding — garbling non-ASCII (e.g.
// Chinese) content that lacks its own <meta charset> tag. Force charset=utf-8
// on text-ish types so served files always render correctly.
export function withCharset(contentType: string): string {
  if (/charset=/i.test(contentType)) return contentType;
  const base = contentType.split(";")[0]!.trim().toLowerCase();
  const isText =
    base.startsWith("text/") ||
    base === "application/json" ||
    base === "application/javascript" ||
    base === "application/xml" ||
    base === "image/svg+xml";
  return isText ? `${contentType}; charset=utf-8` : contentType;
}
