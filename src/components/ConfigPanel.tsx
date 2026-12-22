import type { CompareOptions } from "@/worker/protocol";
import { ColumnSelect } from "@/components/ColumnSelect";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const TOGGLES = [
  ["hasHeaders", "Has Headers"],
  ["caseSensitive", "Case Sensitive"],
  ["ignoreWhitespace", "Ignore Whitespace"],
  ["ignoreEmptyVsNull", "Ignore Empty vs Null"],
] as const;

interface ConfigPanelProps {
  options: CompareOptions;
  onChange: (changes: Partial<CompareOptions>) => void;
  keyOptions: Array<string>;
  excludeOptions: Array<string>;
}

export function ConfigPanel({
  options,
  onChange,
  keyOptions,
  excludeOptions,
}: ConfigPanelProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Configuration</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-2">
          <label htmlFor="config-mode" className="text-sm font-medium">
            Comparison Mode
          </label>
          <Select
            value={options.mode}
            onValueChange={(mode: CompareOptions["mode"]) => onChange({ mode })}
          >
            <SelectTrigger id="config-mode">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="content-match">Content Match</SelectItem>
              <SelectItem value="primary-key">Primary Key</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {options.mode === "primary-key" && (
          <ColumnSelect
            label="Key Columns"
            placeholder="Choose the columns that identify a row"
            options={keyOptions}
            selected={options.keyColumns}
            onChange={(keyColumns) => onChange({ keyColumns })}
          />
        )}

        <ColumnSelect
          label="Excluded Columns"
          placeholder="None"
          options={excludeOptions}
          selected={options.excludedColumns}
          onChange={(excludedColumns) => onChange({ excludedColumns })}
        />

        {TOGGLES.map(([key, label]) => (
          <div key={key} className="flex items-center justify-between">
            <label htmlFor={`config-${key}`} className="text-sm font-medium">
              {label}
            </label>
            <Switch
              id={`config-${key}`}
              checked={options[key]}
              onCheckedChange={(checked) => onChange({ [key]: checked })}
            />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
