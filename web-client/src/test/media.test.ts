import { describe, it, expect } from "vitest";
import { initials } from "../utils/media";

describe("initials", () => {
  it("returns uppercase first letters", () => {
    expect(initials("john doe")).toBe("JD");
  });

  it("returns single letter for one word", () => {
    expect(initials("alice")).toBe("A");
  });

  it("handles empty string", () => {
    expect(initials("")).toBe("");
  });

  it("handles single character", () => {
    expect(initials("x")).toBe("X");
  });
});
