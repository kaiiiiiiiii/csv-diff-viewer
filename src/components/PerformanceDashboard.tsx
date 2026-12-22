import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { telemetry } from "@/lib/telemetry";
import { cn } from "@/lib/utils";

const VISIBLE_KEY = "perfDashboardActive";

const megabytes = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** Developer panel, toggled with Ctrl/Cmd+Shift+P. */
export function PerformanceDashboard() {
  const [visible, setVisible] = useState(
    () => localStorage.getItem(VISIBLE_KEY) === "true",
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.shiftKey &&
        event.key.toLowerCase() === "p"
      ) {
        event.preventDefault();
        setVisible((previous) => !previous);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    localStorage.setItem(VISIBLE_KEY, String(visible));
  }, [visible]);

  return visible ? <Panel /> : null;
}

function Panel() {
  const { threads, lastCompare, entries } = useSyncExternalStore(
    telemetry.subscribe,
    telemetry.get,
  );

  const figures = [
    ["Threads", threads ?? "starting"],
    ["Cross-origin isolated", window.crossOriginIsolated ? "yes" : "no"],
    [
      "Last comparison",
      lastCompare ? `${lastCompare.durationMs.toFixed(0)} ms` : "none",
    ],
    [
      "WASM memory",
      lastCompare ? megabytes(lastCompare.wasmMemoryBytes) : "unknown",
    ],
  ];

  return (
    <aside
      aria-label="Performance dashboard"
      className="fixed bottom-4 right-4 z-50 w-96 max-h-[70vh] flex flex-col gap-3 rounded-lg border bg-card p-3 text-xs shadow-lg"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Performance</h2>
        <span className="text-muted-foreground">Ctrl+Shift+P to close</span>
      </div>
      <dl className="grid grid-cols-2 gap-2">
        {figures.map(([label, value]) => (
          <div key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">Log</h3>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => telemetry.set({ entries: [] })}
        >
          Clear
        </Button>
      </div>
      <ul className="overflow-y-auto space-y-1 font-mono">
        {entries.map((entry) => (
          <li
            key={entry.id}
            className={cn(entry.level === "error" && "text-destructive")}
          >
            {new Date(entry.time).toLocaleTimeString()} {entry.message}
          </li>
        ))}
      </ul>
    </aside>
  );
}
