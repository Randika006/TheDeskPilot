# The DeskPilot logo

A speech bubble in the shape of a **D**. Its tail also makes it a **P**. The pointer inside shows direction, like a pilot's. Customer messages, sent to the right place.

| File | Use it for |
|---|---|
| `logo-light.png` | Light backgrounds: slides, documents, video |
| `logo-dark.png` | Dark backgrounds |
| `mark-light.svg`, `mark-dark.svg` | Only the symbol, on light or dark |
| `mark-white.svg` | Only the symbol, on a coloured background or a photo |
| `app-icon.svg`, `app-icon-512.png` | Profile pictures and app icons. Works on every background |

| Colour | Value |
|---|---|
| Teal, on light | `#115e59` |
| Light teal, on dark | `#5eead4` |

**Rules:** leave free space around it, at least a quarter of its height. Never smaller than 16 pixels. Don't stretch or turn it, and don't add shadows or other colours.

The website draws the logo in `src/components/logo.tsx`. The browser icon is `src/app/icon.svg`, and it changes with the light or dark theme of the visitor's device. `src/app/favicon.ico` is for older browsers, `src/app/apple-icon.png` for the home screen of a phone, and `public/email-logo.png` for emails.
