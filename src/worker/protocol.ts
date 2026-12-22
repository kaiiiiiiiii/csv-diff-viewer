import type { DiffColumn, DiffResult } from "@/lib/diff";

export interface CompareOptions {
  mode: "primary-key" | "content-match";
  keyColumns: Array<string>;
  excludedColumns: Array<string>;
  caseSensitive: boolean;
  ignoreWhitespace: boolean;
  ignoreEmptyVsNull: boolean;
  hasHeaders: boolean;
}

export interface CompareOutcome {
  result: DiffResult;
  durationMs: number;
  wasmMemoryBytes: number;
}

/** Each operation with its arguments and what it resolves to */
export interface Operations {
  inspect: {
    args: { source: string; target: string; hasHeaders: boolean };
    value: Array<DiffColumn>;
  };
  compare: {
    args: { source: string; target: string; options: CompareOptions };
    value: CompareOutcome;
  };
}

export type WorkerRequest = {
  [K in keyof Operations]: { id: number; type: K } & Operations[K]["args"];
}[keyof Operations];

export type WorkerResponse =
  | { type: "ready"; threads: number }
  | { type: "progress"; id: number; percent: number; message: string }
  | { type: "done"; id: number; value: unknown }
  /** `fatal`: the WASM instance is unusable and the worker must be replaced */
  | { type: "error"; id: number; message: string; fatal: boolean };
