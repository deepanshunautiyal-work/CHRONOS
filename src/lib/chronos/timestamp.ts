import type { DayOrder, ManualResolution, ParseStatus } from "./types";

export interface NormalizeResult {
  status: ParseStatus;
  utc: string | null;
  format: string;
  note: string;
  needsTimezone: boolean;
  needsDayOrder: boolean;
  resolvedBy: "source" | "reviewer" | null;
}

const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

const TZ = "(Z|UTC|GMT|[+-]\\d{1,2}(?::?\\d{2})?|[A-Za-z]{2,5})";
const TIME = "(\\d{1,2}):(\\d{2})(?::(\\d{2})(?:[.,](\\d{1,9}))?)?\\s*(AM|PM)?";

const ISO_RE = new RegExp(
  `^(\\d{4})[-/](\\d{2})[-/](\\d{2})(?:[T ]${TIME})?\\s*${TZ}?$`,
  "i",
);
const NUMERIC_RE = new RegExp(
  `^(\\d{1,2})([/.-])(\\d{1,2})\\2(\\d{4})(?:[ T,]+${TIME})?\\s*${TZ}?$`,
  "i",
);
const DAY_MONTHNAME_RE = new RegExp(
  `^(?:[A-Za-z]{3,9},?\\s+)?(\\d{1,2})[ -]([A-Za-z]{3,9})[ -](\\d{4})(?:[ T,]+${TIME})?\\s*${TZ}?$`,
  "i",
);
const MONTHNAME_DAY_RE = new RegExp(
  `^(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\\s+)?([A-Za-z]{3,9})\\s+(\\d{1,2}),?\\s+(\\d{4})(?:[ T,]+${TIME})?\\s*${TZ}?$`,
  "i",
);

const PLACEHOLDERS = new Set(["", "null", "nil", "none", "n/a", "na", "-", "--", "undefined"]);

