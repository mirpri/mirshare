// Dev-only fixture layer so `npm run dev` (Vite alone, no wrangler/D1) can
// render the auth-gated layouts (Manage, Admin, Share) without a real
// mirpass login or backend. Enable with ?mock=1, disable with ?mock=0 —
// the choice persists in localStorage across reloads. Never bundled into
// production (see the import.meta.env.DEV guard in main.tsx).
import type {
  AdminUserRow,
  DownloaderRecord,
  FileMeta,
  PublicUserInfo,
  UserProfile,
} from "../../shared/types";

const APP_ID = import.meta.env.VITE_MIRPASS_APP_ID;
const STORAGE_KEY = `mirpass_${APP_ID}`;

const mockUser: UserProfile = {
  username: "dev",
  nickname: "Dev User",
  avatar_url: null,
  is_admin: true,
  is_pro: true,
  storage_limit: 200 * 1024 * 1024,
  storage_used: 42 * 1024 * 1024,
};

const now = Date.now();
let mockFiles: FileMeta[] = [
  {
    id: "f1",
    owner: "dev",
    filename: "roadmap.pdf",
    content_type: "application/pdf",
    size: 245_000,
    access: "everyone",
    track_downloads: true,
    direct_link: false,
    views: 12,
    downloads: 4,
    likes: 2,
    created_at: now - 3 * 86_400_000,
    updated_at: now - 3_600_000,
    liked_by_me: false,
    is_owner: true,
  },
  {
    id: "f2",
    owner: "dev",
    filename: "screenshot.png",
    content_type: "image/png",
    size: 890_000,
    access: "logged_in",
    track_downloads: false,
    direct_link: true,
    views: 3,
    downloads: 1,
    likes: 1,
    created_at: now - 86_400_000,
    updated_at: now - 86_400_000,
    liked_by_me: true,
    is_owner: true,
  },
];

const mockDownloaders: DownloaderRecord[] = [
  { username: "alice", downloaded_at: now - 7_200_000 },
  { username: null, downloaded_at: now - 3_600_000 },
];

const mockPublicUsers: Record<string, PublicUserInfo> = {
  dev: { username: "dev", nickname: "Dev User", avatar_url: null },
  alice: { username: "alice", nickname: "Alice", avatar_url: null },
};

const mockAdminRows: AdminUserRow[] = [
  {
    username: "dev",
    is_admin: true,
    is_pro: true,
    storage_limit: mockUser.storage_limit,
    storage_used: mockUser.storage_used,
    file_count: 2,
    created_at: now - 30 * 86_400_000,
  },
  {
    username: "alice",
    is_admin: false,
    is_pro: false,
    storage_limit: 100 * 1024 * 1024,
    storage_used: 95 * 1024 * 1024,
    file_count: 5,
    created_at: now - 10 * 86_400_000,
  },
];

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export function installDevMock() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ access_token: "dev-mock-token", expires_at: Date.now() + 3_600_000 })
  );

  const realFetch = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const path = url.replace(location.origin, "");
    const method = (init?.method ?? "GET").toUpperCase();

    if (path === "/api/me") return json(mockUser);

    const publicUserMatch = path.match(/^\/api\/users\/([^/?]+)\/public/);
    if (publicUserMatch && method === "GET") {
      const info = mockPublicUsers[publicUserMatch[1]];
      return info ? json(info) : json({ error: "Not found" }, 404);
    }

    if (path === "/api/files" && method === "GET") return json(mockFiles);

    const fileMatch = path.match(/^\/api\/files\/([^/?]+)/);
    if (fileMatch) {
      const id = fileMatch[1];
      const file = mockFiles.find((f) => f.id === id);

      if (path.endsWith("/like") && method === "POST") {
        if (!file) return json({ error: "Not found" }, 404);
        file.liked_by_me = !file.liked_by_me;
        file.likes += file.liked_by_me ? 1 : -1;
        return json({ liked: file.liked_by_me, likes: file.likes });
      }
      if (path.endsWith("/downloaders")) return json(mockDownloaders);
      if (method === "GET") return file ? json(file) : json({ error: "Not found" }, 404);
      if (method === "PATCH" && file) {
        const params = new URLSearchParams(url.split("?")[1] ?? "");
        if (params.has("filename")) file.filename = params.get("filename")!;
        if (params.has("access")) file.access = params.get("access") as FileMeta["access"];
        if (params.has("track")) file.track_downloads = params.get("track") === "1";
        if (params.has("direct_link")) file.direct_link = params.get("direct_link") === "1";
        file.updated_at = Date.now();
        return json(file);
      }
      if (method === "DELETE") {
        mockFiles = mockFiles.filter((f) => f.id !== id);
        return json({ ok: true });
      }
    }

    if (path === "/api/admin/users" && method === "GET") return json(mockAdminRows);

    const adminUserMatch = path.match(/^\/api\/admin\/users\/([^/?]+)/);
    if (adminUserMatch && method === "PATCH") {
      const row = mockAdminRows.find((r) => r.username === adminUserMatch[1]);
      if (row) Object.assign(row, JSON.parse((init?.body as string) ?? "{}"));
      return json({ ok: true });
    }
    if (adminUserMatch && method === "DELETE") {
      const target = adminUserMatch[1];
      const idx = mockAdminRows.findIndex((r) => r.username === target);
      if (idx === -1) return json({ error: "Not found" }, 404);
      mockAdminRows.splice(idx, 1);
      mockFiles = mockFiles.filter((f) => f.owner !== target);
      return json({ ok: true });
    }

    if (path === "/api/admin/files" && method === "GET") return json(mockFiles);

    const adminFileMatch = path.match(/^\/api\/admin\/files\/([^/?]+)/);
    if (adminFileMatch && method === "DELETE") {
      const id = adminFileMatch[1];
      mockFiles = mockFiles.filter((f) => f.id !== id);
      return json({ ok: true });
    }

    return realFetch(input as RequestInfo, init);
  };

  // eslint-disable-next-line no-console
  console.info(
    "%c[mirshare] dev mock enabled — /api/* is faked, signed in as 'dev'. Add ?mock=0 to disable.",
    "color:#7dcfff"
  );
}
