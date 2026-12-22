import type { DiffColumn } from "@/lib/diff";

/** Tells the user where the two files' columns differ. */
export function ColumnBanner({ columns }: { columns: Array<DiffColumn> }) {
  const groups = [
    [
      "Renamed (matched by position)",
      columns
        .filter((c) => c.status === "renamed")
        .map((c) => `${c.oldName} → ${c.name}`),
    ],
    [
      "Only in source",
      columns.filter((c) => c.status === "source-only").map((c) => c.name),
    ],
    [
      "Only in target",
      columns.filter((c) => c.status === "target-only").map((c) => c.name),
    ],
  ] as const;

  if (groups.every(([, names]) => names.length === 0)) return null;

  return (
    <div className="rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
      <p className="font-medium">The two files have different columns</p>
      <ul className="mt-2">
        {groups.map(
          ([label, names]) =>
            names.length > 0 && (
              <li key={label}>
                {label}: {names.join(", ")}
              </li>
            ),
        )}
      </ul>
    </div>
  );
}
