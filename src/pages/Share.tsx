import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { Copy, FileQuestion, Heart, Link2 } from "lucide-react";
import { api, type DownloadProgress } from "../lib/api";
import { useAuth } from "../lib/auth";
import { formatBytes, formatDate } from "../lib/format";
import { fileIcon } from "../lib/fileIcon";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import type { FileMeta } from "../../shared/types";

export default function Share() {
  const { id } = useParams<{ id: string }>();
  const { token, login } = useAuth();
  const [file, setFile] = useState<FileMeta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [dlProgress, setDlProgress] = useState<DownloadProgress | null>(null);
  const [copiedDirect, setCopiedDirect] = useState(false);

  useEffect(() => {
    if (!id) return;
    setFile(null);
    setError(null);
    api
      .getFile(id)
      .then(setFile)
      .catch((e) => setError(e.message));
  }, [id, token]);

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
    if (!file) return;
    navigator.clipboard.writeText(`${window.location.origin}/d/${file.id}`);
    setCopiedDirect(true);
    setTimeout(() => setCopiedDirect(false), 1500);
  }

  if (error)
    return (
      <div className="mx-auto max-w-lg text-center">
        <Card className="flex flex-col items-center gap-3 py-10">
          <FileQuestion size={32} className="text-muted" />
          <p className="text-body">File not found or access removed.</p>
          <Link to="/">
            <Button size="sm">Back home</Button>
          </Link>
        </Card>
      </div>
    );

  if (!file)
    return (
      <div className="mx-auto max-w-lg">
        <Card className="space-y-4">
          <div className="h-6 w-2/3 animate-pulse rounded-xs bg-hover" />
          <div className="h-4 w-1/3 animate-pulse rounded-xs bg-hover" />
          <div className="h-10 w-full animate-pulse rounded-xs bg-hover" />
        </Card>
      </div>
    );

  const needsLogin = file.access === "logged_in" && !token;
  const Icon = fileIcon(file.filename);

  return (
    <div className="mx-auto max-w-lg">
      <Card>
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-2">
            <Icon size={20} className="mt-0.5 shrink-0 text-muted" />
            <div className="min-w-0">
              <h1 className="truncate text-xl font-semibold" title={file.filename}>
                {file.filename}
              </h1>
              <p className="mt-1 text-sm text-muted">
                {formatBytes(file.size)} · shared by {file.owner}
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

        <dl className="mt-6 grid grid-cols-2 gap-4 text-sm">
          <Stat label="Views" value={file.views} />
          <Stat label="Downloads" value={file.downloads} />
          <Stat label="Created" value={formatDate(file.created_at)} />
          <Stat label="Updated" value={formatDate(file.updated_at)} />
        </dl>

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
                {downloading ? "Downloading…" : "Download"}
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

        {file.direct_link && (
          <div className="mt-4 rounded-xs border border-accent bg-accent/5 p-4">
            <div className="flex items-center gap-2">
              <Link2 size={16} className="text-accent" />
              <p className="text-sm font-semibold text-body">
                Direct download link
              </p>
            </div>
            <p className="mt-1 text-xs text-muted">
              Share this link with anyone — no login required to download
            </p>
            <div className="mt-3 flex items-center gap-2">
              <code className="flex-1 truncate rounded-xs border border-border bg-card px-3 py-2 text-xs font-mono text-body">
                {`${window.location.origin}/d/${file.id}`}
              </code>
              <Button size="sm" onClick={copyDirectLink} icon={<Copy size={14} />}>
                {copiedDirect ? "Copied!" : "Copy"}
              </Button>
            </div>
          </div>
        )}
      </Card>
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
