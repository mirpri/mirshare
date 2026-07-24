import { Link } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { Button } from "../components/ui/Button";

export default function Home() {
  const { token, login } = useAuth();
  return (
    <div
      className="mx-auto flex flex-1 max-w-2xl flex-col items-center justify-center text-center"
      style={{ animation: "mp-fade 0.3s var(--ease-out)" }}
    >
      <span className="mb-3 font-mono text-xs tracking-wide text-muted">
        $ mirshare --init
      </span>
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
        Share files, simply.
      </h1>
      <p className="mt-4 text-lg text-muted">
        Upload a file, get a clean share link, and see exactly how many people
        viewed and downloaded it. Sign in with mirpass to get started.
      </p>
      <div className="mt-8 flex justify-center gap-3">
        {token ? (
          <Link to="/manage">
            <Button variant="primary" size="lg">
              Go to My Files
            </Button>
          </Link>
        ) : (
          <Button variant="primary" size="lg" onClick={login}>
            Sign in with mirpass
          </Button>
        )}
      </div>
    </div>
  );
}
