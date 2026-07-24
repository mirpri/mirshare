import { useEffect, useState, useRef } from "react";
import { useParams, Link } from "react-router-dom";
import { ArrowUpRight, Check, Copy, FileQuestion, Heart, User } from "lucide-react";
import { api, type DownloadProgress } from "../lib/api";
import { useAuth } from "../lib/auth";
import { formatBytes, formatDate } from "../lib/format";
import { fileIcon } from "../lib/fileIcon";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { DownloadTrendChart } from "../components/DownloadTrendChart";
import type {
  DailyDownloadPoint,
  FileMeta,
  PublicUserInfo,
} from "../../shared/types";

const DIRECT_DOMAIN = import.meta.env.VITE_DIRECT_DOMAIN;

function directLinkUrl(alias: string): string {
  const origin = DIRECT_DOMAIN
    ? `https://${DIRECT_DOMAIN}`
    : window.location.origin;
  return `${origin}/d/${alias}`;
}

export default function Share() {
  const innerRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | "auto">("auto");
  const { id } = useParams<{ id: string }>();
  const { token, user, login } = useAuth();

  useEffect(() => {
    if (!innerRef.current) return;
    const observer = new ResizeObserver(() => {
      if (innerRef.current) {
        setHeight(innerRef.current.offsetHeight);
      }
    });
    observer.observe(innerRef.current);
    return () => observer.disconnect();
  }, []);
  const [file, setFile] = useState<FileMeta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [dlProgress, setDlProgress] = useState<DownloadProgress | null>(null);
  const [copiedDirect, setCopiedDirect] = useState(false);
  const [daily, setDaily] = useState<DailyDownloadPoint[] | null>(null);

  useEffect(() => {
    if (!id) return;
    setFile(null);
    setError(null);
    api
      .getFile(id)
      .then(setFile)
      .catch((e) => setError(e.message));
  }, [id, token]);

  useEffect(() => {
    if (!file || file.downloads === 0) return;
    setDaily(null);
    api
      .downloadsDaily(file.id, 7)
      .then(setDaily)
      .catch(() => setDaily([]));
  }, [file?.id]);

  useEffect(() => {
    if (!file) return;
    document.title = `${file.filename} · Mirshare`;
    return () => {
      document.title = "Mirshare";
    };
  }, [file]);

  async function like() {
    if (!id || !file) return;
    setBusy(true);
    try {
      const r = await api.toggleLike(id);
      setFile({ ...file, likes: r.likes, liked_by_me: r.liked });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    if (!file) return;
    setDownloading(true);
    setDownloadError(null);
    setDlProgress(null);
    try {
      await api.downloadFile(file.id, file.filename, setDlProgress);
    } catch (e) {
      setDownloadError((e as Error).message);
    } finally {
      setDownloading(false);
      setDlProgress(null);
    }
  }

  function copyDirectLink() {
    if (!file || !file.direct_alias) return;
    navigator.clipboard.writeText(directLinkUrl(file.direct_alias));
    setCopiedDirect(true);
    setTimeout(() => setCopiedDirect(false), 1500);
  }

  function openDirectLink() {
    if (!file || !file.direct_alias) return;
    window.open(directLinkUrl(file.direct_alias), "_blank");
  }

  let content;
  if (error) {
    content = (
      <Card key="error">
        <div className="flex flex-col items-center gap-3 py-10 text-center">
          <FileQuestion size={32} className="text-muted" />
          <p className="text-body">File not found or access removed.</p>
          <Link to="/">
            <Button size="sm">Back home</Button>
          </Link>
        </div>
      </Card>
    );
  } else if (!file) {
    content = (
      <Card key="loading" className="space-y-4">
        <div className="my-2 h-6 w-2/3 animate-pulse rounded-xs bg-hover" />
        <div className="my-2 h-4 w-1/3 animate-pulse rounded-xs bg-hover" />
        <div className="my-2 h-10 w-full animate-pulse rounded-xs bg-hover" />
      </Card>
    );
  } else {
    const needsLogin = file.access === "logged_in" && !token;
    const Icon = fileIcon(file.filename);

    content = (
      <Card key="data">
        <div className="flex flex-col gap-3 xs:flex-row xs:items-start xs:justify-between xs:gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <Icon size={32} className="mt-0.5 shrink-0 text-muted" />
            <div className="min-w-0">
              <h1 className="truncate text-xl font-semibold" title={file.filename}>
                {file.filename}
              </h1>
              <p className="mt-1 text-sm text-muted">
                {formatBytes(file.size)} · by{" "}
                <OwnerInfo username={file.owner} />
              </p>
            </div>
          </div>
          <Button
            size="sm"
            onClick={token ? like : login}
            disabled={busy}
            title={token ? "Like this file" : "Sign in to like"}
            icon={<Heart size={14} fill={file.liked_by_me ? "currentColor" : "none"} />}
            style={file.liked_by_me ? { color: "var(--status-error)", borderColor: "var(--status-error)" } : {}}
          >
            {file.likes}
          </Button>
        </div>

        <dl className="mt-6 grid grid-cols-2 gap-3 text-sm sm:gap-4">
          <Stat label="Views" value={file.views} />
          <Stat label="Downloads" value={file.downloads} />
          <Stat label="Created" value={formatDate(file.created_at)} />
          <Stat label="Updated" value={formatDate(file.updated_at)} />
        </dl>

        {file.downloads > 0 && <DownloadTrendChart data={daily} />}

        {file.direct_link && file.direct_alias && token && (
          <div className="mt-4">
            <h2 className="text-xs tracking-wide text-muted uppercase">
              Direct Link
            </h2>
            <div className="mt-3 flex flex-row gap-1">
              <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap rounded-xs border border-border bg-card px-3 py-2 text-xs font-mono text-body">
                {directLinkUrl(file.direct_alias)}
              </code>
              <Button onClick={copyDirectLink} icon={!copiedDirect ? <Copy size={14} />:<Check size={14} />} />
              <Button onClick={openDirectLink} icon={<ArrowUpRight size={14} />} />
            </div>
          </div>
        )}

        <div className="mt-6">
          {needsLogin ? (
            <div className="flex items-center justify-between gap-3 rounded-xs bg-warning/15 px-4 py-3 text-sm text-warning">
              <span>Sign in to download this file.</span>
              <Button size="sm" onClick={login}>
                Sign in
              </Button>
            </div>
          ) : (
            <div>
              <Button variant="primary" block onClick={download} disabled={downloading}>
                {downloading
                  ? "Downloading…"
                  : file.track_downloads && user
                    ? `Download as ${user.username}`
                    : "Download"}
              </Button>
              {downloading && dlProgress && dlProgress.total > 0 && (
                <div className="mt-3">
                  <div className="flex justify-between text-xs text-muted">
                    <span>
                      {formatBytes(dlProgress.loaded)} / {formatBytes(dlProgress.total)}
                    </span>
                    <span>{formatBytes(dlProgress.speed)}/s</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-xs bg-hover">
                    <div
                      className="h-full bg-accent transition-all duration-150"
                      style={{
                        width: `${Math.min(100, (dlProgress.loaded / dlProgress.total) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              )}
              {downloadError && <p className="mt-2 text-sm text-error">{downloadError}</p>}
            </div>
          )}
        </div>
      </Card>
    );
  }

  return (
    <div
      className="mx-auto w-full max-w-lg overflow-hidden transition-[height] duration-300 ease-in-out"
      style={{ height: height === "auto" ? "auto" : height }}
    >
      <div ref={innerRef}>
        {content}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <dt className="text-xs tracking-wide text-muted uppercase">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

function OwnerInfo({ username }: { username: string }) {
  const [info, setInfo] = useState<PublicUserInfo | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .publicUser(username)
      .then((r) => {
        if (!cancelled) setInfo(r);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [username]);

  return (
    <span className="inline-flex items-center gap-1 align-middle whitespace-nowrap leading-none">
      {info?.avatar_url ? (
        <img
          src={info.avatar_url}
          alt=""
          className="h-4 w-4 shrink-0 rounded-full object-cover"
        />
      ) : (
        <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-hover text-muted">
          <User size={10} />
        </span>
      )}
      <span>
        {info?.nickname ? `${info.nickname} ` : ""}
        <span>@{username}</span>
      </span>
    </span>
  );
}
