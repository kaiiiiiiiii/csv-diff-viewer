import {
  Columns3,
  Expand,
  Filter,
  Maximize2,
  Minimize2,
  Shrink,
} from "lucide-react";
import type { DiffResult, RowType } from "@/lib/diff";
import { badgeVariants } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SearchInput } from "@/search/SearchInput";
import { cn } from "@/lib/utils";

export type TypeFilter = "all" | Exclude<RowType, "unchanged">;

const TYPE_FILTERS: Array<{ type: TypeFilter; label: string; active: string }> =
  [
    { type: "all", label: "All", active: "" },
    { type: "added", label: "Added", active: "bg-green-500 text-white" },
    { type: "removed", label: "Removed", active: "bg-red-500 text-white" },
    { type: "modified", label: "Modified", active: "bg-yellow-500 text-white" },
  ];

export interface ColumnToggle {
  id: string;
  label: string;
  visible: boolean;
}

interface ToolbarProps {
  search: string;
  onSearchChange: (search: string) => void;
  typeFilter: TypeFilter;
  onTypeFilterChange: (filter: TypeFilter) => void;
  counts: DiffResult["counts"];
  rowCount: number;
  columns: Array<ColumnToggle>;
  onColumnVisibleChange: (id: string, visible: boolean) => void;
  showColumnFilters: boolean;
  onShowColumnFiltersChange: (show: boolean) => void;
  isExpanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

export function Toolbar({
  search,
  onSearchChange,
  typeFilter,
  onTypeFilterChange,
  counts,
  rowCount,
  columns,
  onColumnVisibleChange,
  showColumnFilters,
  onShowColumnFiltersChange,
  isExpanded,
  onExpandedChange,
  isFullscreen,
  onToggleFullscreen,
}: ToolbarProps) {
  return (
    <div className="flex flex-wrap items-start py-2 gap-2">
      <SearchInput value={search} onChange={onSearchChange} />

      <div className="flex items-center gap-2 ml-2 h-9">
        {TYPE_FILTERS.map(({ type, label, active }) => {
          const selected = typeFilter === type;
          const count = type === "all" ? null : counts[type];
          return (
            <button
              key={type}
              type="button"
              aria-pressed={selected}
              disabled={count === 0}
              className={cn(
                badgeVariants({ variant: selected ? "default" : "outline" }),
                "cursor-pointer disabled:cursor-not-allowed disabled:opacity-50",
                selected && active,
              )}
              onClick={() => onTypeFilterChange(type)}
            >
              {count === null ? label : `${label} (${count})`}
            </button>
          );
        })}
      </div>

      <div className="ml-auto flex items-center gap-2 h-9">
        <span className="text-sm text-muted-foreground mr-2">
          {rowCount} rows found
        </span>

        <div className="flex items-center border rounded-md bg-background">
          <Button
            variant="ghost"
            size="icon"
            className="h-8"
            aria-label="Toggle column filters"
            aria-pressed={showColumnFilters}
            onClick={() => onShowColumnFiltersChange(!showColumnFilters)}
          >
            <Filter className="h-4 w-4" />
          </Button>
          <div className="w-px h-4 bg-border" />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8"
                aria-label="Toggle columns"
              >
                <Columns3 className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-[200px] max-h-80 overflow-y-auto"
            >
              <DropdownMenuLabel>Toggle columns</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {columns.map(({ id, label, visible }) => (
                <DropdownMenuCheckboxItem
                  key={id}
                  checked={visible}
                  onCheckedChange={(next) => onColumnVisibleChange(id, next)}
                  onSelect={(event) => event.preventDefault()}
                >
                  {label}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="items-center border rounded-md bg-background hidden md:flex">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            disabled={isFullscreen}
            aria-label={isExpanded ? "Collapse width" : "Expand width"}
            title={isExpanded ? "Collapse width" : "Expand width"}
            onClick={() => onExpandedChange(!isExpanded)}
          >
            {isExpanded ? (
              <Shrink className="h-4 w-4" />
            ) : (
              <Expand className="h-4 w-4" />
            )}
          </Button>
          <div className="w-px h-4 bg-border" />
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            title={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            onClick={onToggleFullscreen}
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
