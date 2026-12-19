import { Link } from "@tanstack/react-router";
import {
  Database,
  FileText,
  FolderOpen,
  History,
  Info,
  LayoutDashboard,
  Link2,
  Menu,
  Upload,
} from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";

import { useChronos } from "./store";

const NAV = [
  { to: "/", label: "Overview", icon: LayoutDashboard },
  { to: "/investigations", label: "Investigations", icon: FolderOpen },
  { to: "/import", label: "Import Logs", icon: Upload },
  { to: "/timeline", label: "Timeline", icon: History },
  { to: "/correlation", label: "Event Correlation", icon: Link2 },
  { to: "/evidence", label: "Evidence Records", icon: Database },
  { to: "/reports", label: "Reports", icon: FileText },
  { to: "/about", label: "About CHRONOS", icon: Info },
] as const;

export function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden>
        <rect width="32" height="32" rx="7" className="fill-elevated" />
        <circle cx="16" cy="16" r="9" className="fill-none stroke-primary" strokeWidth="2" />
        <path d="M16 10.5V16l4 2.5" className="fill-none stroke-primary" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="16" cy="4.5" r="1.6" className="fill-info" />
        <circle cx="27.5" cy="16" r="1.6" className="fill-info" />
      </svg>
      <span className="min-w-0 leading-tight">
        <span className="block text-[15px] font-semibold tracking-[0.18em]">CHRONOS</span>
        <span className="block truncate text-[10px] tracking-wide text-muted-foreground">
          Digital Forensic Timeline Intelligence
        </span>
      </span>
    </span>
  );
}

function CaseSwitcher() {
  const { investigations, active, setActive, hydrated } = useChronos();
  if (!hydrated || investigations.length === 0) {
    return (
      <p className="rounded-md border border-dashed border-sidebar-border px-3 py-2 text-xs text-muted-foreground">
        No investigation yet
      </p>
    );
  }
  return (
    <Select value={active?.id ?? ""} onValueChange={setActive}>
      <SelectTrigger aria-label="Active investigation" className="h-10 w-full bg-background/40">
        <SelectValue placeholder="Select investigation" />
      </SelectTrigger>
      <SelectContent>
        {investigations.map((investigation) => (
          <SelectItem key={investigation.id} value={investigation.id}>
            {investigation.title}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Sections" className="grid gap-0.5">
      {NAV.map((item) => (
        <Link
          key={item.to}
          to={item.to}
          {...(onNavigate ? { onClick: onNavigate } : {})}
          activeOptions={{ exact: true }}
          className="flex min-h-10 items-center gap-3 rounded-md px-3 text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground data-[status=active]:bg-primary/10 data-[status=active]:font-medium data-[status=active]:text-primary"
        >
          <item.icon className="size-4 shrink-0" aria-hidden />
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex h-full flex-col gap-5 p-4">
      <Logo />
      <div>
        <p className="mb-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
          Active investigation
        </p>
        <CaseSwitcher />
      </div>
      <NavList {...(onNavigate ? { onNavigate } : {})} />
      <p className="mt-auto rounded-md border border-warning/30 bg-warning/5 p-3 text-[11px] leading-relaxed text-muted-foreground">
        <span className="font-semibold text-warning">Prototype.</span> For fictional and authorized
        data only. Files are processed in this browser and are not sent anywhere.
      </p>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const { active } = useChronos();

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <aside className="fixed inset-y-0 left-0 hidden w-64 overflow-y-auto border-r border-sidebar-border bg-sidebar lg:block">
        <SidebarBody />
      </aside>

      <header className="sticky top-0 z-30 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b border-sidebar-border bg-sidebar px-3 py-2 lg:hidden">
        <Link to="/" className="min-w-0">
          <Logo />
        </Link>
        <Button variant="outline" size="icon-lg" aria-label="Open menu" onClick={() => setOpen(true)}>
          <Menu aria-hidden />
        </Button>
      </header>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-[18rem] overflow-y-auto border-sidebar-border bg-sidebar p-0">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <SheetDescription className="sr-only">Sections and active investigation</SheetDescription>
          <SidebarBody onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className="lg:pl-64">
        <div className="border-b border-border bg-elevated/40 px-4 py-1.5 text-[11px] text-muted-foreground sm:px-6">
          <span className="font-semibold tracking-wide text-warning">PROTOTYPE</span>
          <span className="mx-1.5">·</span>
          Fictional and authorized data only
          {active ? (
            <>
              <span className="mx-1.5 lg:hidden">·</span>
              <span className="text-foreground lg:hidden">{active.title}</span>
            </>
          ) : null}
        </div>
        <main className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6 sm:py-7">{children}</main>
      </div>
    </div>
  );
}
