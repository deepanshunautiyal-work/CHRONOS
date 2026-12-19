import {
  FIELD_ALIASES,
  categorize,
  collectIps,
  deriveSeverity,
  hasField,
  isPlainObject,
  parseCsv,
  parseJson,
  pickField,
  stableStringify,
} from "./parse";
import { normalizeTimestamp } from "./timestamp";
import {
  DEFAULT_SETTINGS,
  type EvidenceRecord,
  type ImportIssue,
  type ImportedFile,
  type Investigation,
  type ManualResolution,
  type StatusCounts,
} from "./types";

export interface FileInput {
  name: string;
  text: string;
  size: number;
}

export interface ImportOptions {
  now: string;
  makeId: () => string;
  isDemo?: boolean;
}

export function createInvestigation(
  input: { title: string; description: string; referenceId: string; isDemo?: boolean },
  opts: { now: string; makeId: () => string },
): Investigation {
  return {
    id: opts.makeId(),
    title: input.title.trim(),
    description: input.description.trim(),
    referenceId: input.referenceId.trim(),
    createdAt: opts.now,
    updatedAt: opts.now,
    isDemo: input.isDemo ?? false,
    files: [],
    records: [],
    nextSeq: 1,
    settings: { ...DEFAULT_SETTINGS },
  };
}

const emptyCounts = (): StatusCounts => ({
  normalized: 0,
  uncertain: 0,
  invalid: 0,
  missing: 0,
  duplicates: 0,
});

function formatOf(name: string): "csv" | "json" | "unsupported" {
  const lower = name.toLowerCase();
  if (lower.endsWith(".csv")) return "csv";
  if (lower.endsWith(".json") || lower.endsWith(".ndjson") || lower.endsWith(".jsonl")) {
    return "json";
  }
  return "unsupported";
}

interface Draft {
  raw: Record<string, unknown>;
  rawText: string;
  row: number;
}

function buildRecord(
  draft: Draft,
  file: { id: string; name: string },
  seq: number,
): EvidenceRecord {
  const { raw } = draft;
  const originalId = pickField(raw, FIELD_ALIASES.id);
  const originalTimestamp = hasField(raw, FIELD_ALIASES.timestamp)
    ? (pickField(raw, FIELD_ALIASES.timestamp) ?? "")
    : null;
  const result = normalizeTimestamp(originalTimestamp);
  const eventType = pickField(raw, FIELD_ALIASES.eventType) ?? "unspecified";
  const severity = deriveSeverity(eventType, pickField(raw, FIELD_ALIASES.severity));
  return {
    id: `EV-${String(seq).padStart(4, "0")}`,
    fileId: file.id,
    sourceFile: file.name,
    rowNumber: draft.row,
    originalId: originalId ?? `row ${draft.row}`,
    originalIdGenerated: originalId === null,
    originalTimestamp,
    parsedUtc: result.utc,
    status: result.status,
    timestampFormat: result.format,
    timestampNote: result.note,
    needsTimezone: result.needsTimezone,
    needsDayOrder: result.needsDayOrder,
    resolvedBy: result.resolvedBy,
    manual: null,
    eventType,
    category: categorize(eventType),
    severity: severity.severity,
    severitySource: severity.source,
    deviceId: pickField(raw, FIELD_ALIASES.device),
    accountId: pickField(raw, FIELD_ALIASES.account),
    ipAddresses: collectIps(raw),
    reference: pickField(raw, FIELD_ALIASES.reference),
    description: pickField(raw, FIELD_ALIASES.description) ?? "",
    raw,
    rawText: draft.rawText,
    duplicateOf: null,
  };
}

function readDrafts(
  format: "csv" | "json",
  text: string,
): { ok: true; drafts: Draft[]; issues: ImportIssue[] } | { ok: false; error: string } {
  const issues: ImportIssue[] = [];
  const drafts: Draft[] = [];

  if (format === "csv") {
    const csv = parseCsv(text);
    if (!csv.ok) return csv;
    const { headers, rows } = csv;
    if (!FIELD_ALIASES.timestamp.some((a) => headers.some((h) => h.toLowerCase().replace(/[^a-z0-9]/g, "") === a))) {
      issues.push({
        level: "warning",
        message: `No timestamp column was recognized in the header (${headers.join(", ")}). Every record is flagged as missing a timestamp.`,
        row: null,
        raw: null,
      });
    }
    for (const row of rows) {
      const raw: Record<string, unknown> = {};
      headers.forEach((header, index) => {
        raw[header === "" ? `column_${index + 1}` : header] = row.cells[index] ?? "";
      });
      if (row.cells.length !== headers.length) {
        row.cells.slice(headers.length).forEach((extra, index) => {
          raw[`extra_column_${headers.length + index + 1}`] = extra;
        });
        issues.push({
          level: "warning",
          message: `Line ${row.line} has ${row.cells.length} fields but the header has ${headers.length}. The record was kept and flagged.`,
          row: row.line,
          raw: row.rawText,
        });
      }
      drafts.push({ raw, rawText: row.rawText, row: row.line });
    }
    return { ok: true, drafts, issues };
  }

  const json = parseJson(text);
  if (!json.ok) return json;
  issues.push(...json.issues);
  for (const item of json.items) {
    if (!isPlainObject(item.value)) {
      issues.push({
        level: "error",
        message: `Item ${item.row} is not an object and could not become a record.`,
        row: item.row,
        raw: JSON.stringify(item.value),
      });
      continue;
    }
    drafts.push({
      raw: item.value,
      rawText: JSON.stringify(item.value, null, 2),
      row: item.row,
    });
  }
  return { ok: true, drafts, issues };
}

