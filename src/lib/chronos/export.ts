import {
  CLASSIFICATION_LABEL,
  FIELD_LABEL,
  groupsByEvent,
  type CorrelationResult,
} from "./correlate";
import { compareByTime, computeMetrics } from "./engine";
import { formatDuration, formatLocal, formatOffset, formatUtc, localZoneName } from "./timestamp";
import type { EvidenceRecord, Investigation } from "./types";

export const LIMITATIONS = [
  "CHRONOS is a prototype for fictional and authorized data. It is not a certified forensic tool and provides no chain-of-custody guarantee.",
  "Records are held in this browser's local storage, which is not a secure evidence vault. Files are not hashed or sealed.",
  "Timestamps are only as accurate as the clocks of the systems that wrote them. Clock drift and tampering are not detected.",
  "Timestamps without a timezone, date-only values and ambiguous day/month dates are not placed on the timeline unless a reviewer assigns the missing information. Reviewer-assigned values are marked as such.",
  "Correlation is rule-based: shared identifiers and time proximity. It shows that records may be related. It does not identify an actor and does not prove that one event caused another.",
  "Severity labels come from the source's own severity column or from event-type keywords. They are a triage aid, not a finding.",
];

const csvCell = (value: string) => (/[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

function ordered(records: EvidenceRecord[]): EvidenceRecord[] {
  const timed = records.filter((r) => r.parsedUtc && !r.duplicateOf).sort(compareByTime);
  const rest = records.filter((r) => !r.parsedUtc || r.duplicateOf);
  return [...timed, ...rest];
}

export function timelineCsv(investigation: Investigation, correlation: CorrelationResult): string {
  const byEvent = groupsByEvent(correlation);
  const header = [
    "sequence",
    "record_id",
    "original_record_id",
    "source_file",
    "source_row",
    "original_timestamp",
    "normalized_utc",
    "timestamp_status",
    "timestamp_resolved_by",
    "timestamp_format",
    "timestamp_note",
    "event_type",
    "category",
    "severity",
    "device_id",
    "account_id",
    "ip_addresses",
    "reference",
    "description",
    "duplicate_of",
    "correlation_groups",
  ];
  const lines = [header.join(",")];
  ordered(investigation.records).forEach((r, index) => {
    lines.push(
      [
        r.parsedUtc && !r.duplicateOf ? String(index + 1) : "",
        r.id,
        r.originalId,
        r.sourceFile,
        String(r.rowNumber),
        r.originalTimestamp ?? "",
        r.parsedUtc ?? "",
        r.status,
        r.resolvedBy ?? "",
        r.timestampFormat,
        r.timestampNote,
        r.eventType,
        r.category,
        r.severity,
        r.deviceId ?? "",
        r.accountId ?? "",
        r.ipAddresses.join(" "),
        r.reference ?? "",
        r.description,
        r.duplicateOf ?? "",
        (byEvent.get(r.id) ?? []).map((g) => g.id).join(" "),
      ]
        .map(csvCell)
        .join(","),
    );
  });
  return `${lines.join("\r\n")}\r\n`;
}

export function normalizedJson(
  investigation: Investigation,
  correlation: CorrelationResult,
  generatedAt: string,
): string {
  return JSON.stringify(
    {
      tool: "CHRONOS (prototype)",
      generatedAt,
      notice: LIMITATIONS[0],
      investigation: {
        id: investigation.id,
        title: investigation.title,
        description: investigation.description,
        referenceId: investigation.referenceId,
        createdAt: investigation.createdAt,
        isDemo: investigation.isDemo,
      },
      files: investigation.files,
      correlationSettings: investigation.settings,
      records: ordered(investigation.records),
      correlationGroups: correlation.groups,
      recordsWithNoDetectedRelationship: correlation.unrelated,
      limitations: LIMITATIONS,
    },
    null,
    2,
  );
}

const esc = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export function reportHtml(
  investigation: Investigation,
  correlation: CorrelationResult,
  generatedAt: string,
): string {
  const metrics = computeMetrics(investigation);
  const records = investigation.records;
  const timed = records.filter((r) => r.parsedUtc && !r.duplicateOf).sort(compareByTime);
  const unresolved = records.filter((r) => !r.parsedUtc);
  const duplicates = records.filter((r) => r.duplicateOf);
  const reviewer = records.filter((r) => r.resolvedBy === "reviewer");
  const zone = localZoneName();

  const fileRows = investigation.files
    .map(
      (f) =>
        `<tr><td>${esc(f.name)}${f.isDemo ? " <em>(fictional demo)</em>" : ""}</td><td>${f.format.toUpperCase()}</td><td>${f.status === "imported" ? "Imported" : `Rejected: ${esc(f.rejectionReason ?? "")}`}</td><td>${f.recordCount}</td><td>${esc(formatUtc(f.importedAt))}</td></tr>`,
    )
    .join("");

  const timelineRows = timed
    .map(
      (r, i) =>
        `<tr><td>${i + 1}</td><td class="mono">${esc(formatUtc(r.parsedUtc))}${r.resolvedBy === "reviewer" ? "<br><em>reviewer-assigned</em>" : ""}</td><td class="mono">${esc(r.originalTimestamp ?? "")}</td><td>${esc(r.eventType)}</td><td>${esc(r.description)}</td><td class="mono">${esc(r.id)}<br>${esc(r.originalId)}<br>${esc(r.sourceFile)} · row ${r.rowNumber}</td></tr>`,
    )
    .join("");

  const warningRows = [...unresolved, ...reviewer]
    .map(
      (r) =>
        `<tr><td class="mono">${esc(r.id)}<br>${esc(r.originalId)}</td><td>${esc(r.sourceFile)} · row ${r.rowNumber}</td><td class="mono">${r.originalTimestamp ? esc(r.originalTimestamp) : "<em>none</em>"}</td><td>${r.resolvedBy === "reviewer" ? `Reviewer-assigned${r.manual?.offsetMinutes != null ? ` ${formatOffset(r.manual.offsetMinutes)}` : ""}${r.manual?.dayOrder ? ` · ${r.manual.dayOrder}` : ""}` : esc(r.status)}</td><td>${esc(r.timestampNote)}</td></tr>`,
    )
    .join("");

  const groupBlocks = correlation.groups
    .map(
      (g) => `<div class="group"><h3>${esc(g.id)} · ${esc(CLASSIFICATION_LABEL[g.classification])}</h3>
<p>${esc(g.explanation)}</p>
<table><tbody>
<tr><th>Related records</th><td class="mono">${g.eventIds.map(esc).join(", ")}</td></tr>
<tr><th>Matching fields</th><td>${g.matchingFields.length ? g.matchingFields.map((f) => `${FIELD_LABEL[f.field]}: <span class="mono">${esc(f.value)}</span> (${f.eventIds.length} records)`).join("<br>") : "None"}</td></tr>
<tr><th>Rules applied</th><td>${g.rules.map(esc).join("<br>")}</td></tr>
<tr><th>Time difference</th><td>${g.spanMs === null ? "Not evaluable" : `${formatDuration(g.spanMs)} between first and last record`}</td></tr>
<tr><th>Source files</th><td>${g.sourceFiles.map(esc).join(", ")}</td></tr>
</tbody></table></div>`,
    )
    .join("");

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>CHRONOS report · ${esc(investigation.title)}</title>
<style>
*{box-sizing:border-box}body{font-family:"IBM Plex Sans",-apple-system,"Segoe UI",Arial,sans-serif;color:#111827;background:#fff;margin:0;padding:24px;font-size:12px;line-height:1.45}
h1{font-size:22px;margin:0}h2{font-size:15px;margin:26px 0 8px;padding-bottom:4px;border-bottom:2px solid #0b7c98}h3{font-size:12.5px;margin:0 0 4px}
.sub{color:#4b5563;margin:2px 0 0}.notice{border:1px solid #b45309;background:#fffbeb;padding:8px 10px;margin:14px 0;border-radius:4px}
table{border-collapse:collapse;width:100%;margin:6px 0}th,td{border:1px solid #d1d5db;padding:5px 6px;text-align:left;vertical-align:top;word-break:break-word}
th{background:#f3f4f6;font-weight:600}.mono{font-family:"IBM Plex Mono",ui-monospace,Menlo,Consolas,monospace;font-size:11px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px}.stat{border:1px solid #d1d5db;padding:8px;border-radius:4px}.stat b{display:block;font-size:18px}
.group{border:1px solid #d1d5db;border-radius:4px;padding:10px;margin:8px 0;break-inside:avoid}.group th{width:130px}
ul{padding-left:18px;margin:6px 0}.scroll{overflow-x:auto}
@media print{body{padding:0}h2{break-after:avoid}tr{break-inside:avoid}}
</style></head><body>
<h1>CHRONOS · Investigation report</h1>
<p class="sub">Digital Forensic Timeline Intelligence · generated ${esc(formatUtc(generatedAt))}</p>
<div class="notice"><strong>Prototype output.</strong> For fictional and authorized data only. Not a certified forensic report and not a chain-of-custody record.${investigation.isDemo ? " <strong>This investigation uses fictional demonstration data.</strong>" : ""}</div>

<h2>1. Investigation details</h2>
<table><tbody>
<tr><th style="width:160px">Case title</th><td>${esc(investigation.title)}</td></tr>
<tr><th>Reference ID</th><td class="mono">${esc(investigation.referenceId || "—")}</td></tr>
<tr><th>Description</th><td>${esc(investigation.description || "—")}</td></tr>
<tr><th>Created</th><td>${esc(formatUtc(investigation.createdAt))}</td></tr>
<tr><th>Correlation window</th><td>${investigation.settings.windowSeconds} seconds</td></tr>
</tbody></table>

<h2>2. Summary</h2>
<div class="grid">
<div class="stat"><b>${metrics.importedFiles}</b>Imported files</div>
<div class="stat"><b>${metrics.totalEvents}</b>Total events</div>
<div class="stat"><b>${timed.length}</b>Events on timeline</div>
<div class="stat"><b>${metrics.unresolved}</b>Unresolved timestamps</div>
<div class="stat"><b>${metrics.duplicates}</b>Duplicate records</div>
<div class="stat"><b>${correlation.groups.length}</b>Correlation groups</div>
</div>

<h2>3. Imported files</h2>
<div class="scroll"><table><thead><tr><th>File</th><th>Format</th><th>Status</th><th>Records</th><th>Imported</th></tr></thead><tbody>${fileRows || '<tr><td colspan="5">No files imported.</td></tr>'}</tbody></table></div>

<h2>4. Normalization warnings</h2>
${warningRows ? `<div class="scroll"><table><thead><tr><th>Record</th><th>Source</th><th>Original timestamp</th><th>Status</th><th>Note</th></tr></thead><tbody>${warningRows}</tbody></table></div>` : "<p>Every timestamp was normalized from information in the source.</p>"}
${duplicates.length ? `<p>Exact duplicates kept but left out of the timeline and correlation: <span class="mono">${duplicates.map((d) => `${esc(d.id)} (duplicate of ${esc(d.duplicateOf ?? "")})`).join(", ")}</span>.</p>` : ""}

<h2>5. Chronological timeline (UTC)</h2>
<p class="sub">Browser timezone when generated: ${esc(zone)}. First event in local time: ${esc(formatLocal(timed[0]?.parsedUtc ?? null))}.</p>
${timelineRows ? `<div class="scroll"><table><thead><tr><th>#</th><th>Normalized (UTC)</th><th>Original timestamp</th><th>Event type</th><th>Description</th><th>Original record reference</th></tr></thead><tbody>${timelineRows}</tbody></table></div>` : "<p>No events with a resolved timestamp.</p>"}

<h2>6. Correlation groups</h2>
<p>Groups show records that may be related under the listed rules. They do not identify an actor and do not prove causation.</p>
${groupBlocks || "<p>No correlation groups under the current rules.</p>"}
<p>Records with no detected relationship: <span class="mono">${correlation.unrelated.length ? correlation.unrelated.map(esc).join(", ") : "none"}</span>.</p>

<h2>7. Analysis limitations</h2>
<ul>${LIMITATIONS.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>
</body></html>`;
}

export function downloadText(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function slug(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "investigation"
  );
}
