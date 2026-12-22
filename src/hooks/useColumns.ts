import { useEffect, useState } from "react";
import type { DiffClient } from "@/lib/diff-client";
import type { DiffColumn } from "@/lib/diff";

/** Enough to hold the header row and to detect the delimiter */
const HEAD_CHARS = 1024 * 1024;

interface Columns {
  columns: Array<DiffColumn>;
  error: string | null;
}

/**
 * The aligned columns of the two files. Null until both are loaded and have
 * been inspected.
 */
export function useColumns(
  client: DiffClient,
  source: string | undefined,
  target: string | undefined,
  hasHeaders: boolean,
): Columns | null {
  const [state, setState] = useState<
    (Columns & { inputs: Array<unknown> }) | null
  >(null);

  useEffect(() => {
    if (source === undefined || target === undefined) return undefined;
    let stale = false;
    const inputs = [source, target, hasHeaders];
    client
      .call("inspect", {
        source: source.slice(0, HEAD_CHARS),
        target: target.slice(0, HEAD_CHARS),
        hasHeaders,
      })
      .then(
        (columns) => !stale && setState({ inputs, columns, error: null }),
        (e: Error) =>
          !stale && setState({ inputs, columns: [], error: e.message }),
      );
    return () => {
      stale = true;
    };
  }, [client, source, target, hasHeaders]);

  const current =
    state?.inputs[0] === source &&
    state?.inputs[1] === target &&
    state?.inputs[2] === hasHeaders;
  return current ? state : null;
}
