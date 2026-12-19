import { Link, createFileRoute } from "@tanstack/react-router";
import {
  AlertTriangle,
  Clock,
  Database,
  FileStack,
  FolderOpen,
  Link2,
  Upload,
} from "lucide-react";

import { BarList, Donut, Histogram } from "@/components/chronos/charts";
import { useChronos } from "@/components/chronos/store";
import {
  DemoButton,
  LoadingState,
  NewInvestigationButton,
  PageHeader,
  Panel,
  StatCard,
} from "@/components/chronos/ui";
import { Button } from "@/components/ui/button";
import { compareByTime } from "@/lib/chronos/engine";
import { formatUtc } from "@/lib/chronos/timestamp";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Overview · CHRONOS" },
      {
        name: "description",
        content:
          "CHRONOS overview: imported files, events, normalized timestamps and correlation groups for the active investigation.",
      },
      { property: "og:title", content: "Overview · CHRONOS" },
      {
        property: "og:description",
        content: "Every event has a time. Every timeline has a story.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Overview,
});

function Overview() {
  const { hydrated, investigations, active, metrics, correlation, setActive } = useChronos();
  if (!hydrated) return <LoadingState />;

  const records = active?.records ?? [];
  const timed = records.filter((r) => r.parsedUtc && !r.duplicateOf).sort(compareByTime);
  const bySource = (active?.files ?? [])
    .filter((f) => f.status === "imported")
    .map((f) => ({ label: f.name, value: records.filter((r) => r.fileId === f.id).length }));
  const severity = (level: "critical" | "warning" | "info") =>
    records.filter((r) => r.severity === level).length;

  const first = timed[0]?.parsedUtc ?? null;
  const last = timed[timed.length - 1]?.parsedUtc ?? null;
  const buckets = new Array<number>(24).fill(0);
  if (first && last) {
    const start = Date.parse(first);
    const span = Math.max(1, Date.parse(last) - start);
    for (const record of timed) {
      const index = Math.min(
        23,
        Math.floor(((Date.parse(record.parsedUtc ?? first) - start) / span) * 24),
      );
      buckets[index] = (buckets[index] ?? 0) + 1;
    }
  }

  return (
    <>
      <PageHeader
        title="Overview"
        description="Every event has a time. Every timeline has a story."
        actions={
          <>
            <NewInvestigationButton />
            <DemoButton />
          </>
        }
      />

      {!active ? (
        <Panel className="mb-5 border-primary/30">
          <h2 className="text-lg font-semibold">Start a timeline reconstruction</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Create an investigation, import CSV or JSON activity logs, and CHRONOS normalizes every
            timestamp to UTC, finds records that share identifiers and builds one chronological
            timeline with each event traceable to its original record. Everything runs in this
            browser.
          </p>
        </Panel>
      ) : (
        <p className="mb-3 text-sm text-muted-foreground">
          Figures below are calculated from{" "}
          <span className="font-medium text-foreground">{active.title}</span>
          {active.isDemo ? " (fictional demo data)" : ""}.
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard label="Total imported files" value={metrics.importedFiles} icon={FileStack}
          {...(metrics.rejectedFiles ? { hint: `${metrics.rejectedFiles} rejected` } : {})} />
        <StatCard label="Total events" value={metrics.totalEvents} icon={Database}
          {...(metrics.duplicates ? { hint: `${metrics.duplicates} flagged duplicate` } : {})} />
        <StatCard label="Unique timestamps" value={metrics.uniqueTimestamps} icon={Clock} tone="text-info" />
        <StatCard label="Correlated event groups" value={correlation.groups.length} icon={Link2} tone="text-success"
          {...(active ? { hint: `Window ${active.settings.windowSeconds} s` } : {})} />
        <StatCard label="Unresolved timestamp records" value={metrics.unresolved} icon={AlertTriangle} tone="text-warning"
          {...(metrics.unresolved ? { hint: `${metrics.counts.uncertain} uncertain · ${metrics.counts.invalid} invalid · ${metrics.counts.missing} missing` } : {})} />
        <StatCard label="Active investigations" value={investigations.length} icon={FolderOpen} />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Panel
          title="Activity timeline preview"
          description="Events with a resolved timestamp, in 24 equal intervals"
          action={
            <Button asChild size="sm" variant="outline">
              <Link to="/timeline">Open timeline</Link>
            </Button>
          }
        >
          {first && last ? (
            <>
              <Histogram buckets={buckets} />
              <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-[11px] text-muted-foreground">
                <span>{formatUtc(first)}</span>
                <span className="text-right">{formatUtc(last)}</span>
              </div>
            </>
          ) : (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No events with a resolved timestamp yet.
            </p>
          )}
        </Panel>

        <Panel title="Event severity distribution" description="From the source severity column or event-type keywords">
          {records.length ? (
            <Donut
              centerLabel="Severity distribution"
              segments={[
                { label: "Critical", value: severity("critical"), stroke: "stroke-critical", dot: "bg-critical" },
                { label: "Warning", value: severity("warning"), stroke: "stroke-warning", dot: "bg-warning" },
                { label: "Informational", value: severity("info"), stroke: "stroke-info", dot: "bg-info" },
              ]}
            />
          ) : (
            <p className="py-8 text-center text-sm text-muted-foreground">No events imported yet.</p>
          )}
        </Panel>

        <Panel title="Event distribution by source" description="Records per imported file">
          {bySource.length ? (
            <BarList items={bySource} />
          ) : (
            <div className="py-6 text-center">
              <p className="text-sm text-muted-foreground">No files imported yet.</p>
              {active ? (
                <Button asChild size="sm" className="mt-3">
                  <Link to="/import">
                    <Upload aria-hidden />
                    Import logs
                  </Link>
                </Button>
              ) : null}
            </div>
          )}
        </Panel>

        <Panel
          title="Recent investigations"
          action={
            <Button asChild size="sm" variant="outline">
              <Link to="/investigations">Manage</Link>
            </Button>
          }
        >
          {investigations.length ? (
            <ul className="grid gap-2">
              {investigations.slice(0, 5).map((investigation) => (
                <li key={investigation.id}>
                  <button
                    type="button"
                    onClick={() => setActive(investigation.id)}
                    className="grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md border border-border bg-background/40 px-3 py-2.5 text-left transition-colors hover:border-primary/50"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{investigation.title}</span>
                      <span className="block truncate font-mono text-[11px] text-muted-foreground">
                        {investigation.referenceId || "No reference"} · {investigation.records.length} events
                      </span>
                    </span>
                    <span className={investigation.id === active?.id ? "text-xs font-medium text-primary" : "text-xs text-muted-foreground"}>
                      {investigation.id === active?.id ? "Active" : "Switch"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No investigations yet. Create one or load the demo above.
            </p>
          )}
        </Panel>
      </div>
    </>
  );
}
