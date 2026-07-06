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
  direct_link: boolean;
  views: number;
  downloads: number;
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
