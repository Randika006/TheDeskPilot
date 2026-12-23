import { describe, expect, it } from "vitest";
import { getVisitorHost, isValidCompanySlug, readAddress, suggestSlug } from "./company-address";

const ROOT = "deskpilot.test";

describe("readAddress", () => {
  it("recognises the main website", () => {
    expect(readAddress("deskpilot.test", ROOT)).toEqual({ type: "main" });
    expect(readAddress("www.deskpilot.test", ROOT)).toEqual({ type: "main" });
    expect(readAddress("deskpilot-abc.vercel.app", ROOT)).toEqual({ type: "main" });
  });

  it("finds the company in the subdomain", () => {
    expect(readAddress("dialog.deskpilot.test", ROOT)).toEqual({ type: "company", slug: "dialog" });
    expect(readAddress("DIALOG.deskpilot.test", ROOT)).toEqual({ type: "company", slug: "dialog" });
  });

  it("works on a laptop, where the address has a port", () => {
    expect(readAddress("localhost:3000", "localhost:3000")).toEqual({ type: "main" });
    expect(readAddress("dialog.localhost:3000", "localhost:3000")).toEqual({ type: "company", slug: "dialog" });
  });

  it("rejects addresses that are not ours", () => {
    for (const host of [
      "",
      "evil.com",
      "dialog.evil.com",
      "evildeskpilot.test", // ends with our name but is another domain
      "deskpilot.test.evil.com",
      "a.b.deskpilot.test", // more than one level
      "admin.deskpilot.test", // reserved
    ]) {
      expect(readAddress(host, ROOT), host).toEqual({ type: "unknown" });
    }
  });
});

describe("getVisitorHost", () => {
  it("prefers the address the visitor typed over an internal one", () => {
    expect(getVisitorHost(new Headers({ host: "localhost:3000", "x-forwarded-host": "acme.localhost:3000" }))).toBe("acme.localhost:3000");
    expect(getVisitorHost(new Headers({ host: "acme.localhost:3000" }))).toBe("acme.localhost:3000");
  });
});

describe("isValidCompanySlug", () => {
  it("accepts simple names", () => {
    for (const slug of ["dialog", "sri-lanka-post", "abc", "shop24", "a".repeat(40)]) {
      expect(isValidCompanySlug(slug), slug).toBe(true);
    }
  });

  it("rejects reserved, badly formed, too short and too long names", () => {
    for (const slug of ["www", "api", "ab", "-abc", "abc-", "a b c", "ABC", "a.b", "../x", "a".repeat(41)]) {
      expect(isValidCompanySlug(slug), slug).toBe(false);
    }
  });
});

it("suggests an address for a company name", () => {
  expect(suggestSlug(" Dialog (Pvt) Ltd. ")).toBe("dialog-pvt-ltd");
  expect(suggestSlug("ලංකා")).toBe(""); // the person types one
  expect(suggestSlug("a".repeat(39) + " bc")).toBe("a".repeat(39));
});
