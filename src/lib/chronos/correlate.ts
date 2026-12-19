import { compareByTime } from "./engine";
import { formatDuration } from "./timestamp";
import type { CorrelationSettings, EvidenceRecord } from "./types";

export type Classification = "strong" | "temporal" | "insufficient";
export type IdentifierField = "device" | "account" | "ip" | "reference";

export const CLASSIFICATION_LABEL: Record<Classification | "none", string> = {
  strong: "Strong identifier match",
  temporal: "Possible temporal relationship",
  insufficient: "Insufficient information",
  none: "No detected relationship",
};

export const RULES = {
  device: "R1 · Matching device identifier",
  account: "R2 · Matching account identifier",
  ip: "R3 · Matching IP address",
  reference: "R4 · Shared event reference",
  time: "R5 · Time proximity",
} as const;

export const FIELD_LABEL: Record<IdentifierField, string> = {
  device: "Device",
  account: "Account",
  ip: "IP address",
  reference: "Reference",
};

export interface Link {
  a: string;
  b: string;
  shared: { field: IdentifierField; value: string }[];
  /** Null when at least one side has no resolved timestamp. */
  deltaMs: number | null;
}

export interface CorrelationGroup {
  id: string;
  classification: Classification;
  eventIds: string[];
  matchingFields: { field: IdentifierField; value: string; eventIds: string[] }[];
  rules: string[];
  spanMs: number | null;
  links: Link[];
  sourceFiles: string[];
  explanation: string;
}

export interface CorrelationResult {
  groups: CorrelationGroup[];
  /** Records that were evaluated and matched no rule. */
  unrelated: string[];
  /** Exact duplicates are not evaluated. */
  excludedDuplicates: string[];
  evaluated: number;
  windowSeconds: number;
}

function identifiers(
  record: EvidenceRecord,
  settings: CorrelationSettings,
): { field: IdentifierField; value: string }[] {
  const list: { field: IdentifierField; value: string }[] = [];
  if (settings.useDevice && record.deviceId) {
    list.push({ field: "device", value: record.deviceId.trim().toLowerCase() });
  }
  if (settings.useAccount && record.accountId) {
    list.push({ field: "account", value: record.accountId.trim().toLowerCase() });
  }
  if (settings.useIp) {
    for (const ip of record.ipAddresses) list.push({ field: "ip", value: ip });
  }
  if (settings.useReference && record.reference) {
    list.push({ field: "reference", value: record.reference.trim().toLowerCase() });
  }
  return list;
}

class UnionFind {
  private parent = new Map<string, string>();
  find(x: string): string {
    let root = x;
    for (;;) {
      const next = this.parent.get(root);
      if (next === undefined || next === root) break;
      root = next;
    }
    this.parent.set(x, root);
    return root;
  }
  union(a: string, b: string) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(ra < rb ? rb : ra, ra < rb ? ra : rb);
  }
}

function components(links: Link[]): Map<string, Link[]> {
  const uf = new UnionFind();
  for (const link of links) uf.union(link.a, link.b);
  const byRoot = new Map<string, Link[]>();
  for (const link of links) {
    const root = uf.find(link.a);
    const list = byRoot.get(root) ?? [];
    list.push(link);
    byRoot.set(root, list);
  }
  return byRoot;
}

/**
 * Deterministic, rule-based correlation. It reports which records share
 * identifiers or fall close together in time. It never states who acted or
 * that one event caused another.
 */
