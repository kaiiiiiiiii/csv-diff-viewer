import { useState } from "react";
import type { DiffClient } from "@/lib/diff-client";
import type { Operations } from "@/worker/protocol";
import type { DiffResult } from "@/lib/diff";
import { telemetry } from "@/lib/telemetry";
import { errorMessage } from "@/lib/utils";

export type Comparison =
  | { status: "running"; percent: number; message: string }
  | { status: "done"; result: DiffResult }
  | { status: "failed"; error: string };

type Args = Operations["compare"]["args"];

/**
 * Runs comparisons. Only the run belonging to the current `inputs` object is
 * reported, so changing any input or option discards results and progress.
 */
export function useComparison(client: DiffClient, inputs: object) {
  const [run, setRun] = useState<(Comparison & { inputs: object }) | null>(
    null,
  );

  const compare = async (args: Args) => {
    // Ignore updates once a run for newer inputs has been started
    const update = (next: Comparison) =>
      setRun((previous) =>
        previous && previous.inputs !== inputs && next.status !== "running"
          ? previous
          : { ...next, inputs },
      );

    setRun({ status: "running", percent: 0, message: "Starting...", inputs });
    try {
      const outcome = await client.call("compare", args, (percent, message) =>
        setRun((previous) =>
          previous?.inputs === inputs
            ? { status: "running", percent, message, inputs }
            : previous,
        ),
      );
      telemetry.set({ lastCompare: outcome });
      telemetry.log(
        `Compared ${outcome.result.rows.length} rows in ${outcome.durationMs.toFixed(0)} ms`,
      );
      update({ status: "done", result: outcome.result });
    } catch (e) {
      update({ status: "failed", error: errorMessage(e) });
    }
  };

  return { comparison: run?.inputs === inputs ? run : null, compare };
}
