// How the browser keeps the login. All our addresses share it, so people log in
// once: on thedeskpilot.net, and they are also logged in at their company's
// address. The database still checks their role in each company.

export const LOGIN_COOKIE = "deskpilot-login";

// Browsers don't share cookies between localhost addresses. On a laptop, each
// address keeps its own login.
export function cookieOptionsFor(rootDomain: string) {
  const isLaptop = rootDomain.startsWith("localhost");
  return {
    name: LOGIN_COOKIE,
    domain: isLaptop ? undefined : `.${rootDomain.replace(/:\d+$/, "")}`,
    secure: !isLaptop, // only over https
  };
}

// next.config.ts copies ROOT_DOMAIN here, because the browser needs it too.
export const cookieOptions = cookieOptionsFor(process.env.NEXT_PUBLIC_ROOT_DOMAIN || "localhost:3000");
