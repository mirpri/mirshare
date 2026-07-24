/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_MIRPASS_APP_ID: string;
  readonly VITE_DIRECT_DOMAIN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

// The mirpass widget attaches this global once loaded.
interface Window {
  mirpassWidget?: {
    userInfo: {
      preferred_username?: string;
      nickname?: string;
      avatar_url?: string;
    } | null;
    // Underscore-prefixed but the widget's own button calls these directly;
    // they're the only programmatic entry points it exposes.
    _login?: () => void;
    _logout?: () => void;
  };
}
