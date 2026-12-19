import { createFileRoute } from "@tanstack/react-router";

import { Logo } from "@/components/chronos/AppShell";
import { PageHeader, Panel } from "@/components/chronos/ui";
import { CLASSIFICATION_LABEL, RULES } from "@/lib/chronos/correlate";
import { LIMITATIONS } from "@/lib/chronos/export";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About CHRONOS · Digital Forensic Timeline Intelligence" },
      {
        name: "description",
        content:
          "How CHRONOS imports logs, normalizes timestamps, correlates events and what its limits are. A prototype for fictional and authorized data.",
      },
      { property: "og:title", content: "About CHRONOS" },
      {
        property: "og:description",
        content: "Method, rules and limitations of the CHRONOS timeline reconstruction prototype.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: About,
});

const STEPS = [
  ["Import", "CSV and JSON files are read with the browser's File API and parsed on this device. Every record keeps its original ID, original timestamp text, source file, row and full raw data."],
  ["Normalize", "Each timestamp is parsed by fixed rules and converted to UTC. The original value is stored beside the normalized one and is never rewritten."],
  ["Correlate", "Records are compared by device, account, IP address, shared reference and a time window you set. Each group lists the rules that produced it."],
  ["Reconstruct", "Events with a resolved time are ordered into one timeline. Records that cannot be placed honestly are shown separately."],
  ["Trace", "Every timeline event and correlation links back to the original record in Evidence Records."],
  ["Export", "Download the timeline as CSV, the normalized records as JSON, or print an investigation report."],
] as const;

function About() {
  return (
    <>
      <PageHeader
        title="About CHRONOS"
        description="Every event has a time. Every timeline has a story."
      />

      <Panel className="border-warning/40">
        <Logo />
        <p className="mt-4 text-sm text-muted-foreground">
          CHRONOS imports scattered digital activity logs, normalizes their timestamps, correlates
          events and reconstructs an interactive chronological timeline with traceability to the
          original records. It is built for digital forensic analysts, cybersecurity investigators,
          incident response teams and security researchers.
        </p>
        <p className="mt-3 rounded-md border border-warning/40 bg-warning/5 p-3 text-sm">
          <span className="font-semibold text-warning">Prototype.</span> Built for HACKDAY 2.0
          (FOR02 · Digital Crime Timeline Reconstructor). Use it only with fictional data or data
          you are authorized to handle. It is not a certified forensic tool and gives no
          chain-of-custody guarantee.
        </p>
      </Panel>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Panel title="How it works">
          <ol className="grid gap-3">
            {STEPS.map(([title, text], index) => (
              <li key={title} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
                <span className="flex size-7 items-center justify-center rounded-full bg-primary/10 font-mono text-xs font-semibold text-primary">
                  {index + 1}
                </span>
                <span className="text-sm text-muted-foreground">
                  <span className="font-medium text-foreground">{title}.</span> {text}
                </span>
              </li>
            ))}
          </ol>
        </Panel>

        <Panel title="Privacy">
          <ul className="grid list-disc gap-2 pl-5 text-sm text-muted-foreground">
            <li>Files you import are processed entirely in this browser. They are not sent to any server.</li>
            <li>There are no accounts and no sign-in.</li>
            <li>Investigations are saved in this browser's local storage so they survive a refresh.</li>
            <li>Local storage is not encrypted and is not a secure forensic evidence vault. Keep originals in your own evidence store.</li>
          </ul>
        </Panel>

        <Panel title="Timestamp normalization rules">
          <ul className="grid gap-2 text-sm text-muted-foreground">
            <li><span className="font-medium text-foreground">Normalized:</span> ISO 8601 with Z or an offset, values marked UTC or GMT, RFC 2822 and named-month dates with an offset, and Unix epochs in seconds or milliseconds.</li>
            <li><span className="font-medium text-foreground">Uncertain:</span> a time with no timezone, a timezone abbreviation such as IST or EST that can mean more than one zone, a date with no time, and numeric dates such as 03/04/2026 where day and month cannot be told apart.</li>
            <li><span className="font-medium text-foreground">Invalid:</span> text that matches no supported format, or impossible values such as 30 February or hour 25.</li>
            <li><span className="font-medium text-foreground">Missing:</span> no timestamp field, or an empty one.</li>
            <li>CHRONOS never assumes a timezone. A reviewer can assign a UTC offset or date order on the record; it is then shown as reviewer-assigned.</li>
          </ul>
        </Panel>

        <Panel title="Correlation rules">
          <ul className="grid gap-1 font-mono text-xs text-foreground">
            {Object.values(RULES).map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
          <dl className="mt-4 grid gap-2 text-sm text-muted-foreground">
            <div><dt className="font-medium text-foreground">{CLASSIFICATION_LABEL.strong}</dt><dd>Records share an identifier and are inside the time window of one another.</dd></div>
            <div><dt className="font-medium text-foreground">{CLASSIFICATION_LABEL.temporal}</dt><dd>Records from different files are inside the window but share no identifier.</dd></div>
            <div><dt className="font-medium text-foreground">{CLASSIFICATION_LABEL.insufficient}</dt><dd>Records share an identifier but at least one has no resolved time, so time could not be compared.</dd></div>
            <div><dt className="font-medium text-foreground">{CLASSIFICATION_LABEL.none}</dt><dd>No enabled rule matched the record.</dd></div>
          </dl>
        </Panel>
      </div>

      <Panel className="mt-5" title="Limitations">
        <ul className="grid list-disc gap-1.5 pl-5 text-sm text-muted-foreground">
          {LIMITATIONS.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Panel>
    </>
  );
}
