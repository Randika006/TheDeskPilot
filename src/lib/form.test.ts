import { describe, expect, it } from "vitest";
import { cutText, isEmail, makeTitle, readField, readPage, readUploads, safeNext, shortenFileName, toName } from "./form";

describe("makeTitle", () => {
  it("uses the start of the message, cut between two words", () => {
    expect(makeTitle("  No internet\nsince  today ")).toBe("No internet since today");
    expect(makeTitle("one two three four", 10)).toBe("one two…");
    expect(makeTitle("x".repeat(200))).toHaveLength(81);
  });
  it("always gives a title that the database accepts", () => {
    expect(makeTitle("Hi")).toBe("Chat: Hi");
    const title = makeTitle("x".repeat(79) + "😀😀");
    expect(title).toBe("x".repeat(79) + "😀…"); // the emoji is kept whole
  });
});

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

const isWhole = (text: string) => !/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(text);

describe("cutText", () => {
  it("never splits an emoji", () => {
    expect(cutText("ab😀cd", 3)).toBe("ab😀");
    expect(isWhole(cutText("x".repeat(149) + "😀", 150))).toBe(true);
    expect(isWhole(shortenFileName("😀".repeat(120) + ".png"))).toBe(true);
  });
});

describe("toName", () => {
  it("takes the first usable name and cuts it to 80 characters", () => {
    expect(toName("  ", undefined, "a@b.test")).toBe("a@b.test");
    expect(toName("n".repeat(100))).toHaveLength(80);
    expect(toName(null, "")).toBe("Customer");
  });
});

describe("isEmail", () => {
  it("uses the same rule as the database", () => {
    expect(["a@b.co", "first.last@mail.example.lk"].every(isEmail)).toBe(true);
    expect(["a@b", "a b@c.de", "@b.co", "a@b.co,c@d.ef", `${"x".repeat(250)}@b.co`].some(isEmail)).toBe(false);
  });
});

describe("safeNext", () => {
  it("allows only pages of the desk and the superadmin panel", () => {
    expect(safeNext("/desk/tickets/12")).toBe("/desk/tickets/12");
    expect(safeNext("/desk?show=mine")).toBe("/desk?show=mine");
    expect(safeNext("/platform/code")).toBe("/platform/code");
    for (const bad of ["https://evil.test", "//evil.test", "/desk//evil.test", "/desk/../login", "/deskx", "/platformx", "/desk\\evil", 7, undefined]) {
      expect(safeNext(bad), String(bad)).toBeUndefined();
    }
  });
});

describe("readUploads", () => {
  const form = (uploaded?: string) => {
    const data = new FormData();
    if (uploaded !== undefined) data.set("uploaded", uploaded);
    return data;
  };
  it("reads a list of files, and refuses anything else without crashing", () => {
    expect(readUploads(form())).toEqual([]);
    expect(readUploads(form(""))).toEqual([]);
    expect(readUploads(form('[{"path":"a/b/c","name":"x.png","extra":1}]'))).toEqual([{ path: "a/b/c", name: "x.png" }]);
    for (const bad of ["abc", "{}", "null", '[{"path":"a"}]', '[{"path":"a","name":" "}]', JSON.stringify(Array(6).fill({ path: "a", name: "b" }))]) {
      expect(readUploads(form(bad)), bad).toBeNull();
    }
  });
});

describe("readPage", () => {
  it("cleans the search and keeps the page number sensible", () => {
    expect(readPage({ search: " a\u0000b ", page: "2" })).toEqual({ search: "ab", page: 2 });
    expect(readPage({ search: ["x"], page: "-5" })).toEqual({ search: "", page: 1 });
    expect(readPage({ page: "99999" }).page).toBe(1000);
    expect(isWhole(readPage({ search: "x".repeat(149) + "😀" }).search)).toBe(true);
  });
});
