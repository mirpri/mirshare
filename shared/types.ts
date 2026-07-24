// Types shared between the frontend (src) and the API (functions).

export type FileAccess = "everyone" | "logged_in";

export interface UserProfile {
  username: string;
  nickname: string | null;
  avatar_url: string | null;
  is_admin: boolean;
  is_pro: boolean;
  storage_limit: number; // bytes
  storage_used: number; // bytes, sum of owned files
}

export interface FileMeta {
  id: string;
  owner: string;
  filename: string;
  content_type: string;
  size: number;
  access: FileAccess;
  track_downloads: boolean;
  // Whether a direct-download link is enabled. Only reported truthfully to
  // logged-in viewers; always false for anonymous viewers so the link's
  // existence stays hidden from them.
  direct_link: boolean;
  // The secret /d/<alias> slug. Only present for logged-in viewers; null when
  // disabled or when the viewer isn't allowed to see it.
  direct_alias: string | null;
  views: number;
  downloads: number;
  // Subset of `downloads` that came via the anonymous /d/<alias> direct link.
  direct_downloads: number;
  likes: number;
  created_at: number;
  updated_at: number;
  // Only present when the viewer is authenticated.
  liked_by_me?: boolean;
  // Only present when the viewer owns the file.
  is_owner?: boolean;
}

export interface PublicUserInfo {
  username: string;
  nickname: string | null;
  avatar_url: string | null;
}

export interface DownloaderRecord {
  username: string | null;
  downloaded_at: number;
}

export interface LikerRecord {
  username: string;
  created_at: number;
}

export interface DailyDownloadPoint {
  day: string; // 'YYYY-MM-DD', UTC
  count: number;
}

export interface AdminUserRow {
  username: string;
  is_admin: boolean;
  is_pro: boolean;
  storage_limit: number;
  storage_used: number;
  file_count: number;
  created_at: number;
}

export interface ApiError {
  error: string;
}
