import { describe, expect, it } from "vitest";

import { correlate } from "@/lib/chronos/correlate";
import { DEMO_FILES } from "@/lib/chronos/demo";
import { applyManualResolution, createInvestigation, importFiles } from "@/lib/chronos/engine";
import { normalizedJson, timelineCsv } from "@/lib/chronos/export";
import { parseCsv } from "@/lib/chronos/parse";
import { normalizeTimestamp } from "@/lib/chronos/timestamp";
import { DEFAULT_SETTINGS } from "@/lib/chronos/types";

let counter = 0;
const opts = { now: "2026-12-19T00:00:00.000Z", makeId: () => `id-${++counter}` };
const blank = () => createInvestigation({ title: "T", description: "", referenceId: "" }, opts);
const demo = () => importFiles(blank(), DEMO_FILES, opts);

describe("timestamp normalization", () => {
  it("converts explicit UTC, offsets and epochs to UTC", () => {
    expect(normalizeTimestamp("2026-03-14T08:02:11Z").utc).toBe("2026-03-14T08:02:11.000Z");
    expect(normalizeTimestamp("2026-03-14T13:34:40+05:30").utc).toBe("2026-03-14T08:04:40.000Z");
    expect(normalizeTimestamp("Sat, 14 Mar 2026 03:19:02 -0500").utc).toBe(
      "2026-03-14T08:19:02.000Z",
    );
    expect(normalizeTimestamp("1773476100").utc).toBe("2026-03-14T08:15:00.000Z");
    expect(normalizeTimestamp("1773475800000").utc).toBe("2026-03-14T08:10:00.000Z");
    expect(normalizeTimestamp("3/14/2026 8:26:10 PM UTC").utc).toBe("2026-03-14T20:26:10.000Z");
    expect(normalizeTimestamp("14 Mar 2026 08:21:30 UTC").utc).toBe("2026-03-14T08:21:30.000Z");
  });

  it("does not invent a timezone, and accepts one from the reviewer", () => {
    const bare = normalizeTimestamp("2026-03-14 08:23:05");
    expect(bare.status).toBe("uncertain");
    expect(bare.utc).toBeNull();
    expect(bare.needsTimezone).toBe(true);
    const fixed = normalizeTimestamp("2026-03-14 08:23:05", { offsetMinutes: 330, dayOrder: null });
    expect(fixed.utc).toBe("2026-03-14T02:53:05.000Z");
    expect(fixed.resolvedBy).toBe("reviewer");
    expect(normalizeTimestamp("2026-03-14 08:23:05 IST").status).toBe("uncertain");
  });

  it("marks an ambiguous day/month date as uncertain until the reviewer picks an order", () => {
    const value = "03/04/2026 09:10:00 +00:00";
    expect(normalizeTimestamp(value).status).toBe("uncertain");
    expect(normalizeTimestamp(value).needsDayOrder).toBe(true);
    expect(normalizeTimestamp(value, { offsetMinutes: null, dayOrder: "DMY" }).utc).toBe(
      "2026-04-03T09:10:00.000Z",
    );
    expect(normalizeTimestamp(value, { offsetMinutes: null, dayOrder: "MDY" }).utc).toBe(
      "2026-03-04T09:10:00.000Z",
    );
    expect(normalizeTimestamp("25/03/2026 09:10:00Z").utc).toBe("2026-03-25T09:10:00.000Z");
  });

  it("flags invalid and missing values", () => {
    expect(normalizeTimestamp("yesterday evening").status).toBe("invalid");
    expect(normalizeTimestamp("2026-02-30T10:00:00Z").status).toBe("invalid");
    expect(normalizeTimestamp("2026-03-14T25:00:00Z").status).toBe("invalid");
    expect(normalizeTimestamp("").status).toBe("missing");
    expect(normalizeTimestamp(null).status).toBe("missing");
    expect(normalizeTimestamp("2026-03-14").status).toBe("uncertain");
  });
});

