import { describe, expect, it } from "vitest";
import { describeChange } from "./audit";

const person = { full_name: "Nimal", role: "agent", is_active: true };

describe("describeChange", () => {
  it("shows what changed, from what, to what", () => {
    expect(describeChange({
      action: "UPDATE", table_name: "memberships",
      old_data: person, new_data: { ...person, role: "team_leader", is_active: false },
    })).toBe("changed Nimal: role from agent to team leader, access from on to off");
  });

  it("describes tickets, with names instead of ids", () => {
    const ticket = { number: 7, subject: "No internet", status: "new", assigned_to: null, updated_at: "1" };
    const names = new Map([["id-1", "Kamala"]]);
    expect(describeChange({ action: "INSERT", table_name: "tickets", old_data: null, new_data: ticket }))
      .toBe("reported ticket #7: No internet");
    expect(describeChange({
      action: "UPDATE", table_name: "tickets",
      old_data: ticket, new_data: { ...ticket, status: "waiting", assigned_to: "id-1", updated_at: "2" },
    }, names)).toBe("changed ticket #7: status from new to waiting, assigned to from empty to Kamala");
  });

  it("describes joining and invitations", () => {
    const invitation = { email: "a@b.test", role: "agent", accepted_at: null };
    expect(describeChange({ action: "INSERT", table_name: "memberships", old_data: null, new_data: person }))
      .toBe("Nimal joined as agent");
    expect(describeChange({ action: "INSERT", table_name: "invitations", old_data: null, new_data: invitation }))
      .toBe("invited a@b.test as agent");
    expect(describeChange({ action: "UPDATE", table_name: "invitations", old_data: invitation, new_data: { ...invitation, accepted_at: "2026-12-22" } }))
      .toBe("accepted the invitation for a@b.test");
    expect(describeChange({ action: "DELETE", table_name: "invitations", old_data: invitation, new_data: null }))
      .toBe("cancelled the invitation for a@b.test");
  });
});