function fail(status: ParseStatus, format: string, note: string): NormalizeResult {
  return {
    status,
    utc: null,
    format,
    note,
    needsTimezone: false,
    needsDayOrder: false,
    resolvedBy: null,
  };
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function monthFromName(name: string): number | null {
  const lower = name.toLowerCase();
  if (lower.length < 3) return null;
  const index = MONTHS.findIndex((m) => m.startsWith(lower) || (lower === "sept" && m === "september"));
  return index === -1 ? null : index + 1;
}

type TzParse =
  | { kind: "none" }
  | { kind: "offset"; minutes: number; label: string }
  | { kind: "unknown"; token: string }
  | { kind: "invalid"; token: string };

function parseTz(token: string | undefined): TzParse {
  if (!token) return { kind: "none" };
  const upper = token.toUpperCase();
  if (upper === "Z" || upper === "UTC" || upper === "GMT") {
    return { kind: "offset", minutes: 0, label: "UTC" };
  }
  const match = /^([+-])(\d{1,2})(?::?(\d{2}))?$/.exec(token);
  if (match) {
    const hours = Number(match[2]);
    const minutes = Number(match[3] ?? "0");
    if (hours > 14 || minutes > 59) return { kind: "invalid", token };
    const total = (match[1] === "-" ? -1 : 1) * (hours * 60 + minutes);
    return { kind: "offset", minutes: total, label: formatOffset(total) };
  }
  return { kind: "unknown", token };
}

export function formatOffset(minutes: number): string {
  if (minutes === 0) return "UTC+00:00";
  const sign = minutes < 0 ? "-" : "+";
  const abs = Math.abs(minutes);
  const hh = String(Math.floor(abs / 60)).padStart(2, "0");
  const mm = String(abs % 60).padStart(2, "0");
  return `UTC${sign}${hh}:${mm}`;
}

interface TimeParts {
  hour: number;
  minute: number;
  second: number;
  ms: number;
}

/** Returns null when the time of day is absent, or an error string when it is out of range. */
function readTime(
  h: string | undefined,
  mi: string | undefined,
  s: string | undefined,
  frac: string | undefined,
  ampm: string | undefined,
): TimeParts | null | string {
  if (h === undefined || mi === undefined) return null;
  let hour = Number(h);
  const minute = Number(mi);
  const second = Number(s ?? "0");
  const ms = frac ? Number(frac.slice(0, 3).padEnd(3, "0")) : 0;
  if (ampm) {
    if (hour < 1 || hour > 12) return `hour ${hour} is not valid with ${ampm.toUpperCase()}`;
    const pm = ampm.toUpperCase() === "PM";
    hour = (hour % 12) + (pm ? 12 : 0);
  }
  if (hour > 23) return `hour ${hour} is out of range`;
  if (minute > 59) return `minute ${minute} is out of range`;
  if (second > 59) return `second ${second} is out of range`;
  return { hour, minute, second, ms };
}

interface Candidate {
  family: string;
  year: number;
  /** Set when the day/month order is known. */
  month: number | null;
  day: number | null;
  /** The two numeric fields in source order, when the order is ambiguous. */
  ambiguous: { first: number; second: number } | null;
  time: TimeParts | null;
  tz: TzParse;
}

function build(candidate: Candidate, manual: ManualResolution | null | undefined): NormalizeResult {
  const { family, year, time, tz } = candidate;
  if (tz.kind === "invalid") {
    return fail("invalid", family, `Timezone offset "${tz.token}" is out of range.`);
  }
  if (year < 1970 || year > 2200) {
    return fail("invalid", family, `Year ${year} is outside the supported range.`);
  }

  const needsDayOrder = candidate.ambiguous !== null;
  const hasTz = tz.kind === "offset";
  const needsTimezone = !hasTz && time !== null;
  const notes: string[] = [];
  let usedManual = false;

  let month = candidate.month;
  let day = candidate.day;
  if (candidate.ambiguous) {
    const order: DayOrder | null = manual?.dayOrder ?? null;
    if (order) {
      usedManual = true;
      day = order === "DMY" ? candidate.ambiguous.first : candidate.ambiguous.second;
      month = order === "DMY" ? candidate.ambiguous.second : candidate.ambiguous.first;
      notes.push(
        `Day/month order assigned by reviewer as ${order === "DMY" ? "day/month/year" : "month/day/year"}.`,
      );
    } else {
      notes.push(
        `Ambiguous date: "${candidate.ambiguous.first}" and "${candidate.ambiguous.second}" could each be the day or the month. No order was assumed.`,
      );
    }
  }

  if (month !== null && day !== null) {
    if (month < 1 || month > 12) return fail("invalid", family, `Month ${month} is out of range.`);
    if (day < 1 || day > daysInMonth(year, month)) {
      return fail("invalid", family, `Day ${day} does not exist in month ${month} of ${year}.`);
    }
  }

  let offset: number | null = null;
  if (tz.kind === "offset") {
    offset = tz.minutes;
  } else if (time !== null) {
    if (tz.kind === "unknown") {
      notes.push(
        `Timezone abbreviation "${tz.token}" can refer to more than one zone and was not interpreted.`,
      );
    } else {
      notes.push("No timezone information in the source value. No timezone was assumed.");
    }
    if (manual && manual.offsetMinutes !== null) {
      offset = manual.offsetMinutes;
      usedManual = true;
      notes.push(`Timezone assigned by reviewer as ${formatOffset(offset)}.`);
    }
  }

  const base = {
    needsTimezone,
    needsDayOrder,
  };

  if (time === null) {
    return {
      ...base,
      needsTimezone: false,
      status: "uncertain",
      utc: null,
      format: `${family} (date only)`,
      note: "Date only: no time of day in the source value, so the event cannot be placed on the timeline.",
      resolvedBy: null,
    };
  }

  const describe = hasTz
    ? tz.minutes === 0
      ? `${family} (UTC)`
      : `${family} (offset ${tz.label})`
    : `${family} (no timezone)`;

  if (month === null || day === null || offset === null) {
    return {
      ...base,
      status: "uncertain",
      utc: null,
      format: needsDayOrder ? `${describe}, ambiguous day/month` : describe,
      note: notes.join(" "),
      resolvedBy: null,
    };
  }

  const wall = Date.UTC(year, month - 1, day, time.hour, time.minute, time.second, time.ms);
  const utcMs = wall - offset * 60_000;
  return {
    ...base,
    status: "normalized",
    utc: new Date(utcMs).toISOString(),
    format: needsDayOrder ? `${describe}, ambiguous day/month` : describe,
    note: usedManual
      ? notes.join(" ")
      : tz.kind === "offset" && tz.minutes !== 0
        ? `Converted from ${tz.label} to UTC.`
        : "Source value is already in UTC.",
    resolvedBy: usedManual ? "reviewer" : "source",
  };
}

/**
 * Deterministic timestamp normalization. The same input always gives the same
 * output, and a value that lacks a timezone or has an ambiguous day/month
 * order stays "uncertain" until a reviewer supplies the missing piece.
 */
export function normalizeTimestamp(
  original: string | null | undefined,
  manual?: ManualResolution | null,
): NormalizeResult {
  if (original === null || original === undefined) {
    return fail("missing", "None", "No timestamp value in the source record.");
  }
  const value = original.trim();
  if (PLACEHOLDERS.has(value.toLowerCase())) {
    return fail(
      "missing",
      "None",
      value === ""
        ? "Timestamp field is empty in the source record."
        : `Timestamp field holds the placeholder "${value}".`,
    );
  }

  if (/^-?\d+(\.\d+)?$/.test(value)) {
    const whole = value.replace(/^-/, "").split(".")[0] ?? "";
    if (value.startsWith("-")) {
      return fail("invalid", "Numeric", "Negative numeric timestamps are not supported.");
    }
    if (whole.length === 9 || whole.length === 10) {
      const ms = Math.round(Number(value) * 1000);
      return {
        status: "normalized",
        utc: new Date(ms).toISOString(),
        format: "Unix epoch (seconds)",
        note: "Unix epoch seconds are defined in UTC.",
        needsTimezone: false,
        needsDayOrder: false,
        resolvedBy: "source",
      };
    }
    if (whole.length === 12 || whole.length === 13) {
      return {
        status: "normalized",
        utc: new Date(Math.round(Number(value))).toISOString(),
        format: "Unix epoch (milliseconds)",
        note: "Unix epoch milliseconds are defined in UTC.",
        needsTimezone: false,
        needsDayOrder: false,
        resolvedBy: "source",
      };
    }
    return fail(
      "invalid",
      "Numeric",
      `Numeric value with ${whole.length} digits is not a recognized Unix epoch in seconds or milliseconds.`,
    );
  }

  const iso = ISO_RE.exec(value);
  if (iso) {
    const time = readTime(iso[4], iso[5], iso[6], iso[7], iso[8]);
    if (typeof time === "string") return fail("invalid", "ISO 8601", `Invalid time: ${time}.`);
    return build(
      {
        family: "ISO 8601",
        year: Number(iso[1]),
        month: Number(iso[2]),
        day: Number(iso[3]),
        ambiguous: null,
        time,
        tz: parseTz(iso[9]),
      },
      manual,
    );
  }

  const numeric = NUMERIC_RE.exec(value);
  if (numeric) {
    const first = Number(numeric[1]);
    const second = Number(numeric[3]);
    const time = readTime(numeric[5], numeric[6], numeric[7], numeric[8], numeric[9]);
    if (typeof time === "string") return fail("invalid", "Numeric date", `Invalid time: ${time}.`);
    const common = {
      family: "Numeric date",
      year: Number(numeric[4]),
      time,
      tz: parseTz(numeric[10]),
    };
    if (first > 12 && second > 12) {
      return fail("invalid", "Numeric date", "Neither of the first two numbers can be a month.");
    }
    if (first > 12) return build({ ...common, day: first, month: second, ambiguous: null }, manual);
    if (second > 12) return build({ ...common, day: second, month: first, ambiguous: null }, manual);
    if (first === second) {
      return build({ ...common, day: first, month: second, ambiguous: null }, manual);
    }
    return build({ ...common, day: null, month: null, ambiguous: { first, second } }, manual);
  }

  const dayFirst = DAY_MONTHNAME_RE.exec(value);
  const monthFirst = dayFirst ? null : MONTHNAME_DAY_RE.exec(value);
  const named = dayFirst
    ? { day: dayFirst[1], month: dayFirst[2], rest: dayFirst.slice(3) }
    : monthFirst
      ? { day: monthFirst[2], month: monthFirst[1], rest: monthFirst.slice(3) }
      : null;
  if (named) {
    const month = monthFromName(named.month ?? "");
    if (month === null) {
      return fail("invalid", "Named-month date", `"${named.month}" is not a month name.`);
    }
    const [year, h, mi, s, frac, ampm, tz] = named.rest;
    const time = readTime(h, mi, s, frac, ampm);
    if (typeof time === "string") {
      return fail("invalid", "Named-month date", `Invalid time: ${time}.`);
    }
    return build(
      {
        family: "Named-month date",
        year: Number(year),
        month,
        day: Number(named.day),
        ambiguous: null,
        time,
        tz: parseTz(tz),
      },
      manual,
    );
  }

  return fail("invalid", "Unrecognized", "Value does not match any supported timestamp format.");
}

export function formatUtc(iso: string | null): string {
  if (!iso) return "—";
  const [date = "", rest = ""] = iso.split("T");
  const time = rest.replace("Z", "").replace(/\.000$/, "");
  return `${date} ${time} UTC`;
}

export function formatLocal(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZoneName: "short",
  });
}

export function localZoneName(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "browser time";
}

export function formatDuration(ms: number): string {
  const total = Math.round(Math.abs(ms) / 1000);
  if (total < 1) return `${Math.abs(ms)} ms`;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const parts: string[] = [];
  if (h) parts.push(`${h} h`);
  if (m) parts.push(`${m} min`);
  if (s || parts.length === 0) parts.push(`${s} s`);
  return parts.join(" ");
}

/** Fixed UTC offsets a reviewer can assign. Fixed offsets avoid guessing daylight-saving rules. */
export const OFFSET_OPTIONS: number[] = [
  -720, -660, -600, -570, -540, -480, -420, -360, -300, -240, -210, -180, -120, -60, 0, 60, 120,
  180, 210, 240, 270, 300, 330, 345, 360, 390, 420, 480, 525, 540, 570, 600, 630, 660, 720, 765,
  780, 840,
];
