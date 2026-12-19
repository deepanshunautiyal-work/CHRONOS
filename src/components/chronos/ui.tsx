import { Link } from "@tanstack/react-router";
import {
  CircleDot,
  FileText,
  KeyRound,
  Monitor,
  Network,
  Plus,
  ShieldAlert,
  UserCog,
  type LucideIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CLASSIFICATION_LABEL, type Classification } from "@/lib/chronos/correlate";
import type { Category, EvidenceRecord, Severity } from "@/lib/chronos/types";
import { cn } from "@/lib/utils";

import { useChronos } from "./store";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{title}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function Panel({
  title,
  description,
  action,
  children,
  className,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-lg border border-border bg-card p-4 sm:p-5", className)}>
      {title ? (
        <div className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold tracking-wide">{title}</h2>
            {description ? (
              <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
            ) : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "text-primary",
}: {
  label: string;
  value: number;
  hint?: string;
  icon: LucideIcon;
  tone?: string;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <Icon className={cn("size-4 shrink-0", tone)} aria-hidden />
      </div>
      <p className="mt-2 font-mono text-2xl font-semibold tabular-nums">{value}</p>
      {hint ? <p className="mt-1 truncate text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

const pill = "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap";

export function StatusBadge({ record }: { record: Pick<EvidenceRecord, "status" | "resolvedBy"> }) {
  if (record.status === "normalized" && record.resolvedBy === "reviewer") {
    return <span className={cn(pill, "border-info/40 bg-info/10 text-info")}>Reviewer-assigned</span>;
  }
  const map = {
    normalized: ["Normalized", "border-success/40 bg-success/10 text-success"],
    uncertain: ["Uncertain", "border-warning/40 bg-warning/10 text-warning"],
    invalid: ["Invalid", "border-critical/40 bg-critical/10 text-critical"],
    missing: ["Missing", "border-critical/40 bg-critical/10 text-critical"],
  } as const;
  const [label, tone] = map[record.status];
  return <span className={cn(pill, tone)}>{label}</span>;
}

export function DuplicateBadge() {
  return (
    <span className={cn(pill, "border-border bg-elevated text-muted-foreground")}>Duplicate</span>
  );
}

export const SEVERITY_META: Record<Severity, { label: string; text: string; bar: string }> = {
  critical: { label: "Critical", text: "text-critical", bar: "bg-critical" },
  warning: { label: "Warning", text: "text-warning", bar: "bg-warning" },
  info: { label: "Informational", text: "text-info", bar: "bg-info" },
};

export function SeverityBadge({ severity }: { severity: Severity }) {
  const tone = {
    critical: "border-critical/40 bg-critical/10 text-critical",
    warning: "border-warning/40 bg-warning/10 text-warning",
    info: "border-info/40 bg-info/10 text-info",
  }[severity];
  return <span className={cn(pill, tone)}>{SEVERITY_META[severity].label}</span>;
}

export function ClassificationBadge({ value }: { value: Classification | "none" }) {
  const tone = {
    strong: "border-success/40 bg-success/10 text-success",
    temporal: "border-warning/40 bg-warning/10 text-warning",
    insufficient: "border-info/40 bg-info/10 text-info",
    none: "border-border bg-elevated text-muted-foreground",
  }[value];
  return <span className={cn(pill, tone)}>{CLASSIFICATION_LABEL[value]}</span>;
}

export const CATEGORY_META: Record<Category, { label: string; icon: LucideIcon; tone: string }> = {
  authentication: {
    label: "Authentication",
    icon: KeyRound,
    tone: "border-info/50 bg-info/15 text-info",
  },
  network: { label: "Network", icon: Network, tone: "border-primary/50 bg-primary/15 text-primary" },
  device: { label: "Device", icon: Monitor, tone: "border-success/50 bg-success/15 text-success" },
  file: { label: "File", icon: FileText, tone: "border-warning/50 bg-warning/15 text-warning" },
  account: {
    label: "Account",
    icon: UserCog,
    tone: "border-foreground/40 bg-foreground/10 text-foreground",
  },
  other: {
    label: "Other",
    icon: CircleDot,
    tone: "border-border bg-elevated text-muted-foreground",
  },
};

export function CategoryMarker({ category, className }: { category: Category; className?: string }) {
  const meta = CATEGORY_META[category];
  const Icon = meta.icon;
  return (
    <span
      title={meta.label}
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-full border",
        meta.tone,
        className,
      )}
    >
      <Icon className="size-4" aria-hidden />
      <span className="sr-only">{meta.label}</span>
    </span>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  text,
  children,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-lg border border-dashed border-border bg-card/50 px-4 py-10 text-center">
      <span className="flex size-11 items-center justify-center rounded-full bg-elevated text-primary">
        <Icon className="size-5" aria-hidden />
      </span>
      <h2 className="mt-3 text-base font-semibold">{title}</h2>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">{text}</p>
      {children ? <div className="mt-4 flex flex-wrap justify-center gap-2">{children}</div> : null}
    </div>
  );
}

export function LoadingState() {
  return <p className="py-10 text-center text-sm text-muted-foreground">Loading workspace…</p>;
}

export function DemoButton({ variant = "outline" }: { variant?: "outline" | "default" }) {
  const { loadDemo } = useChronos();
  return (
    <Button
      variant={variant}
      onClick={() => {
        const demo = loadDemo();
        toast.success(`Demo loaded: ${demo.records.length} fictional records from 3 files.`);
      }}
    >
      Load demo investigation
    </Button>
  );
}

export function NewInvestigationButton({ label = "New investigation" }: { label?: string }) {
  const { create } = useChronos();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [referenceId, setReferenceId] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");

  const submit = () => {
    if (title.trim() === "") {
      setError("Enter a case title.");
      return;
    }
    const created = create({ title, description, referenceId });
    toast.success(`Investigation "${created.title}" created and set as active.`);
    setOpen(false);
    setTitle("");
    setReferenceId("");
    setDescription("");
    setError("");
  };

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus aria-hidden />
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Create investigation</DialogTitle>
            <DialogDescription>
              Saved in this browser only. Use fictional or authorized data.
            </DialogDescription>
          </DialogHeader>
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
          >
            <div className="grid gap-1.5">
              <Label htmlFor="case-title">Case title</Label>
              <Input
                id="case-title"
                value={title}
                maxLength={120}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Finance workstation data transfer"
              />
              {error ? <p className="text-xs text-critical">{error}</p> : null}
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="case-ref">Investigation reference ID</Label>
              <Input
                id="case-ref"
                value={referenceId}
                maxLength={60}
                onChange={(e) => setReferenceId(e.target.value)}
                placeholder="IR-2026-014"
                className="font-mono"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="case-description">Case description</Label>
              <Textarea
                id="case-description"
                value={description}
                maxLength={2000}
                rows={4}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Scope, systems involved and what the timeline should establish."
              />
            </div>
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Create investigation</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function NeedInvestigation({ what }: { what: string }) {
  return (
    <EmptyState
      icon={ShieldAlert}
      title="No active investigation"
      text={`Create an investigation or load the fictional demo to ${what}.`}
    >
      <NewInvestigationButton />
      <DemoButton />
    </EmptyState>
  );
}

export function NeedRecords({ what }: { what: string }) {
  return (
    <EmptyState
      icon={FileText}
      title="No records in this investigation yet"
      text={`Import CSV or JSON logs to ${what}.`}
    >
      <Button asChild>
        <Link to="/import">Import logs</Link>
      </Button>
    </EmptyState>
  );
}

export function Field({ label, children, mono }: { label: string; children: ReactNode; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </dt>
      <dd className={cn("mt-0.5 text-sm break-words", mono && "font-mono text-[13px]")}>
        {children}
      </dd>
    </div>
  );
}
