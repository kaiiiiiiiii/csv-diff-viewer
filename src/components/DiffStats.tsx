import type { DiffResult } from "@/lib/diff";
import { Card, CardContent } from "@/components/ui/card";

const STATS = [
  ["added", "Rows Added", "text-green-600"],
  ["removed", "Rows Removed", "text-red-600"],
  ["modified", "Rows Modified", "text-yellow-600"],
  ["unchanged", "Rows Unchanged", "text-muted-foreground"],
] as const;

export function DiffStats({ counts }: { counts: DiffResult["counts"] }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      {STATS.map(([type, label, color]) => (
        <Card key={type}>
          <CardContent className="pt-6">
            <div className={`text-2xl font-bold ${color}`}>{counts[type]}</div>
            <p className="text-xs text-muted-foreground">{label}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
