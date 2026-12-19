import { Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { groupsByEvent } from "@/lib/chronos/correlate";
import {
  OFFSET_OPTIONS,
  formatLocal,
  formatOffset,
  formatUtc,
  localZoneName,
} from "@/lib/chronos/timestamp";
import type { DayOrder, EvidenceRecord } from "@/lib/chronos/types";

import { useChronos } from "./store";
import {
  CATEGORY_META,
  ClassificationBadge,
  DuplicateBadge,
  Field,
  SeverityBadge,
  StatusBadge,
} from "./ui";

function ReviewerControls({ record }: { record: EvidenceRecord }) {
  const { active, resolve } = useChronos();
  const [offset, setOffset] = useState<string>(
    record.manual?.offsetMinutes != null ? String(record.manual.offsetMinutes) : "",
  );
  const [order, setOrder] = useState<string>(record.manual?.dayOrder ?? "");

  useEffect(() => {
    setOffset(record.manual?.offsetMinutes != null ? String(record.manual.offsetMinutes) : "");
    setOrder(record.manual?.dayOrder ?? "");
  }, [record.id, record.manual]);

  const ready = (!record.needsTimezone || offset !== "") && (!record.needsDayOrder || order !== "");
  const manual = {
    offsetMinutes: record.needsTimezone && offset !== "" ? Number(offset) : null,
    dayOrder: record.needsDayOrder && order !== "" ? (order as DayOrder) : null,
  };
  const siblings = (active?.records ?? []).filter(
    (r) =>
      r.fileId === record.fileId &&
      r.id !== record.id &&
      r.status === "uncertain" &&
      r.needsTimezone === record.needsTimezone &&
      r.needsDayOrder === record.needsDayOrder,
  );

  return (
    <div className="rounded-md border border-warning/40 bg-warning/5 p-3">
      <p className="text-sm font-medium text-warning">Reviewer decision</p>
      <p className="mt-1 text-xs text-muted-foreground">
        The source does not say{" "}
        {record.needsTimezone && record.needsDayOrder
          ? "which timezone this is or which number is the day"
          : record.needsTimezone
            ? "which timezone this time is in"
            : "which number is the day and which is the month"}
        . CHRONOS does not guess. If you know it from another source, assign it here. The original
        value stays unchanged and the record is marked as reviewer-assigned.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {record.needsTimezone ? (
          <div className="grid gap-1.5">
            <Label htmlFor="tz-offset">Timezone of the original value</Label>
            <Select value={offset} onValueChange={setOffset}>
              <SelectTrigger id="tz-offset" className="h-10">
                <SelectValue placeholder="Choose UTC offset" />
              </SelectTrigger>
              <SelectContent>
                {OFFSET_OPTIONS.map((minutes) => (
                  <SelectItem key={minutes} value={String(minutes)}>
                    {formatOffset(minutes)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}
        {record.needsDayOrder ? (
          <div className="grid gap-1.5">
            <Label htmlFor="day-order">Date order of the original value</Label>
            <Select value={order} onValueChange={setOrder}>
              <SelectTrigger id="day-order" className="h-10">
                <SelectValue placeholder="Choose date order" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="DMY">Day / Month / Year</SelectItem>
                <SelectItem value="MDY">Month / Day / Year</SelectItem>
              </SelectContent>
            </Select>
          </div>
        ) : null}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          size="sm"
          disabled={!ready}
          onClick={() => {
            resolve([record.id], manual);
            toast.success(`${record.id} re-normalized with the reviewer's decision.`);
          }}
        >
          Apply to this record
        </Button>
        {siblings.length > 0 ? (
          <Button
            size="sm"
            variant="outline"
            disabled={!ready}
            onClick={() => {
              resolve([record.id, ...siblings.map((s) => s.id)], manual);
              toast.success(`Applied to ${siblings.length + 1} records from ${record.sourceFile}.`);
            }}
          >
            Apply to {siblings.length + 1} similar records in this file
          </Button>
        ) : null}
        {record.manual ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              resolve([record.id], null);
              toast.success(`Reviewer decision removed from ${record.id}.`);
            }}
          >
            Remove reviewer decision
          </Button>
        ) : null}
      </div>
    </div>
  );
}

export function RecordDialog({ recordId, onClose }: { recordId: string | null; onClose: () => void }) {
  const { active, correlation } = useChronos();
  const record = active?.records.find((r) => r.id === recordId) ?? null;
  const groups = record ? (groupsByEvent(correlation).get(record.id) ?? []) : [];

  return (
    <Dialog open={recordId !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="max-h-[92dvh] w-[calc(100vw-1rem)] max-w-3xl gap-5 overflow-y-auto p-4 sm:p-6">
        {record ? (
          <>
            <DialogHeader className="text-left">
              <DialogTitle className="flex flex-wrap items-center gap-2 pr-8 font-mono text-base">
                {record.id}
                <StatusBadge record={record} />
                {record.duplicateOf ? <DuplicateBadge /> : null}
                <SeverityBadge severity={record.severity} />
              </DialogTitle>
              <DialogDescription>
                {record.sourceFile} · row {record.rowNumber}
                {active?.files.find((f) => f.id === record.fileId)?.isDemo
                  ? " · fictional demo data"
                  : ""}
              </DialogDescription>
            </DialogHeader>

            <section>
              <h3 className="mb-2 text-sm font-semibold">Timestamp</h3>
              <dl className="grid gap-3 rounded-md border border-border bg-background/40 p-3 sm:grid-cols-2">
                <Field label="Original timestamp (unchanged)" mono>
                  {record.originalTimestamp === null
                    ? "No timestamp field in the record"
                    : record.originalTimestamp === ""
                      ? "(empty)"
                      : record.originalTimestamp}
                </Field>
                <Field label="Normalized (UTC)" mono>
                  {record.parsedUtc ? formatUtc(record.parsedUtc) : "Not normalized"}
                </Field>
                <Field label={`Local browser time (${localZoneName()})`} mono>
                  {record.parsedUtc ? formatLocal(record.parsedUtc) : "—"}
                </Field>
                <Field label="Detected format">{record.timestampFormat}</Field>
                <div className="sm:col-span-2">
                  <Field label="Normalization note">{record.timestampNote}</Field>
                </div>
              </dl>
              {record.needsTimezone || record.needsDayOrder ? (
                <div className="mt-3">
                  <ReviewerControls record={record} />
                </div>
              ) : null}
            </section>

            <section>
              <h3 className="mb-2 text-sm font-semibold">Extracted fields</h3>
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Field label="Original record ID" mono>
                  {record.originalId}
                  {record.originalIdGenerated ? " (none in source)" : ""}
                </Field>
                <Field label="Event type" mono>
                  {record.eventType}
                </Field>
                <Field label="Category">{CATEGORY_META[record.category].label}</Field>
                <Field label="Device" mono>
                  {record.deviceId ?? "—"}
                </Field>
                <Field label="Account" mono>
                  {record.accountId ?? "—"}
                </Field>
                <Field label="IP addresses" mono>
                  {record.ipAddresses.length ? record.ipAddresses.join(", ") : "—"}
                </Field>
                <Field label="Reference" mono>
                  {record.reference ?? "—"}
                </Field>
                <Field label="Severity basis">
                  {record.severitySource === "field"
                    ? "Source severity column"
                    : "Event-type keyword rule"}
                </Field>
                <Field label="Correlation groups">
                  {groups.length ? (
                    <span className="flex flex-wrap gap-1">
                      {groups.map((g) => (
                        <span key={g.id} className="inline-flex items-center gap-1 font-mono text-xs">
                          {g.id}
                          <ClassificationBadge value={g.classification} />
                        </span>
                      ))}
                    </span>
                  ) : record.duplicateOf ? (
                    "Not evaluated (duplicate)"
                  ) : (
                    "No detected relationship"
                  )}
                </Field>
                <div className="col-span-2 sm:col-span-3">
                  <Field label="Description">{record.description || "—"}</Field>
                </div>
              </dl>
              {record.duplicateOf ? (
                <p className="mt-3 rounded-md border border-border bg-elevated/50 p-2 text-xs text-muted-foreground">
                  Exact duplicate of <span className="font-mono">{record.duplicateOf}</span>. Kept
                  as evidence, left out of the timeline and correlation.
                </p>
              ) : null}
            </section>

            <section>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">Original raw record</h3>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    navigator.clipboard
                      .writeText(record.rawText)
                      .then(() => toast.success("Raw record copied."))
                      .catch(() => toast.error("Copy is not available in this browser."));
                  }}
                >
                  <Copy aria-hidden />
                  Copy
                </Button>
              </div>
              <p className="mb-1.5 text-xs text-muted-foreground">
                {record.rawText.trimStart().startsWith("{")
                  ? "Source object as read from the JSON file."
                  : "Source row text exactly as it appears in the CSV file."}
              </p>
              <pre
                data-testid="raw-record"
                className="max-h-64 overflow-auto rounded-md border border-border bg-background p-3 font-mono text-xs leading-relaxed break-all whitespace-pre-wrap"
              >
                {record.rawText}
              </pre>
              <p className="mt-3 mb-1.5 text-xs text-muted-foreground">Parsed source fields</p>
              <div className="overflow-hidden rounded-md border border-border">
                {Object.entries(record.raw).map(([key, value]) => (
                  <div
                    key={key}
                    className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 border-b border-border px-3 py-1.5 font-mono text-xs last:border-b-0"
                  >
                    <span className="break-words text-muted-foreground">{key}</span>
                    <span className="break-words">
                      {typeof value === "string" ? value || "(empty)" : JSON.stringify(value)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </>
        ) : (
          <DialogHeader>
            <DialogTitle>Record not found</DialogTitle>
            <DialogDescription>
              This record is not in the active investigation.
            </DialogDescription>
          </DialogHeader>
        )}
      </DialogContent>
    </Dialog>
  );
}
