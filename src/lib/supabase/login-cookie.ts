// How the browser keeps the login. All our addresses share it, so people log in
// once: on thedeskpilot.net, and they are also logged in at their company's
// address. The database still checks their role in each company.

// next.config.ts copies ROOT_DOMAIN here, because the browser needs it too.
const root = process.env.NEXT_PUBLIC_ROOT_DOMAIN || "localhost:3000";
// Browsers don't share cookies between localhost addresses. On a laptop, each
// address keeps its own login.
const isLaptop = root.startsWith("localhost");

export const LOGIN_COOKIE = "deskpilot-login";

export const cookieOptions = {
  name: LOGIN_COOKIE,
  domain: isLaptop ? undefined : `.${root.replace(/:\d+$/, "")}`,
  secure: !isLaptop, // only over https
};
