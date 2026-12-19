import { createFileRoute } from "@tanstack/react-router";
import { FolderOpen, ShieldAlert, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { useChronos } from "@/components/chronos/store";
import {
  DemoButton,
  EmptyState,
  LoadingState,
  NewInvestigationButton,
  PageHeader,
} from "@/components/chronos/ui";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { formatLocal } from "@/lib/chronos/timestamp";
import type { Investigation } from "@/lib/chronos/types";

export const Route = createFileRoute("/investigations")({
  head: () => ({
    meta: [
      { title: "Investigations · CHRONOS" },
      {
        name: "description",
        content: "Create, switch between and delete CHRONOS investigations stored in this browser.",
      },
      { property: "og:title", content: "Investigations · CHRONOS" },
      {
        property: "og:description",
        content: "Manage timeline reconstruction cases: title, description and reference ID.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Investigations,
});

function Investigations() {
  const { hydrated, investigations, active, setActive, remove } = useChronos();
  const [pending, setPending] = useState<Investigation | null>(null);
  if (!hydrated) return <LoadingState />;

  return (
    <>
      <PageHeader
        title="Investigations"
        description="Each investigation keeps its own files, records and correlation settings."
        actions={
          <>
            <NewInvestigationButton />
            <DemoButton />
          </>
        }
      />

      <div className="mb-5 grid grid-cols-[auto_minmax(0,1fr)] gap-3 rounded-lg border border-warning/40 bg-warning/5 p-4">
        <ShieldAlert className="mt-0.5 size-5 text-warning" aria-hidden />
        <p className="text-sm text-muted-foreground">
          <span className="font-semibold text-warning">Not a secure evidence vault.</span>{" "}
          Investigations are saved in this browser's local storage. Anyone with access to this
          browser profile can read or change them, clearing site data deletes them, and nothing is
          encrypted, hashed or sealed. Keep your original files in your own evidence store.
        </p>
      </div>

      {investigations.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          title="No investigations yet"
          text="Create your first investigation, or load the fictional demo to see the full workflow."
        >
          <NewInvestigationButton />
          <DemoButton />
        </EmptyState>
      ) : (
        <ul className="grid gap-3">
          {investigations.map((investigation) => {
            const isActive = investigation.id === active?.id;
            return (
              <li
                key={investigation.id}
                className={`rounded-lg border bg-card p-4 ${isActive ? "border-primary/60" : "border-border"}`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold break-words">{investigation.title}</h2>
                      {isActive ? (
                        <span className="rounded border border-primary/40 bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-primary">
                          Active
                        </span>
                      ) : null}
                      {investigation.isDemo ? (
                        <span className="rounded border border-warning/40 bg-warning/10 px-1.5 py-0.5 text-[11px] font-medium text-warning">
                          Fictional demo
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 font-mono text-xs text-muted-foreground">
                      {investigation.referenceId || "No reference ID"}
                    </p>
                    {investigation.description ? (
                      <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
                        {investigation.description}
                      </p>
                    ) : null}
                    <p className="mt-3 text-xs text-muted-foreground">
                      {investigation.files.filter((f) => f.status === "imported").length} files ·{" "}
                      {investigation.records.length} events · created{" "}
                      {formatLocal(investigation.createdAt)} · last changed{" "}
                      {formatLocal(investigation.updatedAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button
                      variant={isActive ? "secondary" : "default"}
                      disabled={isActive}
                      onClick={() => {
                        setActive(investigation.id);
                        toast.success(`Switched to "${investigation.title}".`);
                      }}
                    >
                      {isActive ? "Current" : "Switch to this"}
                    </Button>
                    <Button
                      variant="outline"
                      aria-label={`Delete ${investigation.title}`}
                      onClick={() => setPending(investigation)}
                    >
                      <Trash2 aria-hidden />
                      Delete
                    </Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <AlertDialog open={pending !== null} onOpenChange={(open) => (open ? undefined : setPending(null))}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this investigation?</AlertDialogTitle>
            <AlertDialogDescription>
              "{pending?.title}" and its {pending?.records.length ?? 0} imported records will be
              removed from this browser. This cannot be undone. Your original files are not
              affected.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep investigation</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (pending) {
                  remove(pending.id);
                  toast.success(`"${pending.title}" deleted.`);
                }
                setPending(null);
              }}
            >
              Delete investigation
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
