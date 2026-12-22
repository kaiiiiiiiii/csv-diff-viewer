import { useRef } from "react";
import { FlexRender } from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { X } from "lucide-react";
import type { DiffTableInstance } from "./features";
import type { RowType } from "@/lib/diff";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const ROW_STYLES: Record<RowType, string> = {
  added: "bg-green-50 hover:bg-green-100 dark:bg-green-900/20",
  removed: "bg-red-50 hover:bg-red-100 dark:bg-red-900/20",
  modified: "bg-yellow-50 hover:bg-yellow-100 dark:bg-yellow-900/20",
  unchanged: "hover:bg-muted/50",
};

interface VirtualTableProps {
  table: DiffTableInstance;
  showColumnFilters: boolean;
  isFullscreen: boolean;
}

export function VirtualTable({
  table,
  showColumnFilters,
  isFullscreen,
}: VirtualTableProps) {
  // `table` is a stable object with changing contents, which the React
  // Compiler would otherwise memoize away
  "use no memo";

  const scrollRef = useRef<HTMLDivElement>(null);
  const { rows } = table.getRowModel();
  // The compiler skips this component, as "use no memo" asks
  // oxlint-disable-next-line react/incompatible-library
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 50,
    overscan: 20,
  });

  const items = virtualizer.getVirtualItems();
  const paddingTop = items.at(0)?.start ?? 0;
  const paddingBottom =
    items.length > 0
      ? virtualizer.getTotalSize() - items[items.length - 1].end
      : 0;

  return (
    <div className="rounded-md border bg-background">
      <div
        ref={scrollRef}
        className={cn(
          "overflow-auto w-full",
          isFullscreen ? "h-[calc(100vh-10rem)]" : "h-[600px]",
        )}
      >
        <table className="w-full caption-bottom text-sm text-left">
          <thead className="sticky top-0 z-10 bg-background shadow-sm">
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id} className="border-b">
                {group.headers.map((header) => {
                  const sorted = header.column.getIsSorted();
                  return (
                    <th
                      key={header.id}
                      aria-sort={
                        sorted === "asc"
                          ? "ascending"
                          : sorted === "desc"
                            ? "descending"
                            : undefined
                      }
                      className="h-12 px-4 align-middle font-medium text-muted-foreground"
                      style={{ width: header.getSize() }}
                    >
                      <FlexRender header={header} />
                    </th>
                  );
                })}
              </tr>
            ))}
            {showColumnFilters && (
              <tr className="border-b bg-muted/30">
                {table.getVisibleLeafColumns().map((column) => {
                  const filter = column.getFilterValue();
                  const value = typeof filter === "string" ? filter : "";
                  return (
                    <th key={column.id} className="px-2 py-2">
                      <div className="flex items-center gap-1">
                        <Input
                          placeholder="Filter..."
                          aria-label={`Filter ${column.id}`}
                          value={value}
                          onChange={(e) =>
                            column.setFilterValue(e.target.value)
                          }
                          className="h-8 text-xs"
                        />
                        {value && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 shrink-0"
                            aria-label="Clear column filter"
                            onClick={() => column.setFilterValue(undefined)}
                          >
                            <X className="h-3 w-3" />
                          </Button>
                        )}
                      </div>
                    </th>
                  );
                })}
              </tr>
            )}
          </thead>
          <tbody>
            {paddingTop > 0 && (
              <tr>
                <td aria-hidden style={{ height: paddingTop }} />
              </tr>
            )}
            {items.map((item) => {
              const row = rows[item.index];
              return (
                <tr
                  key={row.id}
                  data-index={item.index}
                  ref={virtualizer.measureElement}
                  className={cn(
                    "border-b transition-colors",
                    ROW_STYLES[row.original.type],
                  )}
                >
                  {row.getVisibleCells().map((cell) => (
                    <td
                      key={cell.id}
                      className="p-4 align-middle"
                      style={{ width: cell.column.getSize() }}
                    >
                      <FlexRender cell={cell} />
                    </td>
                  ))}
                </tr>
              );
            })}
            {paddingBottom > 0 && (
              <tr>
                <td aria-hidden style={{ height: paddingBottom }} />
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
