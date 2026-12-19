import type { Category, ImportIssue, Severity } from "./types";

export interface CsvRow {
  cells: string[];
  rawText: string;
  line: number;
}

export type CsvResult =
  | { ok: true; headers: string[]; rows: CsvRow[]; delimiter: string }
  | { ok: false; error: string };

function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  let best = ",";
  let bestCount = 0;
  for (const candidate of [",", ";", "\t", "|"]) {
    let count = 0;
    let quoted = false;
    for (const ch of firstLine) {
      if (ch === '"') quoted = !quoted;
      else if (ch === candidate && !quoted) count++;
    }
    if (count > bestCount) {
      best = candidate;
      bestCount = count;
    }
  }
  return best;
}

export function parseCsv(input: string): CsvResult {
  const text = input.replace(/^\uFEFF/, "");
  if (text.includes("\u0000")) {
    return { ok: false, error: "Invalid CSV: the file contains binary data." };
  }
  const delimiter = detectDelimiter(text);
  const rows: CsvRow[] = [];
  let cells: string[] = [];
  let cell = "";
  let quoted = false;
  let quoteLine = 0;
  let line = 1;
  let rowLine = 1;
  let rowStart = 0;

  const endRow = (end: number) => {
    cells.push(cell);
    const rawText = text.slice(rowStart, end);
    if (rawText.trim() !== "") rows.push({ cells, rawText, line: rowLine });
    cells = [];
    cell = "";
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        if (ch === "\n") line++;
        cell += ch;
      }
      continue;
    }
    if (ch === '"' && cell.trim() === "") {
      quoted = true;
      quoteLine = line;
      cell = "";
    } else if (ch === delimiter) {
      cells.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      endRow(i);
      if (ch === "\r" && text[i + 1] === "\n") i++;
      line++;
      rowLine = line;
      rowStart = i + 1;
    } else {
      cell += ch;
    }
  }
  if (quoted) {
    return {
      ok: false,
      error: `Invalid CSV: a quoted field opened on line ${quoteLine} is never closed.`,
    };
  }
  if (rowStart < text.length) endRow(text.length);

  const header = rows.shift();
  if (!header) return { ok: false, error: "File is empty." };
  const headers = header.cells.map((h) => h.trim());
  if (headers.every((h) => h === "")) {
    return { ok: false, error: "Invalid CSV: the header row has no column names." };
  }
  return { ok: true, headers, rows, delimiter };
}

export type JsonResult =
  | { ok: true; items: { value: unknown; row: number }[]; issues: ImportIssue[]; shape: string }
  | { ok: false; error: string };

const ARRAY_KEYS = ["events", "records", "logs", "data", "items", "entries", "results", "rows"];

export function parseJson(input: string): JsonResult {
  const text = input.replace(/^\uFEFF/, "");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    // Fall back to newline-delimited JSON only when at least one line is an object.
    const lines = text.split(/\r?\n/);
    const items: { value: unknown; row: number }[] = [];
    const issues: ImportIssue[] = [];
    lines.forEach((lineText, index) => {
      if (lineText.trim() === "") return;
      try {
        items.push({ value: JSON.parse(lineText), row: index + 1 });
      } catch {
        issues.push({
          level: "error",
          message: `Line ${index + 1} is not valid JSON and could not become a record.`,
          row: index + 1,
          raw: lineText,
        });
      }
    });
    const objectLines = items.filter((i) => isPlainObject(i.value)).length;
    if (objectLines > 0 && lines.filter((l) => l.trim() !== "").length > 1) {
      return { ok: true, items, issues, shape: "newline-delimited JSON" };
    }
    const message = error instanceof Error ? error.message : "parse error";
    return { ok: false, error: `Malformed JSON: ${message}` };
  }

  if (Array.isArray(parsed)) {
    return {
      ok: true,
      items: parsed.map((value, index) => ({ value, row: index + 1 })),
      issues: [],
      shape: "array",
    };
  }
  if (isPlainObject(parsed)) {
    const known = ARRAY_KEYS.find((key) => Array.isArray(parsed[key]));
    const arrayKeys = Object.keys(parsed).filter((key) => Array.isArray(parsed[key]));
    const key = known ?? (arrayKeys.length === 1 ? arrayKeys[0] : undefined);
    if (key !== undefined) {
      const list = parsed[key] as unknown[];
      return {
        ok: true,
        items: list.map((value, index) => ({ value, row: index + 1 })),
        issues: [
          {
            level: "info",
            message: `Records were read from the "${key}" array of the top-level object.`,
            row: null,
            raw: null,
          },
        ],
        shape: `object.${key}`,
      };
    }
    return { ok: true, items: [{ value: parsed, row: 1 }], issues: [], shape: "single object" };
  }
  return { ok: false, error: "JSON does not contain record objects." };
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const normKey = (key: string) => key.toLowerCase().replace(/[^a-z0-9]/g, "");

