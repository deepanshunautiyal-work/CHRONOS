import { cn } from "@/lib/utils";

export function BarList({ items }: { items: { label: string; value: number; tone?: string }[] }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="grid gap-3">
      {items.map((item) => (
        <li key={item.label}>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-xs">
            <span className="truncate font-mono text-muted-foreground">{item.label}</span>
            <span className="font-mono font-medium tabular-nums">{item.value}</span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-elevated">
            <div
              className={cn("h-full rounded-full", item.tone ?? "bg-primary")}
              style={{ width: `${(item.value / max) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Donut({
  segments,
  centerLabel,
}: {
  segments: { label: string; value: number; stroke: string; dot: string }[];
  centerLabel: string;
}) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  return (
    <div className="flex flex-wrap items-center gap-5">
      <svg viewBox="0 0 120 120" className="size-32 shrink-0" role="img" aria-label={centerLabel}>
        <circle cx="60" cy="60" r={radius} fill="none" strokeWidth="14" className="stroke-elevated" />
        {total > 0
          ? segments.map((segment) => {
              const length = (segment.value / total) * circumference;
              const node = (
                <circle
                  key={segment.label}
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="none"
                  strokeWidth="14"
                  strokeDasharray={`${length} ${circumference - length}`}
                  strokeDashoffset={-offset}
                  transform="rotate(-90 60 60)"
                  className={segment.stroke}
                />
              );
              offset += length;
              return node;
            })
          : null}
        <text x="60" y="58" textAnchor="middle" className="fill-foreground font-mono text-[20px] font-semibold">
          {total}
        </text>
        <text x="60" y="74" textAnchor="middle" className="fill-muted-foreground text-[9px]">
          events
        </text>
      </svg>
      <ul className="grid min-w-0 flex-1 gap-2 text-sm">
        {segments.map((segment) => (
          <li key={segment.label} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
            <span className={cn("size-2.5 rounded-sm", segment.dot)} />
            <span className="truncate text-muted-foreground">{segment.label}</span>
            <span className="font-mono tabular-nums">
              {segment.value}
              <span className="ml-1.5 text-xs text-muted-foreground">
                {total ? Math.round((segment.value / total) * 100) : 0}%
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Histogram({ buckets }: { buckets: number[] }) {
  const max = Math.max(1, ...buckets);
  const width = 100 / buckets.length;
  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="h-28 w-full" role="img" aria-label="Events over time">
      <line x1="0" y1="39.5" x2="100" y2="39.5" className="stroke-border" strokeWidth="0.5" />
      {buckets.map((count, index) => {
        const height = count === 0 ? 0 : Math.max(2, (count / max) * 36);
        return (
          <rect
            key={index}
            x={index * width + width * 0.15}
            y={39 - height}
            width={width * 0.7}
            height={height}
            rx="0.6"
            className="fill-primary"
          >
            <title>{`${count} event${count === 1 ? "" : "s"}`}</title>
          </rect>
        );
      })}
    </svg>
  );
}
