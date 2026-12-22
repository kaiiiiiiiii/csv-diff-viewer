import { decodeText } from "../read-file";

describe("decodeText", () => {
  it("reads UTF-8 and drops its byte order mark", () => {
    const bytes = new TextEncoder().encode("\ufeffname\nJöhn");
    expect(decodeText(bytes)).toBe("name\nJöhn");
  });

  it("falls back to Windows-1252", () => {
    // "J\xF6rg;5\x80" is not valid UTF-8
    const bytes = new Uint8Array([0x4a, 0xf6, 0x72, 0x67, 0x3b, 0x35, 0x80]);
    expect(decodeText(bytes)).toBe("Jörg;5€");
  });

  it("reads UTF-16 with a byte order mark", () => {
    expect(decodeText(new Uint8Array([0xff, 0xfe, 0x61, 0, 0x62, 0]))).toBe(
      "ab",
    );
  });
});
