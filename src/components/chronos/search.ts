/** Reads string search params, dropping empty ones. The router parses bare numbers, so those are turned back into text. */
export function readSearch<K extends string>(
  search: Record<string, unknown>,
  keys: readonly K[],
): Partial<Record<K, string>> {
  const out: Partial<Record<K, string>> = {};
  for (const key of keys) {
    const value = search[key];
    if (typeof value === "string" && value !== "") out[key] = value;
    else if (typeof value === "number") out[key] = String(value);
  }
  return out;
}

/** Applies a patch to search params; an empty string removes the key. */
export function patchSearch<T extends Partial<Record<string, string>>>(
  prev: T,
  patch: Partial<Record<keyof T & string, string>>,
): T {
  const next: Record<string, string> = {};
  for (const [key, value] of Object.entries({ ...prev, ...patch })) {
    if (typeof value === "string" && value !== "") next[key] = value;
  }
  return next as T;
}
