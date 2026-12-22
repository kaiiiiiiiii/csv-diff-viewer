import { HelpCircle, X } from "lucide-react";
import { parseSearchQuery, serializeToken, serializeTokens } from "./parser";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";

const HELP = [
  ["Multiple terms (AND)", "term1 term2"],
  ["Either term", "term1 OR term2"],
  ["Exclude a term", "-unwanted"],
  ["Exact phrase", '"exact phrase"'],
  ["One column", "name:john"],
  ["Combined", 'john OR jane -manager "senior developer"'],
];

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
}

export function SearchInput({ value, onChange }: SearchInputProps) {
  const tokens = parseSearchQuery(value);

  const removeToken = (index: number) => {
    const remaining = tokens.filter((_, i) => i !== index);
    // A leading OR has no left operand once the first token is gone
    if (remaining.length > 0) {
      remaining[0] = { ...remaining[0], operator: "AND" };
    }
    onChange(serializeTokens(remaining));
  };

  return (
    <div className="flex flex-col gap-2 flex-1 min-w-64 max-w-2xl">
      <div className="relative">
        <Input
          placeholder='Search (term1 OR term2, -exclude, "phrase", column:value)'
          aria-label="Search rows"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="pr-20"
        />
        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
          {value && (
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              aria-label="Clear search"
              onClick={() => onChange("")}
            >
              <X className="h-3 w-3" />
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6"
                aria-label="Search syntax help"
              >
                <HelpCircle className="h-3 w-3" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-[320px]">
              <DropdownMenuLabel>Search syntax</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <dl className="px-2 py-2 text-xs space-y-2">
                {HELP.map(([title, example]) => (
                  <div key={title}>
                    <dt className="font-semibold">{title}</dt>
                    <dd>
                      <code className="text-muted-foreground">{example}</code>
                    </dd>
                  </div>
                ))}
              </dl>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {tokens.length > 0 && (
        <ul className="flex gap-2 flex-wrap">
          {tokens.map((token, index) => (
            <li
              // Tokens have no identity and may repeat; the list is stateless
              // oxlint-disable-next-line react/no-array-index-key
              key={index}
              className="inline-flex items-center gap-2 bg-muted px-2 py-1 rounded text-xs"
            >
              <span className="leading-none">{serializeToken(token)}</span>
              <Button
                variant="ghost"
                size="icon"
                className="h-4 w-4"
                aria-label={`Remove ${serializeToken(token)}`}
                onClick={() => removeToken(index)}
              >
                <X className="h-3 w-3" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
