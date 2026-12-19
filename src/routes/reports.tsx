import { createFileRoute } from "@tanstack/react-router";
import { Download, FileJson, FileSpreadsheet, Printer } from "lucide-react";
import { useMemo, useRef } from "react";
import { toast } from "sonner";

import { useChronos } from "@/components/chronos/store";
import {
  LoadingState,
  NeedInvestigation,
  NeedRecords,
  PageHeader,
  Panel,
} from "@/components/chronos/ui";
import { Button } from "@/components/ui/button";
import { LIMITATIONS, downloadText, normalizedJson, reportHtml, slug, timelineCsv } from "@/lib/chronos/export";

export const Route = createFileRoute("/reports")({
  head: () => ({
    meta: [
      { title: "Reports · CHRONOS" },
      {
        name: "description",
        content:
          "Download the event timeline as CSV, normalized records as JSON, or print a full investigation report.",
      },
      { property: "og:title", content: "Reports · CHRONOS" },
      {
        property: "og:description",
        content: "Export a traceable timeline, correlation groups and analysis limitations.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Reports,
});

function Reports() {
  const { hydrated, active, correlation } = useChronos();
  const frame = useRef<HTMLIFrameElement>(null);
  const html = useMemo(
    () => (active ? reportHtml(active, correlation, new Date().toISOString()) : ""),
    [active, correlation],
  );

  if (!hydrated) return <LoadingState />;
  const header = (
    <PageHeader
      title="Reports"
      description="Exports are generated in this browser from the active investigation's current records and correlation settings."
    />
  );
  if (!active) return <>{header}<NeedInvestigation what="generate reports" /></>;
  if (active.records.length === 0) return <>{header}<NeedRecords what="generate reports" /></>;

  const base = `chronos-${slug(active.referenceId || active.title)}`;
  const exports = [
    {
      icon: FileSpreadsheet,
      title: "CSV event timeline",
      text: "One row per record in chronological order, with original and normalized timestamps, source references and correlation group IDs.",
      label: "Download CSV",
      run: () => {
        downloadText(`${base}-timeline.csv`, timelineCsv(active, correlation), "text/csv");
        toast.success("CSV timeline downloaded.");
      },
    },
    {
      icon: FileJson,
      title: "JSON normalized records",
      text: "Investigation details, files, every record with its untouched raw data, correlation groups and limitations.",
      label: "Download JSON",
      run: () => {
        downloadText(
          `${base}-records.json`,
          normalizedJson(active, correlation, new Date().toISOString()),
          "application/json",
        );
        toast.success("JSON records downloaded.");
      },
    },
    {
      icon: Printer,
      title: "Printable investigation report",
      text: "The report previewed below. Print it or save it as PDF from the print dialog, or download it as a web page.",
      label: "Print report",
      run: () => {
        const view = frame.current?.contentWindow;
        if (view) {
          view.focus();
          view.print();
        } else {
          toast.error("The report preview is not ready yet.");
        }
      },
    },
  ];

  return (
    <>
      {header}
      <div className="grid gap-3 md:grid-cols-3">
        {exports.map((item) => (
          <div key={item.title} className="flex flex-col rounded-lg border border-border bg-card p-4">
            <item.icon className="size-5 text-primary" aria-hidden />
            <h2 className="mt-3 text-sm font-semibold">{item.title}</h2>
            <p className="mt-1 flex-1 text-xs text-muted-foreground">{item.text}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button onClick={item.run}>
                {item.icon === Printer ? <Printer aria-hidden /> : <Download aria-hidden />}
                {item.label}
              </Button>
              {item.icon === Printer ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    downloadText(`${base}-report.html`, html, "text/html");
                    toast.success("Report downloaded as a web page.");
                  }}
                >
                  <Download aria-hidden />
                  Download report
                </Button>
              ) : null}
            </div>
          </div>
        ))}
      </div>

      <Panel className="mt-5" title="Report preview" description="Exactly what is printed or downloaded.">
        <iframe
          ref={frame}
          title="Investigation report preview"
          srcDoc={html}
          className="h-[70dvh] w-full rounded-md border border-border bg-foreground"
        />
      </Panel>

      <Panel className="mt-5" title="Analysis limitations included in every export">
        <ul className="grid list-disc gap-1.5 pl-5 text-sm text-muted-foreground">
          {LIMITATIONS.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Panel>
    </>
  );
}
