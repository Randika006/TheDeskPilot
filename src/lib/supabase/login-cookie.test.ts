import { describe, expect, it } from "vitest";
import { cookieOptionsFor } from "./login-cookie";

describe("the login cookie", () => {
  it("is shared by every address of the real domain, and only sent over https", () => {
    expect(cookieOptionsFor("thedeskpilot.net")).toEqual({ name: "deskpilot-login", domain: ".thedeskpilot.net", secure: true });
    expect(cookieOptionsFor("deskpilot.test:8443").domain).toBe(".deskpilot.test");
  });

  it("belongs to one address on a laptop, where browsers can't share it", () => {
    expect(cookieOptionsFor("localhost:3000")).toEqual({ name: "deskpilot-login", domain: undefined, secure: false });
  });
});
