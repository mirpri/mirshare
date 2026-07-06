// Thin route shim — Cloudflare Pages only invokes Functions whose file-system
// path matches the request URL. This file ensures /d/* requests (direct
// download capability URLs) are handled by the shared Hono app in _handler.ts.
export { onRequest } from "../_handler";
