import { useEffect, useRef, useState } from "react";
import { Upload } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { decodeText } from "@/lib/read-file";
import { errorMessage } from "@/lib/utils";

export interface CsvSource {
  name: string;
  text: string;
}

interface CsvInputProps {
  title: string;
  value: CsvSource | null;
  onChange: (value: CsvSource | null) => void;
}

/** Larger contents are not put into the textarea unless asked for */
const LARGE_TEXT = 1024 * 1024;
const DEBOUNCE_MS = 275;

export function CsvInput({ title, value, onChange }: CsvInputProps) {
  // What is being typed and not yet handed to the parent
  const [draft, setDraft] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shownValue, setShownValue] = useState(value);
  const timer = useRef<number | undefined>(undefined);
  const latestRead = useRef(0);

  // A new value (typed, uploaded or set from outside) replaces the draft
  if (shownValue !== value) {
    setShownValue(value);
    setDraft(null);
    setRevealed(false);
  }
  // Replacing the value (e.g. loading the example) cancels pending typing
  // oxlint-disable-next-line react/exhaustive-effect-dependencies
  useEffect(() => () => window.clearTimeout(timer.current), [value]);

  const commit = (text: string) => {
    window.clearTimeout(timer.current);
    onChange(text ? { name: "Manual input", text } : null);
  };

  const handleTextChange = (text: string) => {
    latestRead.current++;
    setDraft(text);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => commit(text), DEBOUNCE_MS);
  };

  const handleFile = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    // Allow choosing the same file again, e.g. after it was edited on disk
    input.value = "";
    if (!file) return;

    const read = ++latestRead.current;
    window.clearTimeout(timer.current);
    setError(null);
    try {
      const text = decodeText(new Uint8Array(await file.arrayBuffer()));
      if (read === latestRead.current) onChange({ name: file.name, text });
    } catch (e) {
      if (read === latestRead.current) {
        setError(`Could not read ${file.name}: ${errorMessage(e)}`);
      }
    }
  };

  const text = draft ?? value?.text ?? "";
  const hidden = draft === null && !revealed && text.length > LARGE_TEXT;

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <Button
          asChild
          variant="outline"
          className="w-full cursor-pointer focus-within:ring-2 focus-within:ring-ring"
        >
          <label>
            <Upload className="mr-2 h-4 w-4" />
            <span className="truncate">{value?.name ?? "Upload CSV File"}</span>
            <input
              type="file"
              accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"
              aria-label={`Upload ${title}`}
              className="sr-only"
              onChange={(e) => void handleFile(e.target)}
            />
          </label>
        </Button>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <span className="w-full border-t" />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-card px-2 text-muted-foreground">
              Or paste text
            </span>
          </div>
        </div>
        <div className="relative">
          {hidden && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 rounded-md border bg-background/80 backdrop-blur-sm p-4 text-center">
              <p className="text-sm font-medium text-muted-foreground">
                Too large to display ({(text.length / 1024 / 1024).toFixed(1)}{" "}
                million characters). The content is loaded.
              </p>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setRevealed(true)}
              >
                Show anyway
              </Button>
            </div>
          )}
          <Textarea
            placeholder="Paste CSV content here..."
            aria-label={`${title} content`}
            className="min-h-[200px] max-h-[400px] font-mono text-sm"
            value={hidden ? "" : text}
            disabled={hidden}
            onChange={(e) => handleTextChange(e.target.value)}
            // Hand typed text over before a Compare click is processed
            onBlur={() => draft !== null && commit(draft)}
          />
        </div>
      </CardContent>
    </Card>
  );
}
