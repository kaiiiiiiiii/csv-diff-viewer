export interface Segment {
  type: "same" | "removed" | "added";
  text: string;
}

/** Above this many token pairs the two values are shown as fully replaced */
const MAX_PAIRS = 250_000;

const tokenize = (text: string) => text.match(/\s+|\S+/g) ?? [];

/**
 * Word-level diff of two cell values (longest common subsequence over runs of
 * whitespace and non-whitespace).
 */
export function diffWords(
  oldText: string,
  newText: string,
  caseSensitive: boolean,
): Array<Segment> {
  const before = tokenize(oldText);
  const after = tokenize(newText);
  if (before.length * after.length > MAX_PAIRS) {
    return [
      { type: "removed", text: oldText },
      { type: "added", text: newText },
    ];
  }

  const key = (token: string) => (caseSensitive ? token : token.toLowerCase());
  const a = before.map(key);
  const b = after.map(key);

  // lengths[i][j]: common subsequence length of a[i..] and b[j..]
  const lengths = Array.from(
    { length: a.length + 1 },
    () => new Int32Array(b.length + 1),
  );
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lengths[i][j] =
        a[i] === b[j]
          ? lengths[i + 1][j + 1] + 1
          : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
    }
  }

  const segments: Array<Segment> = [];
  const push = (type: Segment["type"], text: string) => {
    const last = segments.at(-1);
    if (last?.type === type) last.text += text;
    else segments.push({ type, text });
  };

  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      push("same", after[j]);
      i++;
      j++;
    } else if (
      j >= b.length ||
      (i < a.length && lengths[i + 1][j] >= lengths[i][j + 1])
    ) {
      push("removed", before[i++]);
    } else {
      push("added", after[j++]);
    }
  }
  return segments;
}
