import init, {
  compare_csv,
  initThreadPool,
  init_panic_hook,
  inspect_columns,
} from "../../src-wasm/pkg/csv_diff_wasm.js";
import { decodeDiff } from "../lib/diff";
import type { WorkerRequest, WorkerResponse } from "./protocol";

const PROGRESS_INTERVAL_MS = 50;

const post = (message: WorkerResponse) => self.postMessage(message);

async function start() {
  const { memory } = await init();
  init_panic_hook();

  // Threads need SharedArrayBuffer to be transferable, which requires
  // cross-origin isolation. Without it rayon runs on this thread alone.
  let threads = 1;
  if (self.crossOriginIsolated) {
    try {
      await initThreadPool(navigator.hardwareConcurrency);
      threads = navigator.hardwareConcurrency;
    } catch (error) {
      console.warn("Could not start the WASM thread pool", error);
    }
  }
  post({ type: "ready", threads });
  return memory;
}

const ready = start();

function run(request: WorkerRequest, memory: WebAssembly.Memory) {
  if (request.type === "inspect") {
    return inspect_columns(request.source, request.target, request.hasHeaders);
  }

  const startedAt = performance.now();
  let lastReport = -Infinity;
  const bytes = compare_csv(
    request.source,
    request.target,
    request.options,
    (percent: number, message: string) => {
      const now = performance.now();
      if (now - lastReport < PROGRESS_INTERVAL_MS) return;
      lastReport = now;
      post({ type: "progress", id: request.id, percent, message });
    },
  );
  const result = decodeDiff(bytes);
  return {
    result,
    durationMs: performance.now() - startedAt,
    wasmMemoryBytes: memory.buffer.byteLength,
  };
}

self.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  let started = false;
  try {
    const memory = await ready;
    started = true;
    post({ type: "done", id: data.id, value: run(data, memory) });
  } catch (error) {
    post({
      type: "error",
      id: data.id,
      message: error instanceof Error ? error.message : String(error),
      // A trap (panic, out of memory) leaves the instance in an unknown state
      fatal: !started || error instanceof WebAssembly.RuntimeError,
    });
  }
};
