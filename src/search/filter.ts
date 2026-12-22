import type { SearchToken } from "./parser";
import type { DiffColumn, DiffRow } from "@/lib/diff";

/** Lowercased text of one row */
interface RowText {
  /** Per column name; holds the old value too when the cell changed */
  columns: Map<string, Array<string>>;
  all: Array<string>;
}

function rowText(row: DiffRow, names: Array<string>): RowText {
  const columns = new Map([["type", [row.type as string]]]);
  const values = row.values.map((value) => [value.toLowerCase()]);
  row.changes?.forEach(({ column, oldValue }) =>
    values[column].push(oldValue.toLowerCase()),
  );
  values.forEach((texts, i) => columns.set(names[i], texts));
  return { columns, all: [row.type, ...values.flat()] };
}

/**
 * Compile parsed search tokens into a row predicate. Tokens are ANDed; an `OR`
 * starts a new alternative.
 */
export function createRowMatcher(
  tokens: Array<SearchToken>,
  columns: Array<DiffColumn>,
): (row: DiffRow) => boolean {
  if (tokens.length === 0) return () => true;

  const names = columns.map((column) => column.name.toLowerCase());
  const groups: Array<Array<(text: RowText) => boolean>> = [];

  tokens.forEach((token, i) => {
    const needle = token.value.toLowerCase();
    const column = token.column?.toLowerCase();
    const negate = token.type === "exclude" || token.negated === true;
    const matches = (text: RowText) => {
      const haystack =
        column === undefined ? text.all : (text.columns.get(column) ?? []);
      return haystack.some((value) => value.includes(needle)) !== negate;
    };
    if (i === 0 || token.operator === "OR") groups.push([matches]);
    else groups[groups.length - 1].push(matches);
  });

  return (row) => {
    const text = rowText(row, names);
    return groups.some((group) => group.every((matches) => matches(text)));
  };
}