export const FIELD_ALIASES = {
  id: ["id", "recordid", "eventid", "logid", "entryid", "uid", "uuid"],
  timestamp: [
    "timestamp",
    "time",
    "datetime",
    "date",
    "eventtime",
    "ts",
    "occurredat",
    "createdat",
    "logtime",
    "when",
  ],
  eventType: ["eventtype", "type", "event", "action", "activity", "category", "eventname"],
  device: ["deviceid", "device", "hostname", "host", "machine", "computer", "deviceidentifier"],
  account: ["account", "accountid", "user", "username", "userid", "email", "principal"],
  description: ["description", "message", "details", "msg", "summary", "info", "detail"],
  reference: [
    "reference",
    "ref",
    "sessionref",
    "sessionid",
    "session",
    "correlationid",
    "eventref",
    "relatedid",
    "caseref",
  ],
  severity: ["severity", "level", "priority"],
} as const;

const IP_KEYS = ["src", "dst", "source", "destination", "clientaddress", "remoteaddr", "address"];

export function toText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

export function pickField(raw: Record<string, unknown>, aliases: readonly string[]): string | null {
  const byKey = new Map<string, unknown>();
  for (const [key, value] of Object.entries(raw)) {
    const k = normKey(key);
    if (!byKey.has(k)) byKey.set(k, value);
  }
  for (const alias of aliases) {
    if (byKey.has(alias)) {
      const text = toText(byKey.get(alias)).trim();
      if (text !== "") return text;
    }
  }
  return null;
}

/** Whether the record carries one of the timestamp columns at all, even if empty. */
export function hasField(raw: Record<string, unknown>, aliases: readonly string[]): boolean {
  const keys = new Set(Object.keys(raw).map(normKey));
  return aliases.some((alias) => keys.has(alias));
}

const IPV4_RE = /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/;
const IPV6_RE = /^(?=.*:.*:)[0-9a-f:]{3,39}$/i;

export function collectIps(raw: Record<string, unknown>): string[] {
  const found: string[] = [];
  for (const [key, value] of Object.entries(raw)) {
    const k = normKey(key);
    const text = toText(value).trim();
    if (text === "") continue;
    const ipKey = k.includes("ip");
    if (!ipKey && !IP_KEYS.includes(k)) continue;
    if (IPV4_RE.test(text) || (ipKey && IPV6_RE.test(text))) {
      const normalized = text.toLowerCase();
      if (!found.includes(normalized)) found.push(normalized);
    }
  }
  return found;
}

const CATEGORY_RULES: [Category, RegExp][] = [
  ["authentication", /log[io]n|logon|logout|logoff|auth|mfa|password|credential|sso|privilege|sudo/],
  ["file", /file|copy|download|upload|document|archive/],
  ["network", /dns|connection|network|firewall|http|smb|transfer|packet|vpn|port|traffic|bound/],
  ["device", /usb|boot|device|shutdown|install|process|driver|power|clear|wipe|screen/],
  ["account", /account|user|group|role/],
];

export function categorize(eventType: string): Category {
  const value = eventType.toLowerCase();
  for (const [category, pattern] of CATEGORY_RULES) {
    if (pattern.test(value)) return category;
  }
  return "other";
}

const CRITICAL_RE = /clear|wipe|malware|exfil|escalat|brute|unauthori|tamper|ransom/;
const WARNING_RE = /fail|denied|blocked|delete|usb|removable|large|reset|install|error|warn|lock/;

/** Triage label only. Taken from the source's severity column when present, else from event-type keywords. */
export function deriveSeverity(
  eventType: string,
  field: string | null,
): { severity: Severity; source: "field" | "rule" } {
  if (field) {
    const value = field.toLowerCase();
    if (/crit|high|fatal|emerg|alert|severe/.test(value)) {
      return { severity: "critical", source: "field" };
    }
    if (/warn|medium|error|elevated/.test(value)) return { severity: "warning", source: "field" };
    return { severity: "info", source: "field" };
  }
  const value = eventType.toLowerCase();
  if (CRITICAL_RE.test(value)) return { severity: "critical", source: "rule" };
  if (WARNING_RE.test(value)) return { severity: "warning", source: "rule" };
  return { severity: "info", source: "rule" };
}

export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (isPlainObject(value)) {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}
