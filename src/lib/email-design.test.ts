import { describe, expect, it } from "vitest";
import { SUPABASE_EMAILS, toHtml, toText, type Email } from "./email-design";

const email: Email = {
  preview: "Preview",
  title: `A&B <script>alert("1")</script>`,
  text: [`<a href='https://bad.example'>Click</a>`],
  button: { name: "Open", url: "https://thedeskpilot.net/?a=1&b=2" },
  notes: ["Note"],
};

describe("the email design", () => {
  it("shows what people typed as text, never as HTML", () => {
    const html = toHtml(email);
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<a href='https://bad.example'");
    expect(html).toContain("A&amp;B &lt;script&gt;");
  });

  it("puts the button and the link in both versions", () => {
    expect(toHtml(email).match(/href="https:\/\/thedeskpilot\.net\/\?a=1&amp;b=2"/g)).toHaveLength(2);
    expect(toText(email)).toContain("Open:\nhttps://thedeskpilot.net/?a=1&b=2");
  });

  // Supabase needs these as files. If the design changes on purpose, run
  // "npx vitest run -u", then paste the new files into the dashboard.
  it.each(Object.entries(SUPABASE_EMAILS))("matches supabase/email-templates/%s.html", async (name, { email }) => {
    await expect(toHtml(email)).toMatchFileSnapshot(`../../supabase/email-templates/${name}.html`);
  });
});
