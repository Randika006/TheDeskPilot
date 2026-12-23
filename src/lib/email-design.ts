// One design for all our emails. Email programs are old-fashioned, so this uses
// tables, and styles written on each part. Dark mode: Apple Mail uses the rules
// in <style>. Gmail and Outlook choose their own dark colours, and the logo has
// its own background, so it stays readable there too.

const LOGO = "https://thedeskpilot.net/email-logo.png"; // emails need a full public address

export type Email = {
  preview: string; // the grey text next to the subject in an inbox
  title: string;
  text: string[]; // paragraphs
  code?: string; // shown big, to type on the site
  button?: { name: string; url: string };
  notes: string[]; // smaller paragraphs under the button
};

// Turns the characters that mean something in HTML into harmless ones. Company
// names and ticket titles are typed by people, so everything goes through this.
export function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

const FONT = "font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,'Noto Sans Sinhala','Noto Sans Tamil',sans-serif";

export function toHtml({ preview, title, text, code, button, notes }: Email): string {
  const url = button ? escapeHtml(button.url) : "";
  const paragraph = (content: string) =>
    `<p class="ink" style="margin:0 0 16px;${FONT};font-size:16px;line-height:25px;color:#0f172a">${escapeHtml(content)}</p>`;
  const note = (content: string) =>
    `<p class="muted" style="margin:0 0 12px;${FONT};font-size:14px;line-height:21px;color:#475569">${escapeHtml(content)}</p>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(title)}</title>
<style>
:root { color-scheme: light dark; }
@media (prefers-color-scheme: dark) {
  .page { background: #0b1716 !important; }
  .card { background: #13211f !important; border-color: #29403d !important; }
  .ink { color: #f1f5f9 !important; }
  .muted { color: #a8b8b6 !important; }
  .link { color: #5eead4 !important; }
  .button { background: #5eead4 !important; }
  .button a { color: #0b1716 !important; }
}
</style>
</head>
<body class="page" style="margin:0;padding:0;background:#f6f8f8">
<div style="display:none;max-height:0;overflow:hidden">${escapeHtml(preview)}</div>
<table role="presentation" class="page" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f8f8">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td style="padding:0 0 20px">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td><img src="${LOGO}" width="36" height="36" alt="" style="display:block;border:0"></td>
<td class="ink" style="padding-left:10px;${FONT};font-size:18px;font-weight:600;color:#0f172a">DeskPilot</td>
</tr></table>
</td></tr>
<tr><td class="card" style="background:#ffffff;border:1px solid #dbe2e6;border-radius:12px;padding:32px 28px 20px">
<h1 class="ink" style="margin:0 0 16px;${FONT};font-size:24px;line-height:31px;font-weight:600;color:#0f172a">${escapeHtml(title)}</h1>
${text.map(paragraph).join("\n")}${code ? `
<p class="ink" style="margin:8px 0 24px;font-family:Consolas,Menlo,monospace;font-size:34px;line-height:42px;font-weight:700;letter-spacing:6px;color:#0f172a">${escapeHtml(code)}</p>` : ""}${button ? `
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px"><tr>
<td class="button" style="background:#115e59;border-radius:8px"><a href="${url}" style="display:inline-block;padding:13px 24px;${FONT};font-size:16px;font-weight:600;color:#ffffff;text-decoration:none">${escapeHtml(button.name)}</a></td>
</tr></table>` : ""}
${notes.map(note).join("\n")}${button ? `
<p class="muted" style="margin:0 0 12px;${FONT};font-size:14px;line-height:21px;color:#475569">If the button doesn&#39;t work, open this link:<br><a class="link" href="${url}" style="color:#115e59;word-break:break-all">${url}</a></p>` : ""}
</td></tr>
<tr><td style="padding:20px 4px 0">
<p class="muted" style="margin:0;${FONT};font-size:13px;line-height:20px;color:#475569">Sent automatically by DeskPilot. Please don&#39;t answer this email, because nobody reads it. <a class="link" href="https://thedeskpilot.net/privacy" style="color:#115e59">Privacy</a></p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`;
}

// The same email without design, for programs that show only text.
export function toText({ title, text, code, button, notes }: Email): string {
  return [
    title, ...text, ...(code ? [code] : []), ...(button ? [`${button.name}:\n${button.url}`] : []), ...notes,
    "Sent automatically by DeskPilot. Please don't answer this email, because nobody reads it.",
  ].join("\n\n");
}

// Supabase sends these itself. It replaces the parts in {{ }}. The tests write
// them to supabase/email-templates, ready to paste into the dashboard.
export const SUPABASE_EMAILS: Record<string, { subject: string; email: Email }> = {
  // For everybody who is new, also when they start in a company's chat.
  "confirm-sign-up": {
    subject: "{{ .Token }} is your DeskPilot code",
    email: {
      preview: "Please confirm that this email address is yours.",
      title: "Confirm your email address",
      text: ["Welcome to DeskPilot. Please confirm that {{ .Email }} is your address.", "Does the page ask for a code? Type this one. If not, press the button."],
      code: "{{ .Token }}",
      button: { name: "Confirm my address", url: "{{ .ConfirmationURL }}" },
      notes: ["The code and the link work once, and only for a short time.", "If you didn't ask for this, ignore this email. Nothing will happen."],
    },
  },
  // For people who already have an account. In Supabase it is called "Magic Link".
  "login-code": {
    subject: "{{ .Token }} is your DeskPilot code",
    email: {
      preview: "Type this code to open your chat.",
      title: "Your login code",
      text: ["Type this code on the page where you asked for it."],
      code: "{{ .Token }}",
      notes: [
        "The code works once, and only for a short time.",
        "Never give it to anyone, also not to someone who says they work for DeskPilot.",
        "If you didn't ask for it, ignore this email. Nobody can log in without the code.",
      ],
    },
  },
  "reset-password": {
    subject: "Choose a new password",
    email: {
      preview: "Use this link to choose a new DeskPilot password.",
      title: "Choose a new password",
      text: [
        "Someone asked for a new password for {{ .Email }}. If it was you, press the button.",
        "Open it in the same browser where you asked for it. Otherwise it won't work.",
      ],
      button: { name: "Choose a new password", url: "{{ .ConfirmationURL }}" },
      notes: ["The link works once, and only for a short time.", "If it wasn't you, ignore this email. Your password stays the same."],
    },
  },
  "password-changed": {
    subject: "Your password was changed",
    email: {
      preview: "If this was you, there is nothing to do.",
      title: "Your password was changed",
      text: ["The password for {{ .Email }} was just changed. If this was you, there is nothing to do.", "If it wasn't you, choose a new password now."],
      button: { name: "Choose a new password", url: "{{ .SiteURL }}/forgot-password" },
      notes: ["We never ask for your password in an email."],
    },
  },
};
