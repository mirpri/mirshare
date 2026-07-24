// Dev-only fixture layer so `npm run dev` (Vite alone, no wrangler/D1) can
// render the auth-gated layouts (Manage, Admin, Share) without a real
// mirpass login or backend. Enable with ?mock=1, disable with ?mock=0 —
// the choice persists in localStorage across reloads. Never bundled into
// production (see the import.meta.env.DEV guard in main.tsx).
import type {
  AdminUserRow,
  DailyDownloadPoint,
  DownloaderRecord,
  FileMeta,
  LikerRecord,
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
    direct_alias: null,
    views: 12,
    downloads: 4,
    direct_downloads: 0,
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
    direct_alias: "a1b2c3d4",
    views: 3,
    downloads: 1,
    direct_downloads: 1,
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

const mockLikers: LikerRecord[] = [
  { username: "alice", created_at: now - 5_400_000 },
];

function mockDailyDownloads(days: number): DailyDownloadPoint[] {
  let dlData = [0,0,0,0,0,0,0,5,8,0,6,2,0,0,1,4,7,3,2,0]
  return Array.from({ length: days }, (_, i) => {
    const day = new Date(now - (days - 1 - i) * 86_400_000)
      .toISOString()
      .slice(0, 10);
    // A little synthetic trend so the chart has something to show.
    const count = dlData[i % dlData.length];
    return { day, count };
  });
}

// Shaped like the real mirpass /user/info payload (camelCase avatarUrl).
const mockPublicUsers: Record<
  string,
  { username: string; nickname: string | null; avatarUrl: string | null }
> = {
  dev: {
    username: "dev",
    nickname: "Dev User",
    avatarUrl: "https://api.pass.mirpri.com/blob/fdCPJFjC4hlBS-YHwlLQz",
  },
  alice: { username: "alice", nickname: "Alice", avatarUrl: null },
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

    if (path.startsWith("/api/") || url.includes("/user/info")) {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }

    if (path === "/api/me") return json(mockUser);

    // Public user info is fetched directly from mirpass (absolute URL), so
    // match on the full url rather than the origin-stripped path.
    if (url.includes("/user/info") && method === "GET") {
      const uname = new URL(url).searchParams.get("username") ?? "";
      const info = mockPublicUsers[uname];
      return info
        ? json({ message: "User info retrieved successfully", data: info })
        : json({ error: "User not found" }, 404);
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
      if (path.endsWith("/likers")) return json(mockLikers);
      if (path.includes("/downloads/daily")) {
        const params = new URLSearchParams(url.split("?")[1] ?? "");
        const days = parseInt(params.get("days") || "30", 10);
        return json(mockDailyDownloads(days));
      }
      if (method === "GET") return file ? json(file) : json({ error: "Not found" }, 404);
      if (method === "PATCH" && file) {
        const params = new URLSearchParams(url.split("?")[1] ?? "");
        if (params.has("filename")) file.filename = params.get("filename")!;
        // "Require login" and "log downloaders" are one switch — see _handler.ts.
        if (params.has("track")) {
          file.track_downloads = params.get("track") === "1";
          file.access = file.track_downloads ? "logged_in" : "everyone";
        }
        if (params.has("direct_link")) {
          const on = params.get("direct_link") === "1";
          file.direct_link = on;
          file.direct_alias = on ? "mockalias" : null;
        }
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
