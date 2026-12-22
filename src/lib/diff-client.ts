// Promise-based access to the diff worker.

import { telemetry } from "./telemetry";
import type { Operations, WorkerResponse } from "@/worker/protocol";

export type ProgressHandler = (percent: number, message: string) => void;

interface Pending {
  resolve: (value: any) => void;
  reject: (error: Error) => void;
  onProgress?: ProgressHandler;
}

export class DiffClient {
  private worker: Worker | null = null;
  private readonly pending = new Map<number, Pending>();
  private nextId = 0;
  private readonly createWorker: () => Worker;

  constructor(createWorker: () => Worker) {
    this.createWorker = createWorker;
  }

  /** Start the worker ahead of the first request, so WASM is warm */
  start(): Worker {
    if (this.worker) return this.worker;

    const worker = this.createWorker();
    worker.onmessage = ({ data }: MessageEvent<WorkerResponse>) =>
      this.receive(data);
    worker.onerror = (event) =>
      this.stop(`Worker crashed: ${event.message || "unknown error"}`);
    worker.onmessageerror = () =>
      this.stop("A worker message could not be deserialized");
    this.worker = worker;
    return worker;
  }

  /** Terminate the worker and fail everything still waiting on it */
  stop(reason = "Worker stopped"): void {
    if (!this.worker) return;
    this.worker.terminate();
    this.worker = null;
    const pending = [...this.pending.values()];
    this.pending.clear();
    pending.forEach((request) => request.reject(new Error(reason)));
  }

  call<K extends keyof Operations>(
    type: K,
    args: Operations[K]["args"],
    onProgress?: ProgressHandler,
  ): Promise<Operations[K]["value"]> {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      const worker = this.start();
      this.pending.set(id, { resolve, reject, onProgress });
      worker.postMessage({ id, type, ...args });
    });
  }

  private receive(message: WorkerResponse): void {
    if (message.type === "ready") {
      telemetry.set({ threads: message.threads });
      telemetry.log(`Engine ready with ${message.threads} thread(s)`);
      return;
    }

    const request = this.pending.get(message.id);
    if (!request) return;

    if (message.type === "progress") {
      request.onProgress?.(message.percent, message.message);
      return;
    }

    this.pending.delete(message.id);
    if (message.type === "done") {
      request.resolve(message.value);
      return;
    }
    telemetry.log(message.message, "error");
    request.reject(new Error(message.message));
    if (message.fatal) this.stop(message.message);
  }
}
