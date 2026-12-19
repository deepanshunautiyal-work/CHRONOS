import { Link, createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, FileWarning, Upload, XCircle } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { useChronos } from "@/components/chronos/store";
import { LoadingState, NeedInvestigation, PageHeader, Panel } from "@/components/chronos/ui";
import { Button } from "@/components/ui/button";
import { formatLocal } from "@/lib/chronos/timestamp";
import type { ImportedFile } from "@/lib/chronos/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/import")({
  head: () => ({
    meta: [
      { title: "Import Logs · CHRONOS" },
      {
        name: "description",
        content:
          "Import CSV and JSON activity logs into CHRONOS. Files are parsed in your browser and never uploaded.",
      },
      { property: "og:title", content: "Import Logs · CHRONOS" },
      {
        property: "og:description",
        content: "Client-side CSV and JSON log import with a full success and error summary.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ImportLogs,
});

function FileSummary({ file }: { file: ImportedFile }) {
  const ok = file.status === "imported";
  const problems = file.issues.filter((i) => i.level !== "info");
  return (
    <li className="rounded-md border border-border bg-background/40 p-3" data-testid="file-summary">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
        {ok ? (
          <CheckCircle2 className="mt-0.5 size-5 text-success" aria-hidden />
        ) : (
          <XCircle className="mt-0.5 size-5 text-critical" aria-hidden />
        )}
        <div className="min-w-0">
          <p className="font-mono text-sm font-medium break-all">{file.name}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {ok ? "Imported" : "Rejected"} · {file.format === "unsupported" ? "unknown format" : file.format.toUpperCase()} ·{" "}
            {file.size.toLocaleString()} bytes · {formatLocal(file.importedAt)}
            {file.isDemo ? " · fictional demo data" : ""}
          </p>
          {ok ? (
            <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
              <span>{file.recordCount} records kept</span>
              <span className="text-success">{file.counts.normalized} normalized</span>
              <span className="text-warning">{file.counts.uncertain} uncertain</span>
              <span className="text-critical">{file.counts.invalid} invalid</span>
              <span className="text-critical">{file.counts.missing} missing</span>
              <span className="text-muted-foreground">{file.counts.duplicates} duplicate</span>
            </p>
          ) : (
            <p className="mt-2 text-sm text-critical">{file.rejectionReason}</p>
          )}
          {file.issues.length > 0 && (ok || file.issues.length > 1) ? (
            <details className="mt-2">
              <summary className="cursor-pointer text-xs font-medium text-primary">
                {problems.length} flagged item{problems.length === 1 ? "" : "s"}
                {file.issues.length - problems.length > 0
                  ? ` · ${file.issues.length - problems.length} note${file.issues.length - problems.length === 1 ? "" : "s"}`
                  : ""}
              </summary>
              <ul className="mt-2 grid gap-1.5">
                {file.issues.map((issue, index) => (
                  <li
                    key={index}
                    className={cn(
                      "rounded border-l-2 bg-elevated/40 px-2 py-1.5 text-xs",
                      issue.level === "error"
                        ? "border-critical"
                        : issue.level === "warning"
                          ? "border-warning"
                          : "border-info",
                    )}
                  >
                    <span className="break-words">{issue.message}</span>
                    {issue.raw ? (
                      <code className="mt-1 block font-mono text-[11px] break-all text-muted-foreground">
                        {issue.raw}
                      </code>
                    ) : null}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </div>
      </div>
    </li>
  );
}

function ImportLogs() {
  const { hydrated, active, importInputs, lastImport } = useChronos();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!hydrated) return <LoadingState />;
  if (!active) {
    return (
      <>
        <PageHeader title="Import Logs" description="Add CSV and JSON activity logs to an investigation." />
        <NeedInvestigation what="import logs" />
      </>
    );
  }

  const handle = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    setBusy(true);
    try {
      const inputs = await Promise.all(
        Array.from(list).map(async (file) => {
          const supported = /\.(csv|json|ndjson|jsonl)$/i.test(file.name);
          return { name: file.name, size: file.size, text: supported ? await file.text() : "" };
        }),
      );
      const summaries = importInputs(inputs);
      const imported = summaries.filter((s) => s.status === "imported");
      const rejected = summaries.length - imported.length;
      const records = imported.reduce((sum, s) => sum + s.recordCount, 0);
      if (imported.length > 0) {
        toast.success(
          `${imported.length} file${imported.length === 1 ? "" : "s"} imported, ${records} records kept${rejected ? `, ${rejected} file${rejected === 1 ? "" : "s"} rejected` : ""}.`,
        );
      } else {
        toast.error(`No file could be imported. ${rejected} rejected. See the summary below.`);
      }
    } catch {
      toast.error("A file could not be read by the browser.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  const earlier = active.files.filter((f) => !lastImport?.some((l) => l.id === f.id));

  return (
    <>
      <PageHeader
        title="Import Logs"
        description={`Files are read and parsed in this browser and added to "${active.title}". Nothing is uploaded.`}
      />

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          void handle(event.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center rounded-lg border-2 border-dashed px-4 py-9 text-center transition-colors",
          dragging ? "border-primary bg-primary/5" : "border-border bg-card",
        )}
      >
        <span className="flex size-12 items-center justify-center rounded-full bg-elevated text-primary">
          <Upload className="size-5" aria-hidden />
        </span>
        <p className="mt-3 text-base font-medium">Choose or drop log files</p>
        <p className="mt-1 text-sm text-muted-foreground">CSV and JSON · several files at once</p>
        <input
          ref={input}
          id="log-files"
          data-testid="file-input"
          type="file"
          multiple
          accept=".csv,.json,.ndjson,.jsonl,text/csv,application/json"
          className="sr-only"
          onChange={(event) => void handle(event.target.files)}
        />
        <Button className="mt-4" size="lg" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? "Reading files…" : "Choose files"}
        </Button>
      </div>

      {lastImport ? (
        <Panel
          className="mt-5"
          title="Import summary"
          description="Result of the most recent import. Every record that was read is kept, including flagged ones."
          action={
            <Button asChild size="sm" variant="outline">
              <Link to="/timeline">View timeline</Link>
            </Button>
          }
        >
          <div className="mb-3 grid grid-cols-3 gap-2 text-center">
            {[
              ["Files imported", lastImport.filter((f) => f.status === "imported").length, "text-success"],
              ["Files rejected", lastImport.filter((f) => f.status === "rejected").length, "text-critical"],
              ["Records kept", lastImport.reduce((sum, f) => sum + f.recordCount, 0), "text-primary"],
            ].map(([label, value, tone]) => (
              <div key={label} className="rounded-md border border-border bg-background/40 p-2">
                <p className={cn("font-mono text-xl font-semibold", tone)}>{value}</p>
                <p className="text-[11px] text-muted-foreground">{label}</p>
              </div>
            ))}
          </div>
          <ul className="grid gap-2">
            {lastImport.map((file) => (
              <FileSummary key={file.id} file={file} />
            ))}
          </ul>
        </Panel>
      ) : null}

      <Panel
        className="mt-5"
        title={lastImport ? "Earlier imports in this investigation" : "Files in this investigation"}
      >
        {earlier.length ? (
          <ul className="grid gap-2">
            {earlier.map((file) => (
              <FileSummary key={file.id} file={file} />
            ))}
          </ul>
        ) : (
          <p className="py-4 text-center text-sm text-muted-foreground">
            {lastImport ? "No earlier imports." : "No files imported yet."}
          </p>
        )}
      </Panel>

      <Panel className="mt-5" title="How files are read">
        <div className="grid gap-4 text-sm text-muted-foreground md:grid-cols-2">
          <div>
            <p className="mb-1 flex items-center gap-2 font-medium text-foreground">
              <FileWarning className="size-4 text-primary" aria-hidden />
              Recognized columns and keys
            </p>
            <ul className="grid gap-1 text-xs">
              <li><span className="text-foreground">Record ID:</span> id, record_id, event_id, log_id</li>
              <li><span className="text-foreground">Timestamp:</span> timestamp, time, datetime, date, event_time, ts</li>
              <li><span className="text-foreground">Event type:</span> event_type, type, event, action</li>
              <li><span className="text-foreground">Device:</span> device_id, device, hostname, host</li>
              <li><span className="text-foreground">Account:</span> account, user, username, email</li>
              <li><span className="text-foreground">IP address:</span> any column with "ip" in its name, src, dst</li>
              <li><span className="text-foreground">Reference:</span> session, session_ref, reference, correlation_id</li>
              <li><span className="text-foreground">Description:</span> description, message, details</li>
            </ul>
          </div>
          <div className="text-xs">
            <p className="mb-1 text-sm font-medium text-foreground">What happens to problem data</p>
            <ul className="grid list-disc gap-1 pl-4">
              <li>Unsupported, empty, invalid CSV and malformed JSON files are rejected with the reason shown.</li>
              <li>Records with a missing, invalid or uncertain timestamp are kept and flagged, never dropped.</li>
              <li>Exact duplicate records are kept, flagged and left out of the timeline and correlation.</li>
              <li>CSV rows with too few or too many fields are kept and flagged.</li>
              <li>JSON may be an array of objects, an object holding one array, or one object per line.</li>
            </ul>
          </div>
        </div>
      </Panel>
    </>
  );
}
