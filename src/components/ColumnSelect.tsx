import { ChevronDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface ColumnSelectProps {
  label: string;
  placeholder: string;
  options: Array<string>;
  selected: Array<string>;
  onChange: (selected: Array<string>) => void;
}

export function ColumnSelect({
  label,
  placeholder,
  options,
  selected,
  onChange,
}: ColumnSelectProps) {
  const toggle = (name: string, checked: boolean) =>
    onChange(
      checked ? [...selected, name] : selected.filter((n) => n !== name),
    );

  return (
    <div className="space-y-2">
      <span className="text-sm font-medium">{label}</span>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            aria-label={label}
            disabled={options.length === 0}
            className="w-full h-auto min-h-9 justify-between font-normal"
          >
            <span className="flex flex-wrap gap-1">
              {selected.length === 0 ? (
                <span className="text-muted-foreground">
                  {options.length === 0
                    ? "Load both files to choose columns"
                    : placeholder}
                </span>
              ) : (
                selected.map((name) => (
                  <Badge key={name} variant="secondary">
                    {name}
                  </Badge>
                ))
              )}
            </span>
            <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="w-(--radix-dropdown-menu-trigger-width) max-h-72 overflow-y-auto"
        >
          {options.map((name) => (
            <DropdownMenuCheckboxItem
              key={name}
              checked={selected.includes(name)}
              onCheckedChange={(checked) => toggle(name, checked)}
              // Keep the menu open to pick several columns
              onSelect={(event) => event.preventDefault()}
            >
              {name}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
