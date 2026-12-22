import { useEffect, useState } from "react";
// Vite's ?worker suffix provides the default export
// oxlint-disable-next-line import/default
import DiffWorker from "@/worker/worker?worker";
import { DiffClient } from "@/lib/diff-client";

export function useDiffClient() {
  const [client] = useState(() => new DiffClient(() => new DiffWorker()));

  useEffect(() => {
    client.start();
    return () => client.stop();
  }, [client]);

  return client;
}
