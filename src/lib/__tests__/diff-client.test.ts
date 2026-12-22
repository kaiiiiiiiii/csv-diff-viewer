import { DiffClient } from "../diff-client";
import type { WorkerRequest, WorkerResponse } from "@/worker/protocol";

class FakeWorker {
  requests: Array<WorkerRequest> = [];
  terminated = false;
  onmessage: ((event: { data: WorkerResponse }) => void) | null = null;
  onerror: ((event: { message: string }) => void) | null = null;
  onmessageerror: (() => void) | null = null;
  postMessage(request: WorkerRequest) {
    this.requests.push(request);
  }
  terminate() {
    this.terminated = true;
  }
  reply(data: WorkerResponse) {
    this.onmessage?.({ data });
  }
}

function setup() {
  const workers: Array<FakeWorker> = [];
  const client = new DiffClient(() => {
    workers.push(new FakeWorker());
    // Only the members DiffClient touches are implemented
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    return workers[workers.length - 1] as unknown as Worker;
  });
  const inspect = () =>
    client.call("inspect", { source: "a", target: "a", hasHeaders: true });
  return { client, workers, inspect };
}

describe("DiffClient", () => {
  it("routes progress and results to their request", async () => {
    const { client, workers } = setup();
    const progress = vi.fn();
    const first = client.call(
      "inspect",
      { source: "a", target: "a", hasHeaders: true },
      progress,
    );
    const second = client.call("inspect", {
      source: "b",
      target: "b",
      hasHeaders: true,
    });
    const [a, b] = workers[0].requests;

    workers[0].reply({ type: "progress", id: a.id, percent: 5, message: "x" });
    workers[0].reply({ type: "done", id: b.id, value: ["second"] });
    workers[0].reply({ type: "done", id: a.id, value: ["first"] });

    await expect(first).resolves.toEqual(["first"]);
    await expect(second).resolves.toEqual(["second"]);
    expect(progress).toHaveBeenCalledWith(5, "x");
    expect(workers).toHaveLength(1);
  });

  it("keeps the worker after an ordinary error", async () => {
    const { workers, inspect } = setup();
    const call = inspect();
    workers[0].reply({
      type: "error",
      id: workers[0].requests[0].id,
      message: "bad csv",
      fatal: false,
    });
    await expect(call).rejects.toThrow("bad csv");
    expect(workers[0].terminated).toBe(false);
  });

  it("replaces the worker after a fatal error", async () => {
    const { workers, inspect } = setup();
    const first = inspect();
    const second = inspect();
    workers[0].reply({
      type: "error",
      id: workers[0].requests[0].id,
      message: "unreachable",
      fatal: true,
    });
    await expect(first).rejects.toThrow("unreachable");
    await expect(second).rejects.toThrow("unreachable");
    expect(workers[0].terminated).toBe(true);

    void inspect();
    expect(workers).toHaveLength(2);
  });

  it("fails pending requests when the worker crashes or is stopped", async () => {
    const { client, workers, inspect } = setup();
    const crashed = inspect();
    workers[0].onerror?.({ message: "boom" });
    await expect(crashed).rejects.toThrow("Worker crashed: boom");

    const stopped = inspect();
    client.stop();
    await expect(stopped).rejects.toThrow("Worker stopped");
  });
});
