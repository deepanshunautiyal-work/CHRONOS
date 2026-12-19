import { createFileRoute } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { useState } from "react";

import { RecordDialog } from "@/components/chronos/RecordDialog";
import { patchSearch, readSearch } from "@/components/chronos/search";
import { useChronos } from "@/components/chronos/store";
import {
  DuplicateBadge,
  LoadingState,
  NeedInvestigation,
  NeedRecords,
  PageHeader,
  StatusBadge,
} from "@/components/chronos/ui";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatUtc } from "@/lib/chronos/timestamp";

const KEYS = ["q", "status", "source", "record"] as const;

export const Route = createFileRoute("/evidence")({
  validateSearch: (search: Record<string, unknown>) => readSearch(search, KEYS),
  head: () => ({
    meta: [
      { title: "Evidence Records · CHRONOS" },
      {
        name: "description",
        content:
          "Searchable table of every imported record with its original and normalized timestamp, parsing status and raw data.",
      },
      { property: "og:title", content: "Evidence Records · CHRONOS" },
      {
        property: "og:description",
        content: "Open any record to see its untouched original data next to the normalized values.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Evidence,
});

function Evidence() {
  const { hydrated, active } = useChronos();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [query, setQuery] = useState(search.q ?? "");

  if (!hydrated) return <LoadingState />;
  const header = (
    <PageHeader
      title="Evidence Records"
      description="Every imported record, including flagged and duplicate ones. Select a record to see its original raw data."
    />
  );
  if (!active) return <>{header}<NeedInvestigation what="explore evidence records" /></>;
  if (active.records.length === 0) return <>{header}<NeedRecords what="explore evidence records" /></>;

  const set = (patch: Partial<Record<(typeof KEYS)[number], string>>, replace = true) =>
    void navigate({ to: ".", search: (prev) => patchSearch(prev, patch), replace });

  const needle = (search.q ?? "").trim().toLowerCase();
  const rows = active.records.filter((r) => {
    if (search.source && r.fileId !== search.source) return false;
    if (search.status === "duplicate" ? !r.duplicateOf : search.status && r.status !== search.status) {
      return false;
    }
    if (needle === "") return true;
    return [r.id, r.originalId, r.sourceFile, r.originalTimestamp ?? "", r.parsedUtc ?? "", r.description, r.eventType, r.rawText]
      .join(" ")
      .toLowerCase()
      .includes(needle);
  });
  const files = active.files.filter((f) => f.status === "imported");

  return (
    <>
      {header}

      <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_14rem]">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            aria-label="Search records"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              set({ q: event.target.value });
            }}
            placeholder="Search IDs, timestamps, descriptions, raw data…"
            className="h-10 pl-9"
          />
        </div>
        <Select value={search.status ?? "all"} onValueChange={(v) => set({ status: v === "all" ? "" : v })}>
          <SelectTrigger aria-label="Parsing status" className="h-10">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="normalized">Normalized</SelectItem>
            <SelectItem value="uncertain">Uncertain</SelectItem>
            <SelectItem value="invalid">Invalid</SelectItem>
            <SelectItem value="missing">Missing</SelectItem>
            <SelectItem value="duplicate">Duplicate</SelectItem>
          </SelectContent>
        </Select>
        <Select value={search.source ?? "all"} onValueChange={(v) => set({ source: v === "all" ? "" : v })}>
          <SelectTrigger aria-label="Source file" className="h-10">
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

      <p className="mb-2 text-sm text-muted-foreground" data-testid="evidence-count">
        <span className="font-mono text-foreground">{rows.length}</span> of{" "}
        <span className="font-mono text-foreground">{active.records.length}</span> records
      </p>

      {rows.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
          No records match this search.
        </p>
      ) : (
        <>
          <ul className="grid gap-2 md:hidden">
            {rows.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => set({ record: r.id }, false)}
                  className="w-full cursor-pointer rounded-lg border border-border bg-card p-3 text-left transition-colors hover:border-primary/50"
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-primary">{r.id}</span>
                    <StatusBadge record={r} />
                    {r.duplicateOf ? <DuplicateBadge /> : null}
                  </span>
                  <span className="mt-1.5 block text-sm break-words">{r.description || r.eventType}</span>
                  <span className="mt-2 grid gap-0.5 font-mono text-[11px] text-muted-foreground">
                    <span className="truncate">Source: {r.sourceFile} · {r.originalId}</span>
                    <span className="break-all">Original: {r.originalTimestamp || "none"}</span>
                    <span>Normalized: {r.parsedUtc ? formatUtc(r.parsedUtc) : "not normalized"}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>

          <div className="hidden overflow-x-auto rounded-lg border border-border bg-card md:block">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="border-b border-border bg-elevated/60 text-[11px] tracking-wide text-muted-foreground uppercase">
                <tr>
                  {["Record ID", "Source file", "Original timestamp", "Normalized (UTC)", "Event description", "Parsing status"].map((h) => (
                    <th key={h} className="px-3 py-2.5 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr
                    key={r.id}
                    tabIndex={0}
                    onClick={() => set({ record: r.id }, false)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") set({ record: r.id }, false);
                    }}
                    className="cursor-pointer border-b border-border align-top transition-colors last:border-b-0 hover:bg-elevated/50 focus-visible:bg-elevated/50 focus-visible:outline-hidden"
                  >
                    <td className="px-3 py-2.5 font-mono text-xs whitespace-nowrap">
                      <span className="font-semibold text-primary">{r.id}</span>
                      <span className="block text-muted-foreground">{r.originalId}</span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs">{r.sourceFile}</td>
                    <td className="px-3 py-2.5 font-mono text-xs">{r.originalTimestamp || "—"}</td>
                    <td className="px-3 py-2.5 font-mono text-xs whitespace-nowrap">
                      {r.parsedUtc ? formatUtc(r.parsedUtc) : "—"}
                    </td>
                    <td className="max-w-xs px-3 py-2.5">
                      <span className="block font-mono text-xs text-muted-foreground">{r.eventType}</span>
                      {r.description}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="flex flex-wrap gap-1">
                        <StatusBadge record={r} />
                        {r.duplicateOf ? <DuplicateBadge /> : null}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <RecordDialog recordId={search.record ?? null} onClose={() => set({ record: "" })} />
    </>
  );
}