export function correlate(
  records: EvidenceRecord[],
  settings: CorrelationSettings,
): CorrelationResult {
  const windowMs = Math.max(0, settings.windowSeconds) * 1000;
  const eligible = records.filter((r) => !r.duplicateOf);
  const byId = new Map(eligible.map((r) => [r.id, r]));
  const idsOf = new Map(eligible.map((r) => [r.id, identifiers(r, settings)]));
  const timed = eligible.filter((r) => r.parsedUtc !== null).sort(compareByTime);
  const untimed = eligible.filter((r) => r.parsedUtc === null);
  const timeOf = (r: EvidenceRecord) => Date.parse(r.parsedUtc ?? "");

  const sharedBetween = (a: string, b: string) => {
    const other = idsOf.get(b) ?? [];
    return (idsOf.get(a) ?? []).filter((x) =>
      other.some((y) => y.field === x.field && y.value === x.value),
    );
  };

  // Pass 1: timed pairs inside the window.
  const strongLinks: Link[] = [];
  const temporalCandidates: Link[] = [];
  for (let i = 0; i < timed.length; i++) {
    const a = timed[i];
    if (!a) continue;
    for (let j = i + 1; j < timed.length; j++) {
      const b = timed[j];
      if (!b) continue;
      const delta = timeOf(b) - timeOf(a);
      if (delta > windowMs) break;
      const shared = sharedBetween(a.id, b.id);
      if (shared.length > 0) strongLinks.push({ a: a.id, b: b.id, shared, deltaMs: delta });
      else if (settings.useTemporal && a.fileId !== b.fileId) {
        temporalCandidates.push({ a: a.id, b: b.id, shared: [], deltaMs: delta });
      }
    }
  }
  const inStrong = new Set(strongLinks.flatMap((l) => [l.a, l.b]));

  // Pass 2: time-only links, kept only for records no identifier rule already grouped.
  const temporalLinks = temporalCandidates.filter((l) => !inStrong.has(l.a) || !inStrong.has(l.b));

  // Pass 3: records without a usable timestamp that share an identifier with another record.
  const index = new Map<string, string[]>();
  for (const record of eligible) {
    for (const id of idsOf.get(record.id) ?? []) {
      const key = `${id.field}|${id.value}`;
      const list = index.get(key) ?? [];
      list.push(record.id);
      index.set(key, list);
    }
  }
  const insufficientLinks: Link[] = [];
  const seenPairs = new Set<string>();
  for (const record of untimed) {
    for (const id of idsOf.get(record.id) ?? []) {
      for (const otherId of index.get(`${id.field}|${id.value}`) ?? []) {
        if (otherId === record.id) continue;
        const pair = record.id < otherId ? `${record.id}|${otherId}` : `${otherId}|${record.id}`;
        if (seenPairs.has(pair)) continue;
        seenPairs.add(pair);
        insufficientLinks.push({
          a: record.id,
          b: otherId,
          shared: sharedBetween(record.id, otherId),
          deltaMs: null,
        });
      }
    }
  }

  const drafts: { classification: Classification; links: Link[] }[] = [];
  for (const links of components(strongLinks).values()) drafts.push({ classification: "strong", links });
  for (const links of components(temporalLinks).values()) {
    drafts.push({ classification: "temporal", links });
  }
  for (const links of components(insufficientLinks).values()) {
    drafts.push({ classification: "insufficient", links });
  }

  const order: Record<Classification, number> = { strong: 0, temporal: 1, insufficient: 2 };
  const firstTime = (ids: string[]) => {
    const times = ids.map((id) => byId.get(id)?.parsedUtc).filter((t): t is string => !!t);
    return times.sort()[0] ?? "9999";
  };

  const groups = drafts
    .map((draft) => {
      const eventIds = [...new Set(draft.links.flatMap((l) => [l.a, l.b]))].sort((x, y) => {
        const rx = byId.get(x);
        const ry = byId.get(y);
        if (!rx || !ry) return 0;
        if (rx.parsedUtc === null && ry.parsedUtc !== null) return 1;
        if (ry.parsedUtc === null && rx.parsedUtc !== null) return -1;
        return compareByTime(rx, ry);
      });
      return { ...draft, eventIds };
    })
    .sort((x, y) => {
      if (x.classification !== y.classification) {
        return order[x.classification] - order[y.classification];
      }
      const fx = firstTime(x.eventIds);
      const fy = firstTime(y.eventIds);
      if (fx !== fy) return fx < fy ? -1 : 1;
      return (x.eventIds[0] ?? "") < (y.eventIds[0] ?? "") ? -1 : 1;
    })
    .map((draft, index): CorrelationGroup => {
      const fields = new Map<string, { field: IdentifierField; value: string; ids: Set<string> }>();
      for (const link of draft.links) {
        for (const s of link.shared) {
          const key = `${s.field}|${s.value}`;
          const entry = fields.get(key) ?? { field: s.field, value: s.value, ids: new Set() };
          entry.ids.add(link.a);
          entry.ids.add(link.b);
          fields.set(key, entry);
        }
      }
      const matchingFields = [...fields.values()].map((f) => ({
        field: f.field,
        value: f.value,
        eventIds: draft.eventIds.filter((id) => f.ids.has(id)),
      }));
      const times = draft.eventIds
        .map((id) => byId.get(id))
        .filter((r): r is EvidenceRecord => !!r && r.parsedUtc !== null)
        .map(timeOf);
      const spanMs = times.length >= 2 ? Math.max(...times) - Math.min(...times) : null;
      const sourceFiles = [
        ...new Set(draft.eventIds.map((id) => byId.get(id)?.sourceFile ?? "unknown")),
      ];
      const usedFields = [...new Set(matchingFields.map((f) => f.field))];
      const rules: string[] = usedFields.map((f) => RULES[f]);
      if (draft.classification !== "insufficient") {
        rules.push(`${RULES.time} (within ${settings.windowSeconds} s)`);
      }

      const fieldText = matchingFields
        .map((f) => `${FIELD_LABEL[f.field].toLowerCase()} "${f.value}"`)
        .join(", ");
      let explanation: string;
      if (draft.classification === "strong") {
        explanation = `${draft.eventIds.length} records share ${fieldText} and each is within ${settings.windowSeconds} s of another record in the group${spanMs !== null ? ` (first to last: ${formatDuration(spanMs)})` : ""}. A shared identifier shows the records refer to the same device, account, address or reference. It does not show who acted or that one event caused another.`;
      } else if (draft.classification === "temporal") {
        explanation = `${draft.eventIds.length} records from different source files fall within ${settings.windowSeconds} s of each other${spanMs !== null ? ` (first to last: ${formatDuration(spanMs)})` : ""} but share no identifier. Closeness in time alone is a lead to review, not evidence of a relationship.`;
      } else {
        explanation = `These records share ${fieldText}, but at least one has no resolved timestamp, so the time-proximity rule could not be evaluated. Resolve the timestamp to let the records be compared in time.`;
      }

      return {
        id: `CG-${String(index + 1).padStart(3, "0")}`,
        classification: draft.classification,
        eventIds: draft.eventIds,
        matchingFields,
        rules,
        spanMs,
        links: draft.links,
        sourceFiles,
        explanation,
      };
    });

  const grouped = new Set(groups.flatMap((g) => g.eventIds));
  return {
    groups,
    unrelated: eligible.filter((r) => !grouped.has(r.id)).map((r) => r.id),
    excludedDuplicates: records.filter((r) => r.duplicateOf).map((r) => r.id),
    evaluated: eligible.length,
    windowSeconds: settings.windowSeconds,
  };
}

export function groupsByEvent(result: CorrelationResult): Map<string, CorrelationGroup[]> {
  const map = new Map<string, CorrelationGroup[]>();
  for (const group of result.groups) {
    for (const id of group.eventIds) {
      const list = map.get(id) ?? [];
      list.push(group);
      map.set(id, list);
    }
  }
  return map;
}
