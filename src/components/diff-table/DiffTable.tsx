import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useTable } from "@tanstack/react-table";
import { ArrowUpDown } from "lucide-react";
import { features } from "./features";
import { ChangedCell, TypeBadge, ValueCell } from "./cells";
import { Toolbar } from "./Toolbar";
import { VirtualTable } from "./VirtualTable";
import { useFullscreen } from "./useFullscreen";
import type { TypeFilter } from "./Toolbar";
import type {
  ColumnDef,
  ColumnFiltersState,
  ColumnVisibilityState,
  SortingState,
} from "@tanstack/react-table";
import type { DiffColumn, DiffResult, DiffRow } from "@/lib/diff";
import { Switch } from "@/components/ui/switch";
import { parseSearchQuery } from "@/search/parser";
import { createRowMatcher } from "@/search/filter";
import { cn } from "@/lib/utils";

const VISIBILITY_KEY = "csv-diff-viewer-column-visibility";

function loadVisibility(): ColumnVisibilityState {
  try {
    return JSON.parse(localStorage.getItem(VISIBILITY_KEY) ?? "{}");
  } catch {
    return {};
  }
}

const COLUMN_NOTES: Partial<Record<DiffColumn["status"], string>> = {
  "source-only": "only in source",
  "target-only": "only in target",
};

function buildColumns(
  columns: Array<DiffColumn>,
  caseSensitive: boolean,
): Array<ColumnDef<typeof features, DiffRow>> {
  return [
    {
      id: "type",
      accessorFn: (row) => row.type,
      header: "Type",
      size: 100,
      filterFn: "includesString",
      cell: ({ row }) => <TypeBadge type={row.original.type} />,
    },
    ...columns.map((column, index): ColumnDef<typeof features, DiffRow> => ({
      id: `col:${column.name}`,
      accessorFn: (row) => row.values[index],
      filterFn: "includesString",
      sortFn: "alphanumeric",
      header: ({ column: tableColumn }) => {
        const note = column.oldName
          ? `was ${column.oldName}`
          : COLUMN_NOTES[column.status];
        return (
          <button
            type="button"
            className="flex items-center gap-2 cursor-pointer select-none hover:text-foreground"
            onClick={() =>
              tableColumn.toggleSorting(tableColumn.getIsSorted() === "asc")
            }
          >
            <span>{column.name}</span>
            {note && <span className="text-xs font-normal">({note})</span>}
            <ArrowUpDown className="h-4 w-4" />
          </button>
        );
      },
      cell: ({ row }) => {
        const value = row.original.values[index];
        const change = row.original.changes?.find((c) => c.column === index);
        return change ? (
          <ChangedCell
            oldValue={change.oldValue}
            newValue={value}
            caseSensitive={caseSensitive}
          />
        ) : (
          <ValueCell value={value} />
        );
      },
    })),
  ];
}

interface DiffTableProps {
  result: DiffResult;
  caseSensitive: boolean;
}

export function DiffTable({ result, caseSensitive }: DiffTableProps) {
  // `table` is a stable object with changing contents, which the React
  // Compiler would otherwise memoize away
  "use no memo";

  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [columnVisibility, setColumnVisibility] = useState(loadVisibility);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [onlyDifferences, setOnlyDifferences] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [showColumnFilters, setShowColumnFilters] = useState(false);
  const { isFullscreen, toggleFullscreen } = useFullscreen();

  useEffect(() => {
    try {
      localStorage.setItem(VISIBILITY_KEY, JSON.stringify(columnVisibility));
    } catch {
      // Storage full or disabled: the preference is just not remembered
    }
  }, [columnVisibility]);

  const deferredSearch = useDeferredValue(search);
  const data = useMemo(() => {
    const matches = createRowMatcher(
      parseSearchQuery(deferredSearch),
      result.columns,
    );
    return result.rows.filter(
      (row) =>
        (typeFilter === "all" || row.type === typeFilter) &&
        !(onlyDifferences && row.type === "unchanged") &&
        matches(row),
    );
  }, [result, deferredSearch, typeFilter, onlyDifferences]);

  const columns = useMemo(
    () => buildColumns(result.columns, caseSensitive),
    [result, caseSensitive],
  );

  const table = useTable({
    features,
    data,
    columns,
    state: { sorting, columnFilters, columnVisibility },
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onColumnVisibilityChange: setColumnVisibility,
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-end gap-2">
        <label htmlFor="only-differences" className="text-sm font-medium">
          Show only differences
        </label>
        <Switch
          id="only-differences"
          checked={onlyDifferences}
          onCheckedChange={setOnlyDifferences}
        />
      </div>
      <div
        className={cn(
          "space-y-4 bg-background",
          isExpanded &&
            !isFullscreen &&
            "w-screen relative left-[50%] right-[50%] -ml-[50vw] -mr-[50vw] px-8",
          // An overlay inside the fullscreen document, so that dropdowns
          // portaled to <body> stay visible
          isFullscreen && "fixed inset-0 z-40 overflow-auto p-8",
        )}
      >
        <Toolbar
          search={search}
          onSearchChange={setSearch}
          typeFilter={typeFilter}
          onTypeFilterChange={setTypeFilter}
          counts={result.counts}
          rowCount={table.getRowModel().rows.length}
          // Plain data: the toolbar is memoized and would not notice changes
          // inside the table's stable column objects
          columns={table.getAllLeafColumns().map((column) => ({
            id: column.id,
            label: column.id === "type" ? "Type" : column.id.slice(4),
            visible: column.getIsVisible(),
          }))}
          onColumnVisibleChange={(id, visible) =>
            table.getColumn(id)?.toggleVisibility(visible)
          }
          showColumnFilters={showColumnFilters}
          onShowColumnFiltersChange={setShowColumnFilters}
          isExpanded={isExpanded}
          onExpandedChange={setIsExpanded}
          isFullscreen={isFullscreen}
          onToggleFullscreen={toggleFullscreen}
        />
        <VirtualTable
          table={table}
          showColumnFilters={showColumnFilters}
          isFullscreen={isFullscreen}
        />
      </div>
    </div>
  );
}
