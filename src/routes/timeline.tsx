import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowDownUp, ChevronDown, ExternalLink, Search, X } from "lucide-react";
import { useMemo, useState } from "react";

import { patchSearch, readSearch } from "@/components/chronos/search";
import { useChronos } from "@/components/chronos/store";
import {
  CATEGORY_META,
  CategoryMarker,
  Field,
  LoadingState,
  NeedInvestigation,
  NeedRecords,
  PageHeader,
  Panel,
  SeverityBadge,
  StatusBadge,
} from "@/components/chronos/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { groupsByEvent } from "@/lib/chronos/correlate";
import { compareByTime } from "@/lib/chronos/engine";
import { formatLocal, formatUtc, localZoneName } from "@/lib/chronos/timestamp";
import type { Category, EvidenceRecord } from "@/lib/chronos/types";
import { cn } from "@/lib/utils";

const KEYS = ["q", "source", "type", "from", "to", "order"] as const;

export const Route = createFileRoute("/timeline")({
  validateSearch: (search: Record<string, unknown>) => readSearch(search, KEYS),
  head: () => ({
    meta: [
      { title: "Timeline · CHRONOS" },
      {
        name: "description",
        content:
          "Interactive chronological timeline of normalized events, with filters, search and links to original records.",
      },
      { property: "og:title", content: "Timeline · CHRONOS" },
      {
        property: "og:description",
        content: "Reconstructed UTC timeline with every event traceable to its source record.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Timeline,
});

function EventRow({ record, groups }: { record: EvidenceRecord; groups: string[] }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="relative pl-12" data-testid="timeline-event">
      <CategoryMarker category={record.category} className="absolute top-2 left-0 bg-card" />
      <div className="rounded-lg border border-border bg-card">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-start gap-2 p-3 text-left"
        >
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-mono text-sm font-semibold text-primary" data-testid="event-utc">
                {formatUtc(record.parsedUtc).slice(11)}
              </span>
              <span className="font-mono text-xs text-foreground">{record.eventType}</span>
              <SeverityBadge severity={record.severity} />
              {record.resolvedBy === "reviewer" ? <StatusBadge record={record} /> : null}
            </span>
            <span className="mt-1 block text-sm break-words">
              {record.description || "No description in source"}
            </span>
            <span className="mt-1 block truncate font-mono text-[11px] text-muted-foreground">
              {record.originalId} · {record.sourceFile}
            </span>
          </span>
          <ChevronDown
            className={cn("mt-1 size-4 text-muted-foreground transition-transform", open && "rotate-180")}
            aria-hidden
          />
        </button>
        {open ? (
          <div className="border-t border-border p-3">
            <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Original timestamp" mono>
                {record.originalTimestamp}
              </Field>
              <Field label="Normalized (UTC)" mono>
                {formatUtc(record.parsedUtc)}
              </Field>
              <Field label={`Local (${localZoneName()})`} mono>
                {formatLocal(record.parsedUtc)}
              </Field>
              <Field label="Source record ID" mono>
                {record.originalId}
                {record.originalIdGenerated ? " (none in source)" : ""}
              </Field>
              <Field label="CHRONOS record ID" mono>
                {record.id}
              </Field>
              <Field label="Source file" mono>
                {record.sourceFile} · row {record.rowNumber}
              </Field>
              <Field label="Device" mono>
                {record.deviceId ?? "—"}
              </Field>
              <Field label="Account" mono>
                {record.accountId ?? "—"}
              </Field>
              <Field label="IP addresses" mono>
                {record.ipAddresses.join(", ") || "—"}
              </Field>
              <Field label="Timestamp format">{record.timestampFormat}</Field>
              <Field label="Normalization note">{record.timestampNote}</Field>
              <Field label="Correlation groups" mono>
                {groups.join(", ") || "None"}
              </Field>
            </dl>
            <Button asChild size="sm" variant="outline" className="mt-3">
              <Link to="/evidence" search={{ record: record.id }}>
                <ExternalLink aria-hidden />
                Open original record
              </Link>
            </Button>
          </div>
        ) : null}
      </div>
    </li>
  );
}

function Timeline() {
  const { hydrated, active, correlation } = useChronos();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [query, setQuery] = useState(search.q ?? "");
  const byEvent = useMemo(() => groupsByEvent(correlation), [correlation]);

  if (!hydrated) return <LoadingState />;
  const header = (
    <PageHeader
      title="Timeline"
      description="Events in chronological order by normalized UTC time. Records without a resolved timestamp are listed separately."
    />
  );
  if (!active) return <>{header}<NeedInvestigation what="reconstruct a timeline" /></>;
  if (active.records.length === 0) return <>{header}<NeedRecords what="reconstruct a timeline" /></>;

  const set = (patch: Partial<Record<(typeof KEYS)[number], string>>) =>
    void navigate({ to: ".", search: (prev) => patchSearch(prev, patch), replace: true });

  const files = active.files.filter((f) => f.status === "imported");
  const records = active.records.filter((r) => !r.duplicateOf);
  const types = [...new Set(records.map((r) => r.eventType))].sort();
  const needle = (search.q ?? "").trim().toLowerCase();
  const matches = (r: EvidenceRecord) =>
    (!search.source || r.fileId === search.source) &&
    (!search.type || r.eventType === search.type) &&
    (needle === "" ||
      [r.description, r.eventType, r.originalId, r.id, r.deviceId ?? "", r.accountId ?? "", r.ipAddresses.join(" ")]
        .join(" ")
        .toLowerCase()
        .includes(needle));

  const descending = search.order === "desc";
  const timed = records
    .filter((r) => r.parsedUtc !== null && matches(r))
    .filter((r) => {
      const day = (r.parsedUtc ?? "").slice(0, 10);
      return (!search.from || day >= search.from) && (!search.to || day <= search.to);
    })
    .sort(compareByTime);
  if (descending) timed.reverse();
  const unresolved = records.filter((r) => r.parsedUtc === null && matches(r));
  const totalTimed = records.filter((r) => r.parsedUtc !== null).length;
  const duplicates = active.records.length - records.length;
  const filtered = KEYS.some((k) => k !== "order" && search[k]);

  const days: { day: string; items: EvidenceRecord[] }[] = [];
  for (const record of timed) {
    const day = (record.parsedUtc ?? "").slice(0, 10);
    const last = days[days.length - 1];
    if (last && last.day === day) last.items.push(record);
    else days.push({ day, items: [record] });
  }
  const categories = [...new Set(records.map((r) => r.category))] as Category[];

  return (
    <>
      {header}

      <Panel className="mb-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="grid gap-1.5 sm:col-span-2 lg:col-span-1">
            <Label htmlFor="timeline-search">Search</Label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                id="timeline-search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  set({ q: event.target.value });
                }}
                placeholder="Description, ID, device…"
                className="h-10 pl-9"
              />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="timeline-source">Source file</Label>
            <Select value={search.source ?? "all"} onValueChange={(v) => set({ source: v === "all" ? "" : v })}>
              <SelectTrigger id="timeline-source" className="h-10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All source files</SelectItem>
                {files.map((file) => (
                  <SelectItem key={file.id} value={file.id}>
                    {file.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="timeline-type">Event type</Label>
            <Select value={search.type ?? "all"} onValueChange={(v) => set({ type: v === "all" ? "" : v })}>
              <SelectTrigger id="timeline-type" className="h-10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All event types</SelectItem>
                {types.map((type) => (
                  <SelectItem key={type} value={type}>
                    {type}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="timeline-from">From date (UTC)</Label>
            <Input id="timeline-from" type="date" className="h-10" value={search.from ?? ""} onChange={(e) => set({ from: e.target.value })} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="timeline-to">To date (UTC)</Label>
            <Input id="timeline-to" type="date" className="h-10" value={search.to ?? ""} onChange={(e) => set({ to: e.target.value })} />
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <p className="mr-auto text-sm text-muted-foreground" data-testid="timeline-count">
            Showing <span className="font-mono text-foreground">{timed.length}</span> of{" "}
            <span className="font-mono text-foreground">{totalTimed}</span> placed events
            {duplicates ? ` · ${duplicates} duplicate${duplicates === 1 ? "" : "s"} left out` : ""}
          </p>
          <Button size="sm" variant="outline" onClick={() => set({ order: descending ? "" : "desc" })}>
            <ArrowDownUp aria-hidden />
            {descending ? "Newest first" : "Oldest first"}
          </Button>
          {filtered ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setQuery("");
                set({ q: "", source: "", type: "", from: "", to: "" });
              }}
            >
              <X aria-hidden />
              Clear filters
            </Button>
          ) : null}
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2 border-t border-border pt-3" aria-label="Marker legend">
          {categories.map((category) => (
            <li key={category} className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <CategoryMarker category={category} className="size-6 [&_svg]:size-3" />
              {CATEGORY_META[category].label}
            </li>
          ))}
        </ul>
      </Panel>

      {timed.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
          {totalTimed === 0
            ? "No record in this investigation has a resolved timestamp yet."
            : "No placed events match these filters."}
        </p>
      ) : (
        <div className="grid gap-6">
          {days.map((group) => (
            <section key={group.day}>
              <h2 className="sticky top-14 z-10 -mx-1 mb-3 bg-background/95 px-1 py-1.5 font-mono text-xs font-medium tracking-wide text-muted-foreground lg:top-0">
                {group.day} UTC · {group.items.length} event{group.items.length === 1 ? "" : "s"}
              </h2>
              <ol className="relative grid gap-3 before:absolute before:top-2 before:bottom-2 before:left-4 before:w-px before:bg-border">
                {group.items.map((record) => (
                  <EventRow
                    key={record.id}
                    record={record}
                    groups={(byEvent.get(record.id) ?? []).map((g) => g.id)}
                  />
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}

      <Panel
        className="mt-8 border-warning/40"
        title={`Not placed on the timeline (${unresolved.length})`}
        description="These records have a missing, invalid or uncertain timestamp. Placing them would be misleading, so they are kept here until a reviewer resolves them."
      >
        {unresolved.length === 0 ? (
          <p className="py-3 text-center text-sm text-muted-foreground">
            {filtered ? "No unresolved records match these filters." : "Every record has a resolved timestamp."}
          </p>
        ) : (
          <ul className="grid gap-2" data-testid="unresolved-list">
            {unresolved.map((record) => (
              <li key={record.id} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 rounded-md border border-border bg-background/40 p-3">
                <CategoryMarker category={record.category} />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge record={record} />
                    <span className="font-mono text-xs">{record.eventType}</span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {record.originalId} · {record.sourceFile}
                    </span>
                  </div>
                  <p className="mt-1 text-sm break-words">{record.description || "No description in source"}</p>
                  <p className="mt-1 font-mono text-xs text-muted-foreground">
                    Original timestamp: {record.originalTimestamp ? `"${record.originalTimestamp}"` : "none"}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">{record.timestampNote}</p>
                  <Button asChild size="sm" variant="outline" className="mt-2">
                    <Link to="/evidence" search={{ record: record.id }}>
                      {record.needsTimezone || record.needsDayOrder ? "Review and resolve" : "Open original record"}
                    </Link>
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
