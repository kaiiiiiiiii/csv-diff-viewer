import { useEffect, useMemo, useRef, useState } from "react";
import { FileSpreadsheet, Loader2 } from "lucide-react";
import type { CsvSource } from "@/components/CsvInput";
import type { CompareOptions } from "@/worker/protocol";
import { ColumnBanner } from "@/components/ColumnBanner";
import { ConfigPanel } from "@/components/ConfigPanel";
import { CsvInput } from "@/components/CsvInput";
import { DiffStats } from "@/components/DiffStats";
import { DiffTable } from "@/components/diff-table/DiffTable";
import { ModeToggle } from "@/components/mode-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useColumns } from "@/hooks/useColumns";
import { useComparison } from "@/hooks/useComparison";
import { useDiffClient } from "@/hooks/useDiffClient";
import { EXAMPLE_SOURCE, EXAMPLE_TARGET } from "@/lib/example";

const DEFAULT_OPTIONS: CompareOptions = {
  mode: "content-match",
  keyColumns: [],
  excludedColumns: [],
  caseSensitive: false,
  ignoreWhitespace: true,
  ignoreEmptyVsNull: true,
  hasHeaders: true,
};

export function App() {
  const client = useDiffClient();
  const [source, setSource] = useState<CsvSource | null>(null);
  const [target, setTarget] = useState<CsvSource | null>(null);
  const [options, setOptions] = useState(DEFAULT_OPTIONS);

  const inspected = useColumns(
    client,
    source?.text,
    target?.text,
    options.hasHeaders,
  );
  const columns = inspected?.columns ?? [];
  const excludeOptions = columns.map((c) => c.name);
  const keyOptions = columns
    .filter((c) => c.status === "both" || c.status === "renamed")
    .map((c) => c.name);

  // Selections can outlive the files they were made for
  const effective: CompareOptions = {
    ...options,
    keyColumns: options.keyColumns.filter((c) => keyOptions.includes(c)),
    excludedColumns: options.excludedColumns.filter((c) =>
      excludeOptions.includes(c),
    ),
  };

  const inputs = useMemo(
    () => ({ source, target, options }),
    [source, target, options],
  );
  const { comparison, compare } = useComparison(client, inputs);
  const running = comparison?.status === "running" ? comparison : null;
  const result = comparison?.status === "done" ? comparison.result : null;
  const error =
    inspected?.error ??
    (comparison?.status === "failed" ? comparison.error : null);

  const resultsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (result) resultsRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [result]);

  const loadExample = () => {
    setSource({ name: "example_source.csv", text: EXAMPLE_SOURCE });
    setTarget({ name: "example_target.csv", text: EXAMPLE_TARGET });
  };

  return (
    <main className="container mx-auto py-8 space-y-8">
      <div className="absolute top-4 right-4 z-30 flex items-center gap-2">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" onClick={loadExample}>
              <FileSpreadsheet className="h-[1.2rem] w-[1.2rem]" />
              <span className="sr-only">Load Example Data</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p>Load Example Data</p>
          </TooltipContent>
        </Tooltip>
        <ModeToggle />
      </div>
      <div className="text-center space-y-2">
        <h1 className="text-4xl font-bold tracking-tight">CSV Diff Viewer</h1>
        <p className="text-muted-foreground">
          Compare two CSV files directly in your browser.
        </p>
        <div className="flex justify-center gap-2">
          <Badge variant="secondary">Fast</Badge>
          <Badge variant="secondary">Local</Badge>
          <Badge variant="secondary">Private</Badge>
        </div>
      </div>
      <div className="grid md:grid-cols-2 gap-6">
        <CsvInput title="Source CSV" value={source} onChange={setSource} />
        <CsvInput title="Target CSV" value={target} onChange={setTarget} />
      </div>
      <ColumnBanner columns={columns} />
      <ConfigPanel
        options={effective}
        onChange={(changes) =>
          setOptions((previous) => ({ ...previous, ...changes }))
        }
        keyOptions={keyOptions}
        excludeOptions={excludeOptions}
      />
      <div className="flex flex-col items-center gap-4">
        <Button
          size="lg"
          className="w-full md:w-auto min-w-[200px]"
          disabled={!inspected || !!inspected.error || !!running}
          onClick={() =>
            source &&
            target &&
            void compare({
              source: source.text,
              target: target.text,
              options: effective,
            })
          }
        >
          {running ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              {Math.round(running.percent)}% - {running.message}
            </>
          ) : (
            "Compare Files"
          )}
        </Button>
        {error && (
          <p role="alert" className="text-sm text-destructive text-center">
            {error}
          </p>
        )}
      </div>
      {result && (
        <div
          ref={resultsRef}
          className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500"
        >
          <DiffStats counts={result.counts} />
          <DiffTable result={result} caseSensitive={options.caseSensitive} />
        </div>
      )}
    </main>
  );
}
