import { DEFAULT_SETTINGS, EMPTY_STATE, type ChronosState } from "./types";

const KEY = "chronos.state.v1";

/** The only module that touches browser storage, so it can later be swapped for a database. */
export function loadState(): ChronosState {
  try {
    const text = window.localStorage.getItem(KEY);
    if (!text) return EMPTY_STATE;
    const parsed = JSON.parse(text) as Partial<ChronosState>;
    if (parsed.version !== 1 || !Array.isArray(parsed.investigations)) return EMPTY_STATE;
    return {
      version: 1,
      activeId: parsed.activeId ?? null,
      investigations: parsed.investigations.map((inv) => ({
        ...inv,
        settings: { ...DEFAULT_SETTINGS, ...inv.settings },
      })),
    };
  } catch {
    return EMPTY_STATE;
  }
}

export function saveState(state: ChronosState): { ok: true } | { ok: false; error: string } {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error && /quota/i.test(`${error.name} ${error.message}`)
          ? "Browser storage is full. The latest change is not saved. Delete an investigation or import smaller files."
          : "Could not write to browser storage. The latest change is not saved.",
    };
  }
}
