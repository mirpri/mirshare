import { readToken } from "./auth";
import type {
  AdminUserRow,
  DailyDownloadPoint,
  DownloaderRecord,
  FileMeta,
  LikerRecord,
  PublicUserInfo,
} from "../../shared/types";

export interface DownloadProgress {
  loaded: number;
  total: number;
  speed: number; // bytes per second
}

// The mirpass auth server. Public endpoints (e.g. /user/info) are called
// straight from the browser, mirroring the widget's own cross-origin calls.
const MIRPASS_API_URL =
  import.meta.env.VITE_MIRPASS_API_URL || "https://api.pass.mirpri.com";

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = readToken();
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const res = await fetch(path, { ...init, headers });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) msg = body.error;
    } catch {
      /* ignore */
    }
    throw new Error(msg);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  me: () => request<import("../../shared/types").UserProfile>("/api/me"),

  listMyFiles: () => request<FileMeta[]>("/api/files"),

  getFile: (id: string) => request<FileMeta>(`/api/files/${id}`),

  upload: (
    file: File,
    opts: { track: boolean; direct_link?: boolean },
    onProgress?: (pct: number) => void
  ) =>
    new Promise<FileMeta>((resolve, reject) => {
      const token = readToken();
      const params = new URLSearchParams({
        filename: file.name,
        track: opts.track ? "1" : "0",
        direct_link: opts.direct_link ? "1" : "0",
      });
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `/api/files?${params.toString()}`);
      if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
      xhr.setRequestHeader(
        "Content-Type",
        file.type || "application/octet-stream"
      );
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && onProgress)
          onProgress(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(JSON.parse(xhr.responseText) as FileMeta);
        } else {
          let msg = `Upload failed (${xhr.status})`;
          try {
            msg = (JSON.parse(xhr.responseText) as { error: string }).error;
          } catch {
            /* ignore */
          }
          reject(new Error(msg));
        }
      };
      xhr.onerror = () => reject(new Error("Network error during upload"));
      xhr.send(file);
    }),

  updateFile: (
    id: string,
    opts: { filename?: string; track?: boolean; direct_link?: boolean }
  ) => {
    const params = new URLSearchParams();
    if (opts.filename !== undefined) params.set("filename", opts.filename);
    if (opts.track !== undefined) params.set("track", opts.track ? "1" : "0");
    if (opts.direct_link !== undefined) params.set("direct_link", opts.direct_link ? "1" : "0");
    return request<FileMeta>(`/api/files/${id}?${params.toString()}`, {
      method: "PATCH",
      headers: { "Content-Length": "0" },
    });
  },

  replaceFile: (
    id: string,
    file: File,
    onProgress?: (pct: number) => void
  ) =>
    new Promise<FileMeta>((resolve, reject) => {
      const token = readToken();
      const xhr = new XMLHttpRequest();
      xhr.open("PATCH", `/api/files/${id}`);
      if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
      xhr.setRequestHeader(
        "Content-Type",
        file.type || "application/octet-stream"
      );
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && onProgress)
          onProgress(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(JSON.parse(xhr.responseText) as FileMeta);
        } else {
          let msg = `Replace failed (${xhr.status})`;
          try {
            msg = (JSON.parse(xhr.responseText) as { error: string }).error;
          } catch {
            /* ignore */
          }
          reject(new Error(msg));
        }
      };
      xhr.onerror = () => reject(new Error("Network error during replace"));
      xhr.send(file);
    }),

  deleteFile: (id: string) =>
    request<{ ok: true }>(`/api/files/${id}`, { method: "DELETE" }),

  toggleLike: (id: string) =>
    request<{ liked: boolean; likes: number }>(`/api/files/${id}/like`, {
      method: "POST",
    }),

  downloaders: (id: string) =>
    request<DownloaderRecord[]>(`/api/files/${id}/downloaders`),

  likers: (id: string) => request<LikerRecord[]>(`/api/files/${id}/likers`),

  downloadsDaily: (id: string, days = 30) =>
    request<DailyDownloadPoint[]>(
      `/api/files/${id}/downloads/daily?days=${days}`
    ),

  // Public display info (nickname/avatar), fetched directly from mirpass.
  // No auth: it's public and cross-origin, like the widget's /userinfo call.
  publicUser: async (username: string): Promise<PublicUserInfo> => {
    const res = await fetch(
      `${MIRPASS_API_URL}/user/info?username=${encodeURIComponent(username)}`
    );
    if (!res.ok) throw new Error(`Request failed (${res.status})`);
    // mirpass wraps success payloads as { message, data } and returns the
    // avatar as camelCase `avatarUrl`; tolerate a flat body / snake_case too.
    type RawUser = {
      username?: string;
      nickname?: string | null;
      avatarUrl?: string | null;
      avatar_url?: string | null;
    };
    const body = (await res.json()) as { data?: RawUser } | RawUser;
    const data = ("data" in body && body.data ? body.data : body) as RawUser;
    return {
      username: data.username ?? username,
      nickname: data.nickname ?? null,
      avatar_url: data.avatarUrl ?? data.avatar_url ?? null,
    };
  },

  downloadFile: async (
    id: string,
    filename: string,
    onProgress?: (p: DownloadProgress) => void
  ) => {
    const token = readToken();
    const headers = new Headers();
    if (token) headers.set("Authorization", `Bearer ${token}`);
    const res = await fetch(`/api/files/${id}/download`, { headers });
    if (!res.ok) {
      let msg = `Download failed (${res.status})`;
      try {
        const body = (await res.json()) as { error?: string };
        if (body.error) msg = body.error;
      } catch {
        /* ignore */
      }
      throw new Error(msg);
    }

    const total = Number(res.headers.get("Content-Length")) || 0;
    const reader = res.body?.getReader();
    if (!reader) throw new Error("No response body");

    const chunks: BlobPart[] = [];
    let loaded = 0;
    const startTime = Date.now();
    let lastReport = startTime;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(new Uint8Array(value));
      loaded += value.length;

      const now = Date.now();
      if (onProgress && now - lastReport >= 100) {
        const elapsed = (now - startTime) / 1000;
        onProgress({ loaded, total, speed: elapsed > 0 ? loaded / elapsed : 0 });
        lastReport = now;
      }
    }

    if (onProgress) {
      const elapsed = (Date.now() - startTime) / 1000;
      onProgress({ loaded, total, speed: elapsed > 0 ? loaded / elapsed : 0 });
    }

    const blob = new Blob(chunks);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  },

  // Admin
  adminUsers: () => request<AdminUserRow[]>("/api/admin/users"),
  adminUpdateUser: (
    username: string,
    patch: { storage_limit?: number; is_admin?: boolean; is_pro?: boolean }
  ) =>
    request<{ ok: true }>(`/api/admin/users/${username}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    }),
  adminDeleteUser: (username: string) =>
    request<{ ok: true }>(`/api/admin/users/${username}`, {
      method: "DELETE",
    }),

  adminFiles: () => request<FileMeta[]>("/api/admin/files"),
  adminDeleteFile: (id: string) =>
    request<{ ok: true }>(`/api/admin/files/${id}`, { method: "DELETE" }),
};
