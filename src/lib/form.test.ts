import { describe, expect, it } from "vitest";
import { readField, shortenFileName } from "./form";

describe("readField", () => {
  it("counts a line break as one character, and trims", () => {
    const form = new FormData();
    form.set("body", "  one\r\ntwo  ");
    expect(readField(form, "body")).toBe("one\ntwo");
    expect(readField(form, "missing")).toBe("");
  });
});

describe("shortenFileName", () => {
  it("keeps short names, and the ending of long ones", () => {
    expect(shortenFileName("router.jpg")).toBe("router.jpg");
    const short = shortenFileName(`${"a".repeat(300)}.jpg`);
    expect(short).toHaveLength(100);
    expect(short.endsWith("….jpg")).toBe(true);
    expect(shortenFileName("b".repeat(300))).toHaveLength(100);
  });
});
