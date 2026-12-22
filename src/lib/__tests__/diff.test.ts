// @vitest-environment node
import { readFileSync } from "node:fs";
import { decodeDiff } from "../diff";

// Written by the Rust encoder test (src-wasm/src/encode.rs), so this covers
// both ends of the format. Inputs, keyed on "id":
//   source: id,name,old,gone  1,Jöhn,a,g1  2,Bob,b,g2  3,Cat,c,g3
//   target: id,name,new       1,Jon,a      3,Cat,c     4,Dee,d
const bytes = new Uint8Array(
  readFileSync(new URL("./diff.fixture.bin", import.meta.url)),
);

describe("decodeDiff", () => {
  it("decodes what the Rust encoder writes", () => {
    const result = decodeDiff(bytes);

    expect(result.counts).toEqual({
      modified: 1,
      added: 1,
      removed: 1,
      unchanged: 1,
    });
    expect(result.columns).toEqual([
      { name: "id", oldName: null, status: "both" },
      { name: "name", oldName: null, status: "both" },
      { name: "new", oldName: null, status: "target-only" },
      { name: "old", oldName: null, status: "source-only" },
      { name: "gone", oldName: null, status: "source-only" },
    ]);
    expect(result.rows).toEqual([
      {
        type: "modified",
        values: ["1", "Jon", "a", "a", "g1"],
        changes: [{ column: 1, oldValue: "Jöhn" }],
      },
      { type: "added", values: ["4", "Dee", "d", "", ""] },
      { type: "removed", values: ["2", "Bob", "", "b", "g2"] },
      { type: "unchanged", values: ["3", "Cat", "c", "c", "g3"] },
    ]);
  });

  it("rejects truncated input", () => {
    expect(() => decodeDiff(bytes.subarray(0, bytes.length - 2))).toThrow();
  });
});
