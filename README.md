# Hustlehard4USDesigns

Production website for a custom printing shop in Palmdale, California. It is built with Next.js 16 and the App Router, Tailwind CSS, Framer Motion, Supabase, and optional Stripe payments.

- Live site: [www.hustlehard4usdesigns.com](https://www.hustlehard4usdesigns.com)
- Admin panel: [www.hustlehard4usdesigns.com/admin](https://www.hustlehard4usdesigns.com/admin)
- GitHub repository: [watasha6220-hood/Hustlehard4us](https://github.com/watasha6220-hood/Hustlehard4us)

> 4654 Ave S, Suite #187, Palmdale, CA 93552 · (661) 480-5275

## Current features

- Storefront pages for services, products, recent work, FAQs, service areas, and blog articles
- Quote builder, contact form, email capture, order tracking, Spanish landing and quote journey, and localized shared chrome
- DTF gang-sheet builder with canvas editing, automatic layout, live pricing, and persisted orders
- Interactive 3D-printing configurator and design previews
- Supabase-backed forms, product catalog, portfolio, subscribers, order status, and private artwork storage
- Owner admin panel protected by Supabase Auth and a server-controlled owner claim
- Stripe Checkout and signed webhooks, kept disabled until the production payment setup is complete
- Optional Resend notifications, Tawk.to chat, Microsoft Clarity, PWA manifest and add-to-home-screen support, conversion tracking, and local SEO pages

Production form submissions require Supabase. In local development, form records can use browser demo storage when Supabase keys are absent. Artwork and portfolio uploads still require Supabase Storage.

## Documentation

- [`OWNERS-GUIDE.md`](OWNERS-GUIDE.md): everyday site updates for the owner
- [`GO-LIVE-CHECKLIST.md`](GO-LIVE-CHECKLIST.md): account, database, payment, and security checks
- [`SECURITY-INCIDENT.md`](SECURITY-INCIDENT.md): credential rotation and authorized Git-history cleanup runbook
- [`HOW-TO-SAVE.md`](HOW-TO-SAVE.md): legacy backup and ownership reference
- [`data/site.js`](data/site.js): shared business details and social links

The deployment instructions in this README are the current workflow for this repository. The older manual Vercel-import steps in the linked guides describe a first-time setup and do not apply to the repository's existing Vercel GitHub App connection.

## Run locally

Requires **Node.js 20.9+**, the minimum supported by this Next.js version.

```bash
npm install
npm run dev        # http://localhost:3000
```

Copy `.env.local.example` to `.env.local` and add the services you want to use. Never commit `.env.local`.

Useful commands:

```bash
npm test           # client, component, schema, and server payment tests
npm run lint       # ESLint
npm run build      # production build
npm start          # serve the production build
npm audit --omit=dev
```

## Environment variables

The browser needs these public Supabase values:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

When enabling Stripe, also set the canonical site URL used for payment return URLs:

```dotenv
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

Use `https://www.hustlehard4usdesigns.com` for `NEXT_PUBLIC_SITE_URL` in production. `APP_URL` is accepted as a fallback.

Keep these values server-only:

```dotenv
SUPABASE_SERVICE_ROLE_KEY=
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
```

Never give a secret a `NEXT_PUBLIC_*` name. See [`.env.local.example`](.env.local.example) for the complete list, including optional analytics, chat, and payment variables.

## Connect Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. For a fresh project, run `supabase/schema.sql` in the Supabase SQL Editor. It creates the quote, message, order, catalog, subscriber, storage, RLS, and payment-binding structures.
3. For an existing project, back up the database and review `supabase/migrations/20261125220000_security_remediation.sql` before running it once. Do not rerun the fresh-install schema against an existing database.
4. Add the Supabase URL and anon key to `.env.local` locally and to the Vercel environment for production.
5. Create the owner under **Authentication → Users**, grant the owner claim, and disable public signups as described below.
6. Apply any live SQL changes separately from a Vercel deployment.

Forms and admin data persist in Supabase. Without keys, only local development uses browser demo storage for form records. Artwork and portfolio uploads still require Supabase Storage. Production submissions fail visibly instead of reporting a browser-only save.

## Admin access

Open [www.hustlehard4usdesigns.com/admin](https://www.hustlehard4usdesigns.com/admin) and sign in with the owner email and password managed in Supabase Authentication.

There is no separate admin passcode. Access also requires the server-controlled `app_metadata.hh4us_admin=true` claim. Other authenticated users cannot load administrative data.

Owner setup:

1. Create the owner under **Supabase → Authentication → Users**.
2. Grant the owner claim through an authorized Admin API or SQL method described in [`GO-LIVE-CHECKLIST.md`](GO-LIVE-CHECKLIST.md). Do not use caller-editable `user_metadata`.
3. Disable public email signups under **Authentication → Providers → Email**.
4. Sign out and back in so the session contains the refreshed owner claim.

The dashboard includes:

- **Quotes** with customer contact details, statuses, and owner-approved quote totals
- **Messages** from the contact form
- **Gang Sheets** with DTF layouts and production status
- **3D Prints** with order details and status
- **Products** and **3D Designs** that can be managed without code changes
- **Portfolio** photos and captions
- **Subscribers** with CSV export

## Deploy through GitHub and Vercel

This repository is connected to the Vercel GitHub App. It has no GitHub Actions workflow. A reviewed commit pushed to `master` automatically creates a Vercel Production deployment. The GitHub commit status changes to **Deployment has completed** when the build succeeds.

From a local checkout:

```bash
git status
npm test
npm run lint
npm run build
git diff --check

git add -- path/to/reviewed-file
git commit -m "describe the change"
git push origin master
```

After the push, verify the commit in GitHub and confirm that Vercel reports a successful Production deployment. Then open the live domain and check the changed page.

A Vercel deployment does not apply Supabase SQL, create Stripe webhooks, change environment variables, or deploy Supabase Edge Functions. Those are separate operations listed in [`GO-LIVE-CHECKLIST.md`](GO-LIVE-CHECKLIST.md).

## Project structure

```text
app/
  layout.jsx           # Root layout, navigation, footer, metadata, JSON-LD
  page.jsx             # Home
  services/ shop/      # Service and product pages
  about/ contact/      # Business information and contact form
  quote/               # Quote builder and client flow
  gang-sheet/          # DTF gang-sheet builder
  3d-printing/         # 3D-printing showcase and configurator
  admin/               # Owner dashboard
  work/ track/         # Portfolio and order tracking
  blog/                # Blog index and article pages
  areas/               # Service-area landing pages
  es/                  # Spanish site and quote page
  pay/                 # Payment result pages
  api/                 # Checkout, payment status, and Stripe webhook routes

components/
  Navbar.jsx           # Responsive navigation
  Footer.jsx           # Footer, contact details, and social links
  QuoteWizard.jsx      # Quote form and pricing
  GangSheetBuilder.jsx # DTF canvas editor and automatic layout
  Print3DConfigurator.jsx
  TrackClient.jsx      # Customer order lookup
  WorkGrid.jsx         # Portfolio gallery
  admin/               # Dashboard tabs and catalog managers

lib/
  supabase.js          # Browser Supabase client
  supabase-admin.js    # Server-only Supabase access
  db.js                # Shared data access layer
  stripe-orders.js     # Server-side order and payment binding
  storage.js           # Private and public storage helpers
  admin-auth.js        # Owner-claim authorization

supabase/
  schema.sql           # Fresh-install schema with secure defaults
  migrations/          # Reviewed upgrades for an existing database
  functions/           # Optional email notification function

data/
  site.js              # Business details, hours, social links, promo
  products.js          # Product catalog
  services.js          # Service content
  portfolio.js         # Portfolio items
  posts.js             # Blog articles
  testimonials.js      # Reviews
  faqs.js              # FAQs
  cities.js            # Service-area pages
  printing3d.js        # 3D designs and pricing

public/images/         # Static site imagery
```

## Update site content

Most shared content has a source file:

| Content | File or admin area |
|---|---|
| Business details, hours, social links, promo banner | `data/site.js` |
| Products | Admin panel or `data/products.js` |
| 3D-printing designs | Admin panel or `data/printing3d.js` |
| Recent-work portfolio | Admin panel or `data/portfolio.js` |
| Services | `data/services.js` |
| Testimonials | `data/testimonials.js` |
| FAQs | `data/faqs.js` |
| Service-area pages | `data/cities.js` |
| Blog articles | `data/posts.js` |

Admin changes appear in the site without a code commit. File changes require a reviewed commit and push, which starts the Vercel deployment.

For a static product image, place it in `public/images/products/` and reference it as `/images/products/your-photo.jpg`. Next.js handles image optimization and lazy loading.

## Security and stored data

- Public forms use a honeypot and time gate and write through the shared data layer.
- Supabase Row Level Security limits customer and administrative records.
- Customer artwork belongs in the private `artwork` bucket. The admin panel resolves supported legacy URLs through short-lived signed access.
- Public portfolio images belong in the separate `portfolio` bucket.
- Admin access depends on the server-controlled owner claim, not a browser value or environment passcode.
- Secret keys belong in local environment files and Vercel environment variables, never in Git.

## Stripe payments

The checkout implementation supports hosted Checkout by default and embedded Checkout as an option. It calculates charges from persisted server-side records, stores an immutable amount snapshot and idempotency key, binds signed webhooks to the original order and session, and prevents a paid order from opening another Checkout Session.

Do not enable the payment buttons until the database, environment variables, and webhook are ready. Follow [`GO-LIVE-CHECKLIST.md`](GO-LIVE-CHECKLIST.md), then set:

```dotenv
NEXT_PUBLIC_STRIPE_ENABLED=1
```

The required server settings are `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, and `NEXT_PUBLIC_SITE_URL` (or `APP_URL`). Embedded mode also requires `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` and `NEXT_PUBLIC_STRIPE_EMBEDDED_FORM=true`.

## Optional notifications

The repository includes a Supabase Edge Function for lead notifications. Deploying it, setting its secrets, and creating database webhooks are separate owner-authorized steps. See [`GO-LIVE-CHECKLIST.md`](GO-LIVE-CHECKLIST.md).

Do not deploy the included function yet. Its customer-confirmation templates still contain a previous business phone number. Update those templates to `(661) 480-5275` and review the function before enabling notifications.

## Maintenance note

Next.js 16 currently reports that React 18 support is deprecated and will be removed in Next.js 17. The project still builds on React 18, but the React 19 upgrade should be scheduled before the next major Next.js upgrade.

Last updated: 2026-11-26
