export interface SearchToken {
  type: "term" | "exclude" | "phrase" | "column";
  value: string;
  column?: string;
  operator?: "AND" | "OR";
  /** Set on column tokens written as `-column:value` */
  negated?: boolean;
}

/**
 * Parse advanced search query into tokens
 * Supports:
 * - Multiple terms (space separated, AND by default)
 * - OR operator: term1 OR term2
 * - Exclusion: -term
 * - Exact phrases: "exact phrase"
 * - Column-specific: column:value (and -column:value)
 */
export function parseSearchQuery(query: string): Array<SearchToken> {
  const tokens: Array<SearchToken> = [];
  let currentPos = 0;
  let currentOperator: "AND" | "OR" = "AND";

  while (currentPos < query.length) {
    // Skip whitespace
    while (currentPos < query.length && /\s/.test(query[currentPos])) {
      currentPos++;
    }

    if (currentPos >= query.length) break;

    // Check for OR operator (whole word only, so "order" or "Oregon" stay terms)
    if (
      query.substring(currentPos, currentPos + 2).toUpperCase() === "OR" &&
      (currentPos + 2 >= query.length || /\s/.test(query[currentPos + 2]))
    ) {
      currentOperator = "OR";
      currentPos += 2;
      continue;
    }

    // Check for exclusion (-)
    const isExclude = query[currentPos] === "-";
    if (isExclude) currentPos++;

    // Check for quoted phrase
    if (query[currentPos] === '"') {
      currentPos++;
      const start = currentPos;
      while (currentPos < query.length && query[currentPos] !== '"') {
        currentPos++;
      }
      const value = query.substring(start, currentPos);
      currentPos++; // skip closing quote
      tokens.push({
        type: isExclude ? "exclude" : "phrase",
        value,
        operator: currentOperator,
      });
      currentOperator = "AND";
      continue;
    }

    // Parse regular term or column:value
    const start = currentPos;
    while (
      currentPos < query.length &&
      !/\s/.test(query[currentPos]) &&
      query[currentPos] !== '"'
    ) {
      currentPos++;
    }
    const term = query.substring(start, currentPos);

    if (!term) continue;

    // Check if it's a column:value pair
    const colonIndex = term.indexOf(":");
    if (colonIndex > 0 && colonIndex < term.length - 1) {
      const column = term.substring(0, colonIndex);
      const value = term.substring(colonIndex + 1);
      tokens.push({
        type: "column",
        value,
        column,
        operator: currentOperator,
        ...(isExclude ? { negated: true } : {}),
      });
    } else {
      tokens.push({
        type: isExclude ? "exclude" : "term",
        value: term,
        operator: currentOperator,
      });
    }
    currentOperator = "AND";
  }

  return tokens;
}

/**
 * Serialise a single token back into query syntax (without its OR operator).
 * Inverse of parseSearchQuery for a single token.
 */
export function serializeToken(token: SearchToken): string {
  switch (token.type) {
    case "phrase":
      return `"${token.value}"`;
    case "exclude":
      // Values with whitespace need quotes to survive re-parsing
      return /\s/.test(token.value) ? `-"${token.value}"` : `-${token.value}`;
    case "column": {
      const term = `${token.column ?? ""}:${token.value}`;
      return token.negated ? `-${term}` : term;
    }
    default:
      return token.value;
  }
}

/**
 * Serialise tokens back into a query string. Tokens with an OR operator are
 * prefixed with `OR `, so parseSearchQuery(serializeTokens(tokens)) yields
 * the same tokens.
 */
export function serializeTokens(tokens: Array<SearchToken>): string {
  return tokens
    .map((token) =>
      token.operator === "OR"
        ? `OR ${serializeToken(token)}`
        : serializeToken(token),
    )
    .join(" ");
}
