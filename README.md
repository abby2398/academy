# Abbytes Academy (academy.abbytes.in)

Static site: plain HTML, CSS and JavaScript. No build step. Backend: Supabase free tier.

## Structure
```
index.html            Landing page (all SEO content is in the HTML itself)
css/styles.css        Design tokens + components
js/config.js          Supabase URL + anon key (you fill this in)
js/progress.js        Local-first progress store (works without login)
js/auth.js            Sign in / sign up / reset + sync to Supabase
js/app.js             Lab demo, filters, tabs, progress UI
supabase/schema.sql   Tables + Row Level Security
assets/               favicon, og-image
topics/               (next) one page per OWASP lesson
```

## Setup in 5 steps
1. Supabase: create a new project (or reuse your DPDP one, tables are separate).
2. SQL Editor: paste and run `supabase/schema.sql`.
3. Project Settings > API: copy the Project URL and anon public key into `js/config.js`.
4. Authentication > URL Configuration: set Site URL to `https://academy.abbytes.in`
   and add it (plus `http://localhost:5500` for testing) to Redirect URLs.
5. Authentication > Providers > Email: keep "Confirm email" on for production.

## Test locally
`python3 -m http.server 5500` inside this folder, then open http://localhost:5500

## Deploy later
Any static host works (Cloudflare Pages, Netlify, GitHub Pages). Point the
`academy` CNAME record in your abbytes.in DNS to the host. Replace
`assets/og-image.png` with a branded 1200x630 image when you have one.
