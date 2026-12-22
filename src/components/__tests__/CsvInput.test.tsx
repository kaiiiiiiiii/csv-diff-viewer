import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { useState } from "react";
import { CsvInput } from "../CsvInput";
import type { CsvSource } from "../CsvInput";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function setup(initial: CsvSource | null = null) {
  const onChange = vi.fn();
  let replace = (_value: CsvSource | null) => {};
  function Harness() {
    const [value, setValue] = useState(initial);
    replace = setValue;
    return (
      <CsvInput
        title="Source"
        value={value}
        onChange={(next) => {
          onChange(next);
          setValue(next);
        }}
      />
    );
  }
  render(<Harness />);
  const textarea = screen.getByLabelText<HTMLTextAreaElement>("Source content");
  const type = (text: string) =>
    fireEvent.change(textarea, { target: { value: text } });
  return { onChange, textarea, type, replace: (v: CsvSource) => replace(v) };
}

describe("CsvInput", () => {
  it("hands typed text over after a pause", () => {
    vi.useFakeTimers();
    const { onChange, type } = setup();
    type("a");
    type("a,b");
    expect(onChange).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(300));
    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      name: "Manual input",
      text: "a,b",
    });
  });

  it("hands typed text over immediately on blur", () => {
    const { onChange, textarea, type } = setup();
    type("a,b");
    fireEvent.blur(textarea);
    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      name: "Manual input",
      text: "a,b",
    });
  });

  it("lets a value set from outside replace pending typing", () => {
    vi.useFakeTimers();
    const { onChange, textarea, type, replace } = setup();
    type("typed");
    act(() => replace({ name: "example.csv", text: "id" }));
    act(() => void vi.advanceTimersByTime(300));
    expect(onChange).not.toHaveBeenCalled();
    expect(textarea.value).toBe("id");
    expect(screen.getByText("example.csv")).toBeTruthy();
  });

  it("can select the same file twice", async () => {
    const { onChange, textarea } = setup();
    const input = screen.getByLabelText<HTMLInputElement>("Upload Source");
    const file = new File(["a,b"], "data.csv");
    for (let i = 0; i < 2; i++) {
      fireEvent.change(input, { target: { files: [file] } });
      await vi.waitFor(() => expect(onChange).toHaveBeenCalledTimes(i + 1));
      expect(input.value).toBe("");
    }
    expect(textarea.value).toBe("a,b");
  });

  it("does not put large content into the textarea unasked", () => {
    const { textarea } = setup({ name: "big.csv", text: "x".repeat(1 << 21) });
    expect(textarea.value).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "Show anyway" }));
    expect(textarea.value).toHaveLength(1 << 21);
  });
});
