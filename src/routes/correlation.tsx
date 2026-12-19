import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { useChronos } from "@/components/chronos/store";
import {
  ClassificationBadge,
  Field,
  LoadingState,
  NeedInvestigation,
  NeedRecords,
  PageHeader,
  Panel,
} from "@/components/chronos/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { FIELD_LABEL, RULES, type CorrelationGroup } from "@/lib/chronos/correlate";
import { formatDuration, formatUtc } from "@/lib/chronos/timestamp";
import type { CorrelationSettings, EvidenceRecord } from "@/lib/chronos/types";

export const Route = createFileRoute("/correlation")({
  head: () => ({
    meta: [
      { title: "Event Correlation · CHRONOS" },
      {
        name: "description",
        content:
          "Transparent, rule-based correlation of events by shared device, account, IP address, reference and time proximity.",
      },
      { property: "og:title", content: "Event Correlation · CHRONOS" },
      {
        property: "og:description",
        content: "See which rules link which records. Correlation is a lead, not proof of causation.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Correlation,
});

const PRESETS = [
  { label: "1 min", seconds: 60 },
  { label: "5 min", seconds: 300 },
  { label: "15 min", seconds: 900 },
  { label: "1 hour", seconds: 3600 },
];

const TOGGLES: { key: keyof Omit<CorrelationSettings, "windowSeconds">; label: string }[] = [
  { key: "useDevice", label: RULES.device },
  { key: "useAccount", label: RULES.account },
  { key: "useIp", label: RULES.ip },
  { key: "useReference", label: RULES.reference },
  { key: "useTemporal", label: "R5 · Time proximity alone (different source files)" },
];

function RecordChip({ record, id }: { record: EvidenceRecord | undefined; id: string }) {
  return (
    <Link
      to="/evidence"
      search={{ record: id }}
      className="inline-flex min-h-7 items-center gap-1.5 rounded border border-border bg-elevated/60 px-2 font-mono text-xs transition-colors hover:border-primary/60 hover:text-primary"
    >
      {id}
      {record ? <span className="text-muted-foreground">{record.originalId}</span> : null}
    </Link>
  );
}

function GroupCard({ group, byId }: { group: CorrelationGroup; byId: Map<string, EvidenceRecord> }) {
  return (
    <li className="rounded-lg border border-border bg-card p-4" data-testid="correlation-group">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-mono text-sm font-semibold">{group.id}</h3>
        <ClassificationBadge value={group.classification} />
        <span className="text-xs text-muted-foreground">{group.eventIds.length} records</span>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{group.explanation}</p>
      <dl className="mt-3 grid gap-3 md:grid-cols-2">
        <div className="md:col-span-2">
          <Field label="Related event IDs">
            <span className="mt-1 flex flex-wrap gap-1.5">
              {group.eventIds.map((id) => (
                <RecordChip key={id} id={id} record={byId.get(id)} />
              ))}
            </span>
          </Field>
        </div>
        <Field label="Matching fields">
          {group.matchingFields.length ? (
            <span className="grid gap-0.5">
              {group.matchingFields.map((f) => (
                <span key={`${f.field}${f.value}`}>
                  {FIELD_LABEL[f.field]}: <span className="font-mono text-[13px] text-primary">{f.value}</span>{" "}
                  <span className="text-xs text-muted-foreground">({f.eventIds.length} records)</span>
                </span>
              ))}
            </span>
          ) : (
            "None. Linked by time only."
          )}
        </Field>
        <Field label="Rules that produced this group">
          <span className="grid gap-0.5">
            {group.rules.map((rule) => (
              <span key={rule}>{rule}</span>
            ))}
          </span>
        </Field>
        <Field label="Time difference">
          {group.spanMs === null
            ? "Cannot be evaluated: fewer than two resolved timestamps"
            : `${formatDuration(group.spanMs)} between first and last record`}
        </Field>
        <Field label="Source files" mono>
          {group.sourceFiles.join(", ")}
        </Field>
      </dl>
      <details className="mt-3">
        <summary className="cursor-pointer text-xs font-medium text-primary">
          Show the {group.links.length} record pair{group.links.length === 1 ? "" : "s"} behind this group
        </summary>
        <ul className="mt-2 grid gap-1">
          {group.links.map((link) => (
            <li key={`${link.a}${link.b}`} className="rounded bg-elevated/40 px-2 py-1.5 font-mono text-[11px] break-words">
              {link.a} ↔ {link.b} ·{" "}
              {link.shared.length
                ? link.shared.map((s) => `${s.field}=${s.value}`).join(", ")
                : "no shared identifier"}{" "}
              · {link.deltaMs === null ? "Δt not evaluable" : `Δt ${formatDuration(link.deltaMs)}`}
            </li>
          ))}
        </ul>
      </details>
    </li>
  );
}

function Correlation() {
  const { hydrated, active, correlation, updateSettings } = useChronos();
  const windowSeconds = active?.settings.windowSeconds ?? 300;
  const [draft, setDraft] = useState(String(windowSeconds));
  useEffect(() => setDraft(String(windowSeconds)), [windowSeconds, active?.id]);

  if (!hydrated) return <LoadingState />;
  const header = (
    <PageHeader
      title="Event Correlation"
      description="Rule-based grouping of records that share identifiers or fall close together in time. Every group lists the rules that produced it."
    />
  );
  if (!active) return <>{header}<NeedInvestigation what="correlate events" /></>;
  if (active.records.length === 0) return <>{header}<NeedRecords what="correlate events" /></>;

  const byId = new Map(active.records.map((r) => [r.id, r]));
  const count = (c: CorrelationGroup["classification"]) =>
    correlation.groups.filter((g) => g.classification === c).length;
  const applyWindow = (value: string) => {
    const seconds = Math.min(604800, Math.max(0, Math.round(Number(value))));
    if (Number.isFinite(seconds)) updateSettings({ windowSeconds: seconds });
    else setDraft(String(windowSeconds));
  };

  return (
    <>
      {header}

      <div className="mb-5 rounded-lg border border-info/40 bg-info/5 p-4 text-sm text-muted-foreground">
        <span className="font-semibold text-info">Read correlations as leads.</span> A group shows
        that records share a device, account, address or reference, or sit close in time. It does
        not show that the same person acted, and it does not prove that one event caused another.
      </div>

      <Panel title="Correlation rules" description="Changes are applied at once and saved with the investigation.">
        <div className="grid gap-5 lg:grid-cols-2">
          <div>
            <Label htmlFor="window">Time window (seconds)</Label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              <Input
                id="window"
                type="number"
                inputMode="numeric"
                min={0}
                max={604800}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onBlur={() => applyWindow(draft)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") applyWindow(draft);
                }}
                className="h-10 w-32 font-mono"
              />
              <Button variant="outline" className="h-10" onClick={() => applyWindow(draft)}>
                Apply
              </Button>
              {PRESETS.map((preset) => (
                <Button
                  key={preset.seconds}
                  variant={windowSeconds === preset.seconds ? "secondary" : "ghost"}
                  className="h-10"
                  onClick={() => updateSettings({ windowSeconds: preset.seconds })}
                >
                  {preset.label}
                </Button>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Current window: <span className="font-mono text-foreground">{windowSeconds} s</span> (
              {formatDuration(windowSeconds * 1000)}). Two records are compared in time only when
              both have a resolved timestamp.
            </p>
          </div>
          <ul className="grid gap-2.5">
            {TOGGLES.map((toggle) => (
              <li key={toggle.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                <Label htmlFor={toggle.key} className="text-sm font-normal">
                  {toggle.label}
                </Label>
                <Switch
                  id={toggle.key}
                  checked={active.settings[toggle.key]}
                  onCheckedChange={(checked) => updateSettings({ [toggle.key]: checked })}
                />
              </li>
            ))}
          </ul>
        </div>
      </Panel>

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(
          [
            ["strong", count("strong"), "groups: shared identifier inside the window"],
            ["temporal", count("temporal"), "groups: close in time, no shared identifier"],
            ["insufficient", count("insufficient"), "groups: shared identifier, time not comparable"],
            ["none", correlation.unrelated.length, "records matched no rule"],
          ] as const
        ).map(([key, value, hint]) => (
          <div key={key} className="rounded-lg border border-border bg-card p-3">
            <ClassificationBadge value={key} />
            <p className="mt-2 font-mono text-2xl font-semibold">{value}</p>
            <p className="text-[11px] text-muted-foreground">{hint}</p>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {correlation.evaluated} records evaluated
        {correlation.excludedDuplicates.length
          ? ` · ${correlation.excludedDuplicates.length} exact duplicate${correlation.excludedDuplicates.length === 1 ? "" : "s"} not evaluated`
          : ""}
        .
      </p>

      <h2 className="mt-6 mb-3 text-sm font-semibold">Correlation groups ({correlation.groups.length})</h2>
      {correlation.groups.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border py-8 text-center text-sm text-muted-foreground">
          No groups under the current rules and window.
        </p>
      ) : (
        <ul className="grid gap-3">
          {correlation.groups.map((group) => (
            <GroupCard key={group.id} group={group} byId={byId} />
          ))}
        </ul>
      )}

      <Panel
        className="mt-6"
        title={`No detected relationship (${correlation.unrelated.length})`}
        description="Evaluated records that matched no enabled rule. This means no rule fired, not that the records are unrelated in reality."
      >
        {correlation.unrelated.length === 0 ? (
          <p className="text-sm text-muted-foreground">Every evaluated record is in at least one group.</p>
        ) : (
          <ul className="grid gap-2">
            {correlation.unrelated.map((id) => {
              const record = byId.get(id);
              return (
                <li key={id} className="flex flex-wrap items-center gap-2 text-sm">
                  <RecordChip id={id} record={record} />
                  <span className="font-mono text-xs text-muted-foreground">
                    {record?.eventType} · {record?.parsedUtc ? formatUtc(record.parsedUtc) : "no resolved timestamp"}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </>
  );
}
