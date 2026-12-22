# Going live

Do these in order. Steps 1 to 3 need your own accounts.

1. **GitHub:** push this project to a repository.
2. **Vercel:** choose Add New > Project, import the repository, and add the environment variable `ROOT_DOMAIN` set to `thedeskpilot.net` (no `https://`). Deploy. The `.vercel.app` address shows the main website.
3. **Domain:** in the Vercel project, open Settings > Domains and add both `thedeskpilot.net` and `*.thedeskpilot.net`. At the company where you bought the domain, change the nameservers to `ns1.vercel-dns.com` and `ns2.vercel-dns.com`. This can take hours.
4. **Check company addresses:** open `https://test.thedeskpilot.net`. It should say "Support desk: test" with a padlock in the browser.
5. **Check automatic updates:** push a small change, then open `/api/health` on the live site. `version` should match the new commit on GitHub.

If you change `ROOT_DOMAIN` in Vercel, redeploy so it takes effect.
