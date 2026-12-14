# AZM Part Time landing page

The one-page site for **parttime.afrizonemart.com**: what Part Time is, how
it works, and where to download the app or sign up on the web.

Plain static files: no build step and no npm packages.

| File | What it is |
|---|---|
| `index.html` | The page. All copy lives here. |
| `styles.css` | Styles. Phone layout is the `max-width:640px` block. |
| `main.js` | Optional extras: nav hairline, phone menu, the phone "Get the app" dock. Holds the `MOTION` kill-switch for animation. |
| `app/` | `/app`, where the QR code and the dock point. Sends Android to Google Play, iPhone to the App Store (or the web sign-up until there is one), computers to `/#get`. |
| `_headers` | Security headers (CSP, HSTS, nosniff) for Cloudflare Pages. |
| `favicon.svg`, `robots.txt`, `sitemap.xml` | |

## Store links

- Google Play: `https://play.google.com/store/apps/details?id=work.afrizone.parttime` (from `app/mobile/app.json`).
- App Store: not live yet. The buttons say "Coming soon". When it is live, set
  `IOS_URL` in `app/go.js` and turn the two `<span class="store soon">` in
  `index.html` into links.

The QR code is an inline SVG of `https://parttime.afrizonemart.com/app`. It only
needs changing if that address changes.

## Preview locally

```sh
npx serve app/web-landing    # or any static server
```

## Deploy (manual, like the portal)

Cloudflare Pages project `afrizone-landing`:

```sh
npx wrangler pages deploy app/web-landing --project-name afrizone-landing --branch main
```

First time only: create the project
(`npx wrangler pages project create afrizone-landing --production-branch main`),
then in the Cloudflare dashboard add the custom domain
`parttime.afrizonemart.com` to it.
