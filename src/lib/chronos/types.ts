export type ParseStatus = "normalized" | "uncertain" | "invalid" | "missing";
export type Severity = "critical" | "warning" | "info";
export type Category = "authentication" | "network" | "device" | "file" | "account" | "other";
export type DayOrder = "DMY" | "MDY";

/** A reviewer's explicit decision for a timestamp the source left open. */
export interface ManualResolution {
  offsetMinutes: number | null;
  dayOrder: DayOrder | null;
}

export interface EvidenceRecord {
  /** CHRONOS record ID, unique within the investigation. */
  id: string;
  fileId: string;
  sourceFile: string;
  rowNumber: number;
  originalId: string;
  originalIdGenerated: boolean;
  /** Exactly as it appeared in the source. Never rewritten. */
  originalTimestamp: string | null;
  parsedUtc: string | null;
  status: ParseStatus;
  timestampFormat: string;
  timestampNote: string;
  needsTimezone: boolean;
  needsDayOrder: boolean;
  resolvedBy: "source" | "reviewer" | null;
  manual: ManualResolution | null;
  eventType: string;
  category: Category;
  severity: Severity;
  severitySource: "field" | "rule";
  deviceId: string | null;
  accountId: string | null;
  ipAddresses: string[];
  reference: string | null;
  description: string;
  /** Original record as parsed from the file. Never modified. */
  raw: Record<string, unknown>;
  /** Original row text (CSV) or the re-serialized source object (JSON). */
  rawText: string;
  duplicateOf: string | null;
}

export interface ImportIssue {
  level: "error" | "warning" | "info";
  message: string;
  row: number | null;
  raw: string | null;
}

export interface StatusCounts {
  normalized: number;
  uncertain: number;
  invalid: number;
  missing: number;
  duplicates: number;
}

export interface ImportedFile {
  id: string;
  name: string;
  size: number;
  format: "csv" | "json" | "unsupported";
  importedAt: string;
  status: "imported" | "rejected";
  rejectionReason: string | null;
  recordCount: number;
  counts: StatusCounts;
  issues: ImportIssue[];
  isDemo: boolean;
}

export interface CorrelationSettings {
  windowSeconds: number;
  useDevice: boolean;
  useAccount: boolean;
  useIp: boolean;
  useReference: boolean;
  useTemporal: boolean;
}

export interface Investigation {
  id: string;
  title: string;
  description: string;
  referenceId: string;
  createdAt: string;
  updatedAt: string;
  isDemo: boolean;
  files: ImportedFile[];
  records: EvidenceRecord[];
  nextSeq: number;
  settings: CorrelationSettings;
}

export interface ChronosState {
  version: 1;
  activeId: string | null;
  investigations: Investigation[];
}

export const DEFAULT_SETTINGS: CorrelationSettings = {
  windowSeconds: 300,
  useDevice: true,
  useAccount: true,
  useIp: true,
  useReference: true,
  useTemporal: true,
};

export const EMPTY_STATE: ChronosState = { version: 1, activeId: null, investigations: [] };