/**
 * The single import path. Uploaded files and the demo datasets both go
 * through here, so they are parsed, normalized and de-duplicated identically.
 */
export function importFiles(
  investigation: Investigation,
  inputs: FileInput[],
  opts: ImportOptions,
): { investigation: Investigation; summaries: ImportedFile[] } {
  const records = [...investigation.records];
  const files = [...investigation.files];
  const summaries: ImportedFile[] = [];
  let seq = investigation.nextSeq;
  const seen = new Map<string, string>();
  for (const record of records) {
    const key = stableStringify(record.raw);
    if (!seen.has(key)) seen.set(key, record.id);
  }

  for (const input of inputs) {
    const format = formatOf(input.name);
    const file: ImportedFile = {
      id: opts.makeId(),
      name: input.name,
      size: input.size,
      format,
      importedAt: opts.now,
      status: "rejected",
      rejectionReason: null,
      recordCount: 0,
      counts: emptyCounts(),
      issues: [],
      isDemo: opts.isDemo ?? false,
    };

    const reject = (reason: string) => {
      file.rejectionReason = reason;
      file.issues.push({ level: "error", message: reason, row: null, raw: null });
      files.push(file);
      summaries.push(file);
    };

    if (format === "unsupported") {
      reject("Unsupported format. Only .csv and .json files can be imported.");
      continue;
    }
    if (input.text.trim() === "") {
      reject("File is empty.");
      continue;
    }
    const parsed = readDrafts(format, input.text);
    if (!parsed.ok) {
      reject(parsed.error);
      continue;
    }
    file.issues.push(...parsed.issues);
    if (parsed.drafts.length === 0) {
      reject(
        parsed.issues.some((i) => i.level === "error")
          ? "No usable records. See the listed items that could not be read."
          : "File has no data records.",
      );
      continue;
    }

    for (const draft of parsed.drafts) {
      const record = buildRecord(draft, file, seq++);
      const key = stableStringify(record.raw);
      const first = seen.get(key);
      if (first) {
        record.duplicateOf = first;
        file.counts.duplicates++;
        file.issues.push({
          level: "warning",
          message: `Record ${record.originalId} is an exact duplicate of ${first}. It was kept and flagged, and is left out of the timeline and correlation.`,
          row: draft.row,
          raw: null,
        });
      } else {
        seen.set(key, record.id);
      }
      file.counts[record.status]++;
      if (record.status !== "normalized") {
        file.issues.push({
          level: record.status === "uncertain" ? "warning" : "error",
          message: `Record ${record.originalId}: ${
            record.status === "missing"
              ? "missing timestamp"
              : record.status === "invalid"
                ? "invalid timestamp"
                : "uncertain timestamp"
          }${record.originalTimestamp ? ` "${record.originalTimestamp}"` : ""}. ${record.timestampNote}`,
          row: draft.row,
          raw: null,
        });
      }
      records.push(record);
    }
    file.status = "imported";
    file.recordCount = parsed.drafts.length;
    files.push(file);
    summaries.push(file);
  }

  return {
    investigation: { ...investigation, files, records, nextSeq: seq, updatedAt: opts.now },
    summaries,
  };
}

/** Re-runs normalization for one record with a reviewer decision. The original value is untouched. */
export function applyManualResolution(
  record: EvidenceRecord,
  manual: ManualResolution | null,
): EvidenceRecord {
  const result = normalizeTimestamp(record.originalTimestamp, manual);
  return {
    ...record,
    manual,
    parsedUtc: result.utc,
    status: result.status,
    timestampFormat: result.format,
    timestampNote: result.note,
    needsTimezone: result.needsTimezone,
    needsDayOrder: result.needsDayOrder,
    resolvedBy: result.resolvedBy,
  };
}

export function compareByTime(a: EvidenceRecord, b: EvidenceRecord): number {
  const at = a.parsedUtc ?? "";
  const bt = b.parsedUtc ?? "";
  if (at !== bt) return at < bt ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export interface Metrics {
  importedFiles: number;
  rejectedFiles: number;
  totalEvents: number;
  uniqueTimestamps: number;
  unresolved: number;
  duplicates: number;
  counts: StatusCounts;
}

export function computeMetrics(investigation: Investigation | null): Metrics {
  const counts = emptyCounts();
  const unique = new Set<string>();
  const records = investigation?.records ?? [];
  for (const record of records) {
    counts[record.status]++;
    if (record.duplicateOf) counts.duplicates++;
    if (record.parsedUtc) unique.add(record.parsedUtc);
  }
  const files = investigation?.files ?? [];
  return {
    importedFiles: files.filter((f) => f.status === "imported").length,
    rejectedFiles: files.filter((f) => f.status === "rejected").length,
    totalEvents: records.length,
    uniqueTimestamps: unique.size,
    unresolved: counts.uncertain + counts.invalid + counts.missing,
    duplicates: counts.duplicates,
    counts,
  };
}
