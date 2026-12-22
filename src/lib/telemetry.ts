// What the performance dashboard shows: a bounded log and the latest figures.

export interface LogEntry {
  id: number;
  time: number;
  level: "info" | "error";
  message: string;
}

export interface Telemetry {
  /** Null until the worker is ready */
  threads: number | null;
  lastCompare: { durationMs: number; wasmMemoryBytes: number } | null;
  entries: Array<LogEntry>;
}

const MAX_ENTRIES = 100;

let snapshot: Telemetry = { threads: null, lastCompare: null, entries: [] };
let nextId = 0;
const listeners = new Set<() => void>();

function publish(next: Partial<Telemetry>) {
  snapshot = { ...snapshot, ...next };
  listeners.forEach((listener) => listener());
}

export const telemetry = {
  get: () => snapshot,
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  log: (message: string, level: LogEntry["level"] = "info") => {
    const entry = { id: nextId++, time: Date.now(), level, message };
    publish({ entries: [entry, ...snapshot.entries].slice(0, MAX_ENTRIES) });
  },
  set: (
    figures: Partial<Pick<Telemetry, "threads" | "lastCompare" | "entries">>,
  ) => publish(figures),
};
