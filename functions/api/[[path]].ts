// Thin route shim — Cloudflare Pages only invokes Functions whose file-system
// path matches the request URL. This file ensures /api/* requests are handled
// by the shared Hono app defined in _handler.ts.
export { onRequest } from "../_handler";
