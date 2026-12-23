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

  it("describes escalations, categories and reply times", () => {
    const ticket = { number: 7, status: "new", escalation_level: 1, reply_due_at: "x" };
    const names = new Map([["u1", "Kamala"], ["c1", "Bill"]]);
    const link = { user_id: "u1", category_id: "c1" };
    const rule = { priority: "urgent", reply_minutes: 30 };
    expect(describeChange({ action: "UPDATE", table_name: "tickets", old_data: ticket, new_data: { ...ticket, escalation_level: 2 } }))
      .toBe("told the team leader that a reply is overdue on ticket #7");
    expect(describeChange({ action: "INSERT", table_name: "agent_categories", old_data: null, new_data: link }, names)).toBe("Kamala now handles Bill");
    expect(describeChange({ action: "DELETE", table_name: "agent_categories", old_data: link, new_data: null }, names)).toBe("Kamala no longer handles Bill");
    expect(describeChange({ action: "UPDATE", table_name: "reply_rules", old_data: rule, new_data: { ...rule, reply_minutes: 60 } }))
      .toBe("changed the reply time for urgent tickets: minutes from 30 to 60");
  });

  it("names articles without showing their whole text", () => {
    const article = { title: "Red light", body: "A long text" };
    expect(describeChange({ action: "UPDATE", table_name: "articles", old_data: article, new_data: { ...article, body: "Another" } }))
      .toBe("changed the article Red light");
  });

  it("doesn't show internal fields, and says clearly when a category is retired", () => {
    const ticket = { number: 7, status: "open", late_replies: 0 };
    expect(describeChange({ action: "UPDATE", table_name: "tickets", old_data: ticket, new_data: { ...ticket, status: "waiting", late_replies: 1 } }))
      .toBe("changed ticket #7: status from open to waiting");
    const category = { name: "Question", is_active: true };
    expect(describeChange({ action: "UPDATE", table_name: "categories", old_data: category, new_data: { ...category, is_active: false } }))
      .toBe("took the category Question out of use");
  });

  it("describes what a superadmin did", () => {
    const company = { name: "Dialog", paused_at: null, pause_reason: null, ai_enabled: true };
    const paused = { ...company, paused_at: "2026-12-23", pause_reason: "Sending spam" };
    const describeCompany = (old_data: object, new_data: object) =>
      describeChange({ action: "UPDATE", table_name: "companies", old_data: { ...old_data }, new_data: { ...new_data } });
    expect(describeCompany(company, paused)).toBe("paused the company. Reason: Sending spam");
    expect(describeCompany(paused, company)).toBe("opened the company again");
    expect(describeCompany(company, { ...company, ai_enabled: false })).toBe("switched the AI off");
    expect(describeCompany({ ...company, ai_enabled: false }, company)).toBe("switched the AI on");
    expect(describeCompany(company, { ...company, name: "Dialog Axiata" })).toBe("changed Dialog Axiata: name from Dialog to Dialog Axiata");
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
