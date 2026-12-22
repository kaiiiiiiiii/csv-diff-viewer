import { diffWords } from "../word-diff";

describe("diffWords", () => {
  it("keeps common words and marks the changed ones", () => {
    expect(
      diffWords("Senior Developer II", "Senior Engineer II", true),
    ).toEqual([
      { type: "same", text: "Senior " },
      { type: "removed", text: "Developer" },
      { type: "added", text: "Engineer" },
      { type: "same", text: " II" },
    ]);
  });

  it("can ignore case, showing the new spelling", () => {
    expect(diffWords("hello world", "Hello there", false)).toEqual([
      { type: "same", text: "Hello " },
      { type: "removed", text: "world" },
      { type: "added", text: "there" },
    ]);
  });

  it("handles empty values", () => {
    expect(diffWords("", "a", true)).toEqual([{ type: "added", text: "a" }]);
    expect(diffWords("a", "", true)).toEqual([{ type: "removed", text: "a" }]);
  });

  it("does not build a huge table for huge cells", () => {
    const long = "word ".repeat(1000);
    expect(diffWords(long, `${long}x`, true)).toHaveLength(2);
  });
});
