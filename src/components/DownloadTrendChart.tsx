import { useId } from "react";
import type { DailyDownloadPoint } from "../../shared/types";

const WIDTH = 300;
const HEIGHT = 64;
const PAD_R = 6;
const PAD_Y = 6;

export function DownloadTrendChart({
  data,
}: {
  data: DailyDownloadPoint[] | null;
}) {
  const gradientId = useId();

  if (data === null) {
    return <div className="mt-6 h-16 w-full animate-pulse rounded-xs bg-hover" />;
  }

  const total = data.reduce((sum, p) => sum + p.count, 0);

  const max = Math.max(...data.map((p) => p.count), 1);
  const stepX = data.length > 1 ? (WIDTH - PAD_R) / (data.length - 1) : 0;
  const xAt = (i: number) => stepX * i;
  const yAt = (v: number) =>
    PAD_Y + (HEIGHT - 2 * PAD_Y) * (1 - v / max);

  const linePath = data
    .map((p, i) => `${i === 0 ? "M" : "L"}${xAt(i)},${yAt(p.count)}`)
    .join(" ");
  const areaPath = `${linePath} L${xAt(data.length - 1)},${HEIGHT} L${xAt(0)},${HEIGHT} Z`;

  return (
    <div className="mt-6">
      <h2 className="text-xs tracking-wide text-muted uppercase">
        Trend
      </h2>
      {total > 0 ? (
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="mt-2 w-full"
        style={{ aspectRatio: `${WIDTH} / ${HEIGHT}` }}
        role="img"
        aria-label={`Downloads over the last 7 days, totaling ${total}`}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.12" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill={`url(#${gradientId})`} stroke="none" />
        <path
          d={linePath}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <circle
          cx={xAt(data.length - 1)}
          cy={yAt(data[data.length - 1].count)}
          r={5}
          fill="var(--accent)"
          stroke="var(--surface-card)"
          strokeWidth={2}
        />
      </svg>
      ) : (
        <div className="mt-2 text-xs text-muted">No downloads in the last 7 days</div>
      )
      }
    </div>
  );
}
