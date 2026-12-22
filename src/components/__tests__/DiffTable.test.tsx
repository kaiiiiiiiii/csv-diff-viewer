import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DiffTable } from "../diff-table/DiffTable";
import type { DiffResult } from "@/lib/diff";

const result: DiffResult = {
  columns: [
    { name: "name", oldName: null, status: "both" },
    { name: "role", oldName: "job", status: "renamed" },
  ],
  rows: [
    {
      type: "modified",
      values: ["Cleo", "Senior Developer"],
      changes: [{ column: 1, oldValue: "Junior Developer" }],
    },
    { type: "added", values: ["Abel", "Manager"] },
    { type: "removed", values: ["Dora", "Intern"] },
    { type: "unchanged", values: ["Bert", "Designer"] },
  ],
  counts: { modified: 1, added: 1, removed: 1, unchanged: 1 },
};

// jsdom has no layout; give the virtualizer a viewport
beforeAll(() => {
  // The virtualizer sizes its viewport by client*, its rows by offset*
  for (const [property, value] of [
    ["clientHeight", 600],
    ["clientWidth", 800],
    ["offsetHeight", 50],
    ["offsetWidth", 800],
  ] as const) {
    Object.defineProperty(HTMLElement.prototype, property, { value });
  }
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const renderTable = () =>
  render(<DiffTable result={result} caseSensitive={false} />);

const names = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => row.querySelectorAll("td")[1]?.textContent)
    .filter(Boolean);

const click = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }));

describe("DiffTable", () => {
  it("shows every row and highlights changed words", () => {
    renderTable();
    expect(names()).toEqual(["Cleo", "Abel", "Dora", "Bert"]);
    expect(screen.getByText("Junior").dataset.change).toBe("removed");
    expect(screen.getByText("Senior").dataset.change).toBe("added");
    expect(screen.getByText("(was job)")).toBeTruthy();
  });

  it("filters by type and by differences", () => {
    renderTable();
    click("Added (1)");
    expect(names()).toEqual(["Abel"]);
    click("All");
    fireEvent.click(screen.getByRole("switch"));
    expect(names()).toEqual(["Cleo", "Abel", "Dora"]);
    expect(screen.getByText("3 rows found")).toBeTruthy();
  });

  it("searches rows", async () => {
    renderTable();
    fireEvent.change(screen.getByLabelText("Search rows"), {
      target: { value: "name:dora" },
    });
    await vi.waitFor(() => expect(names()).toEqual(["Dora"]));
  });

  it("sorts and filters by column", () => {
    renderTable();
    click(/^name/);
    expect(names()).toEqual(["Abel", "Bert", "Cleo", "Dora"]);
    click(/^name/);
    expect(names()).toEqual(["Dora", "Cleo", "Bert", "Abel"]);
    click("Toggle column filters");
    fireEvent.change(screen.getByLabelText("Filter col:role"), {
      target: { value: "man" },
    });
    expect(names()).toEqual(["Abel"]);
  });

  it("hides and shows a column again from the menu", () => {
    renderTable();
    const toggleRole = () => {
      fireEvent.keyDown(
        screen.getByRole("button", { name: "Toggle columns" }),
        { key: "Enter" },
      );
      const item = screen.getByRole("menuitemcheckbox", { name: "role" });
      const checked = item.getAttribute("aria-checked");
      fireEvent.click(item);
      fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
      return checked;
    };
    expect(toggleRole()).toBe("true");
    expect(screen.queryByText("(was job)")).toBeNull();
    expect(toggleRole()).toBe("false");
    expect(screen.getByText("(was job)")).toBeTruthy();
  });

  it("restores hidden columns from storage", () => {
    localStorage.setItem(
      "csv-diff-viewer-column-visibility",
      JSON.stringify({ "col:role": false }),
    );
    renderTable();
    expect(screen.queryByText("(was job)")).toBeNull();
  });
});
