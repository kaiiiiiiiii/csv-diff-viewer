import type { RowType } from "@/lib/diff";
import { Badge } from "@/components/ui/badge";
import { diffWords } from "@/lib/word-diff";
import { cn } from "@/lib/utils";

const BADGE_STYLES: Record<RowType, string> = {
  added: "bg-green-500 text-white",
  removed: "bg-red-500 text-white",
  modified: "bg-yellow-500 text-white",
  unchanged: "",
};

export function TypeBadge({ type }: { type: RowType }) {
  return (
    <Badge
      variant={type === "unchanged" ? "outline" : "secondary"}
      className={BADGE_STYLES[type]}
    >
      {type}
    </Badge>
  );
}

export function ValueCell({ value }: { value: string }) {
  return (
    <span
      className="whitespace-nowrap max-w-[300px] truncate block"
      title={value}
    >
      {value}
    </span>
  );
}

interface ChangedCellProps {
  oldValue: string;
  newValue: string;
  caseSensitive: boolean;
}

export function ChangedCell({
  oldValue,
  newValue,
  caseSensitive,
}: ChangedCellProps) {
  return (
    <div className="text-xs whitespace-pre-wrap break-words max-w-[300px]">
      {diffWords(oldValue, newValue, caseSensitive).map((segment, i) => (
        <span
          // Segments are derived, stateless and never reordered
          // oxlint-disable-next-line react/no-array-index-key
          key={i}
          data-change={segment.type}
          className={cn(
            segment.type === "same" && "text-muted-foreground",
            segment.type === "removed" &&
              "rounded bg-red-200 text-red-800 line-through dark:bg-red-900/60 dark:text-red-200",
            segment.type === "added" &&
              "[[data-change=removed]+&]:ml-1 rounded bg-green-200 text-green-800 dark:bg-green-900/60 dark:text-green-200",
          )}
        >
          {segment.text}
        </span>
      ))}
    </div>
  );
}
