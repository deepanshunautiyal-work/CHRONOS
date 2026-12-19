import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { correlate, type CorrelationResult } from "@/lib/chronos/correlate";
import { DEMO_FILES, DEMO_INVESTIGATION } from "@/lib/chronos/demo";
import {
  applyManualResolution,
  computeMetrics,
  createInvestigation,
  importFiles,
  type FileInput,
  type Metrics,
} from "@/lib/chronos/engine";
import { loadState, saveState } from "@/lib/chronos/storage";
import {
  EMPTY_STATE,
  type ChronosState,
  type CorrelationSettings,
  type ImportedFile,
  type Investigation,
  type ManualResolution,
} from "@/lib/chronos/types";

interface Store {
  hydrated: boolean;
  investigations: Investigation[];
  active: Investigation | null;
  correlation: CorrelationResult;
  metrics: Metrics;
  lastImport: ImportedFile[] | null;
  create: (input: { title: string; description: string; referenceId: string }) => Investigation;
  remove: (id: string) => void;
  setActive: (id: string) => void;
  importInputs: (inputs: FileInput[]) => ImportedFile[];
  loadDemo: () => Investigation;
  resolve: (recordIds: string[], manual: ManualResolution | null) => void;
  updateSettings: (patch: Partial<CorrelationSettings>) => void;
}

const ChronosContext = createContext<Store | null>(null);

const makeId = () => crypto.randomUUID().slice(0, 8);
const now = () => new Date().toISOString();

export function ChronosProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ChronosState>(EMPTY_STATE);
  const [hydrated, setHydrated] = useState(false);
  const [lastImport, setLastImport] = useState<ImportedFile[] | null>(null);
  const ref = useRef<ChronosState>(EMPTY_STATE);

  useEffect(() => {
    const loaded = loadState();
    ref.current = loaded;
    setState(loaded);
    setHydrated(true);
  }, []);

  const commit = useCallback((next: ChronosState) => {
    ref.current = next;
    setState(next);
    const saved = saveState(next);
    if (!saved.ok) toast.error(saved.error);
  }, []);

  const replaceInvestigation = useCallback(
    (investigation: Investigation) => {
      const current = ref.current;
      commit({
        ...current,
        investigations: current.investigations.map((i) =>
          i.id === investigation.id ? investigation : i,
        ),
      });
    },
    [commit],
  );

  const getActive = () =>
    ref.current.investigations.find((i) => i.id === ref.current.activeId) ?? null;

  const create = useCallback<Store["create"]>(
    (input) => {
      const investigation = createInvestigation(input, { now: now(), makeId });
      const current = ref.current;
      commit({
        ...current,
        activeId: investigation.id,
        investigations: [investigation, ...current.investigations],
      });
      setLastImport(null);
      return investigation;
    },
    [commit],
  );

  const remove = useCallback<Store["remove"]>(
    (id) => {
      const current = ref.current;
      const investigations = current.investigations.filter((i) => i.id !== id);
      commit({
        ...current,
        investigations,
        activeId: current.activeId === id ? (investigations[0]?.id ?? null) : current.activeId,
      });
      setLastImport(null);
    },
    [commit],
  );

  const setActive = useCallback<Store["setActive"]>(
    (id) => {
      commit({ ...ref.current, activeId: id });
      setLastImport(null);
    },
    [commit],
  );

  const importInputs = useCallback<Store["importInputs"]>(
    (inputs) => {
      const active = getActive();
      if (!active) return [];
      const result = importFiles(active, inputs, { now: now(), makeId });
      replaceInvestigation(result.investigation);
      setLastImport(result.summaries);
      return result.summaries;
    },
    [replaceInvestigation],
  );

  const loadDemo = useCallback<Store["loadDemo"]>(() => {
    const base = createInvestigation({ ...DEMO_INVESTIGATION, isDemo: true }, { now: now(), makeId });
    const result = importFiles(base, DEMO_FILES, { now: now(), makeId, isDemo: true });
    const current = ref.current;
    commit({
      ...current,
      activeId: result.investigation.id,
      investigations: [result.investigation, ...current.investigations],
    });
    setLastImport(result.summaries);
    return result.investigation;
  }, [commit]);

  const resolve = useCallback<Store["resolve"]>(
    (recordIds, manual) => {
      const active = getActive();
      if (!active) return;
      const ids = new Set(recordIds);
      replaceInvestigation({
        ...active,
        updatedAt: now(),
        records: active.records.map((r) => (ids.has(r.id) ? applyManualResolution(r, manual) : r)),
      });
    },
    [replaceInvestigation],
  );

  const updateSettings = useCallback<Store["updateSettings"]>(
    (patch) => {
      const active = getActive();
      if (!active) return;
      replaceInvestigation({ ...active, settings: { ...active.settings, ...patch } });
    },
    [replaceInvestigation],
  );

  const active = state.investigations.find((i) => i.id === state.activeId) ?? null;
  const records = active?.records;
  const settings = active?.settings;
  const correlation = useMemo<CorrelationResult>(
    () =>
      records && settings
        ? correlate(records, settings)
        : { groups: [], unrelated: [], excludedDuplicates: [], evaluated: 0, windowSeconds: 300 },
    [records, settings],
  );
  const metrics = useMemo(() => computeMetrics(active), [active]);

  const value: Store = {
    hydrated,
    investigations: state.investigations,
    active,
    correlation,
    metrics,
    lastImport,
    create,
    remove,
    setActive,
    importInputs,
    loadDemo,
    resolve,
    updateSettings,
  };

  return <ChronosContext.Provider value={value}>{children}</ChronosContext.Provider>;
}

export function useChronos(): Store {
  const store = useContext(ChronosContext);
  if (!store) throw new Error("useChronos must be used inside ChronosProvider");
  return store;
}
