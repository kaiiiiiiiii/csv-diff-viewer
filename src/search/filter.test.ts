import { createRowMatcher } from "./filter";
import { parseSearchQuery } from "./parser";
import type { DiffColumn, DiffRow } from "@/lib/diff";

const columns: Array<DiffColumn> = ["name", "Role", "city"].map((name) => ({
  name,
  oldName: null,
  status: "both",
}));

const rows: Array<DiffRow> = [
  {
    type: "modified",
    values: ["John", "Senior Developer", "Berlin"],
    changes: [{ column: 1, oldValue: "Intern" }],
  },
  { type: "added", values: ["Jane", "Manager", "Paris"] },
  { type: "removed", values: ["Bob", "Developer", "Oslo"] },
];

const search = (query: string) =>
  rows
    .filter(createRowMatcher(parseSearchQuery(query), columns))
    .map((row) => row.values[0]);

describe("createRowMatcher", () => {
  it.each([
    ["", ["John", "Jane", "Bob"]],
    ["developer", ["John", "Bob"]],
    ["developer berlin", ["John"]],
    ["paris OR oslo", ["Jane", "Bob"]],
    ["developer -oslo", ["John"]],
    ['"senior developer"', ["John"]],
    ["role:manager", ["Jane"]],
    ["-role:developer", ["Jane"]],
    ["name:developer", []],
    ["role:intern", ["John"]],
    ["intern", ["John"]],
    ["type:added", ["Jane"]],
    ["nosuchcolumn:x", []],
  ])("%s", (query, expected) => {
    expect(search(query)).toEqual(expected);
  });
});