describe("import", () => {
  it("parses quoted CSV fields and rejects an unterminated quote", () => {
    const ok = parseCsv('id,msg\n1,"a, ""b""\nc"\n');
    expect(ok.ok && ok.rows[0]?.cells).toEqual(["1", 'a, "b"\nc']);
    expect(parseCsv('id,msg\n1,"open').ok).toBe(false);
  });

  it("rejects unsupported, empty and malformed files with a reason and keeps none silently", () => {
    const { summaries, investigation } = importFiles(
      blank(),
      [
        { name: "notes.txt", text: "hello", size: 5 },
        { name: "empty.csv", text: "  ", size: 2 },
        { name: "bad.json", text: "{ nope", size: 6 },
        { name: "header-only.csv", text: "id,timestamp\n", size: 13 },
      ],
      opts,
    );
    expect(summaries.map((s) => s.status)).toEqual(["rejected", "rejected", "rejected", "rejected"]);
    expect(summaries.every((s) => s.rejectionReason)).toBe(true);
    expect(investigation.records).toHaveLength(0);
    expect(investigation.files).toHaveLength(4);
  });

  it("keeps every demo record, preserving originals and flagging problems", () => {
    const { investigation, summaries } = demo();
    expect(summaries.every((s) => s.status === "imported")).toBe(true);
    expect(investigation.records).toHaveLength(23);
    const by = (id: string) => investigation.records.filter((r) => r.originalId === id);
    expect(by("DEV-002")[0]?.originalTimestamp).toBe("2026-03-14T13:34:40+05:30");
    expect(by("DEV-002")[0]?.parsedUtc).toBe("2026-03-14T08:04:40.000Z");
    expect(by("AUTH-106")[0]?.status).toBe("invalid");
    expect(by("DEV-007")[0]?.status).toBe("missing");
    expect(by("DEV-006")[0]?.status).toBe("uncertain");
    expect(by("DEV-005")[0]?.status).toBe("uncertain");
    expect(by("DEV-008")).toHaveLength(2);
    expect(by("DEV-008")[1]?.duplicateOf).toBe(by("DEV-008")[0]?.id);
    expect(by("AUTH-103")[0]?.raw["time"]).toBe(1773475800000);
  });

  it("re-normalizes with a reviewer decision without touching the original", () => {
    const record = demo().investigation.records.find((r) => r.originalId === "DEV-005");
    if (!record) throw new Error("missing demo record");
    const fixed = applyManualResolution(record, { offsetMinutes: 0, dayOrder: null });
    expect(fixed.status).toBe("normalized");
    expect(fixed.parsedUtc).toBe("2026-03-14T08:23:05.000Z");
    expect(fixed.originalTimestamp).toBe("2026-03-14 08:23:05");
    expect(fixed.raw).toBe(record.raw);
    expect(applyManualResolution(fixed, null).status).toBe("uncertain");
  });
});

describe("correlation", () => {
  const idOf = (inv: ReturnType<typeof demo>["investigation"], original: string) =>
    inv.records.find((r) => r.originalId === original)?.id ?? "";

  it("groups records that share an identifier inside the window and explains the rules", () => {
    const { investigation } = demo();
    const result = correlate(investigation.records, DEFAULT_SETTINGS);
    const vpn = result.groups.find((g) => g.eventIds.includes(idOf(investigation, "AUTH-104")));
    expect(vpn?.classification).toBe("strong");
    expect(vpn?.eventIds).toEqual(
      ["AUTH-104", "NET-202", "AUTH-105", "NET-203"].map((o) => idOf(investigation, o)),
    );
    expect(vpn?.matchingFields.some((f) => f.field === "ip" && f.value === "203.0.113.45")).toBe(
      true,
    );
    expect(vpn?.rules.some((r) => r.startsWith("R3"))).toBe(true);
    expect(vpn?.explanation).toMatch(/does not show who acted/);
  });

  it("separates time-only, insufficient and unrelated records", () => {
    const { investigation } = demo();
    const result = correlate(investigation.records, DEFAULT_SETTINGS);
    const blocked = idOf(investigation, "NET-206");
    expect(result.groups.find((g) => g.eventIds.includes(blocked))?.classification).toBe(
      "temporal",
    );
    const noTime = idOf(investigation, "DEV-007");
    expect(result.groups.find((g) => g.eventIds.includes(noTime))?.classification).toBe(
      "insufficient",
    );
    expect(result.unrelated).toContain(idOf(investigation, "AUTH-106"));
    expect(result.unrelated).toContain(idOf(investigation, "NET-207"));
    expect(result.excludedDuplicates).toHaveLength(1);
  });

  it("respects the configured window and rule switches", () => {
    const { investigation } = demo();
    const narrow = correlate(investigation.records, { ...DEFAULT_SETTINGS, windowSeconds: 1 });
    const wide = correlate(investigation.records, DEFAULT_SETTINGS);
    const strong = (r: typeof wide) => r.groups.filter((g) => g.classification === "strong");
    expect(strong(narrow).length).toBe(0);
    expect(strong(wide).length).toBeGreaterThan(0);
    const noIds = correlate(investigation.records, {
      ...DEFAULT_SETTINGS,
      useDevice: false,
      useAccount: false,
      useIp: false,
      useReference: false,
      useTemporal: false,
    });
    expect(noIds.groups).toHaveLength(0);
  });
});

describe("exports", () => {
  it("writes the timeline in chronological order with originals alongside", () => {
    const { investigation } = demo();
    const result = correlate(investigation.records, DEFAULT_SETTINGS);
    const csv = parseCsv(timelineCsv(investigation, result));
    if (!csv.ok) throw new Error(csv.error);
    expect(csv.rows).toHaveLength(23);
    const utc = csv.rows.filter((row) => row.cells[0] !== "").map((row) => row.cells[6] ?? "");
    expect(utc).toHaveLength(18);
    expect(utc).toEqual([...utc].sort());
    expect(csv.rows[0]?.cells[5]).toBe("2026-03-14T08:02:11Z");
    const json = JSON.parse(normalizedJson(investigation, result, opts.now)) as {
      records: { originalTimestamp: string | null }[];
    };
    expect(json.records).toHaveLength(23);
    expect(json.records.some((r) => r.originalTimestamp === "yesterday evening")).toBe(true);
  });
});
