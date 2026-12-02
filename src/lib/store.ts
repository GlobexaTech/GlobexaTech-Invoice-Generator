import { useEffect, useState } from "react";

const PREFIX = "micro-app-factory:v1:";

export function readStore<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function usePersistentState<T>(key: string, initial: T | (() => T)) {
  const [state, setState] = useState<T>(() => {
    const stored = readStore<T>(key);
    if (stored !== null) return stored;
    return typeof initial === "function" ? (initial as () => T)() : initial;
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(PREFIX + key, JSON.stringify(state));
    } catch {
      /* storage may be full or blocked — the app still works in memory */
    }
  }, [key, state]);

  return [state, setState] as const;
}
