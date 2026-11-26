# Hustlehard4USDesigns — Custom Printing Website

A mobile-first, SEO-optimized website built with **Next.js 16 (App Router)**, **Tailwind CSS**, and **Framer Motion**.

> 4654 Ave S, Suite #187, Palmdale, CA 93552 · (213) 841-3068

Now with **Supabase backend**, **Admin Panel** (`/admin`), an interactive **Gang Sheet Builder** (`/gang-sheet`), **3D t-shirt preview**, **Lenis smooth scrolling + film grain polish**, **artwork uploads to Supabase Storage**, **Resend email notifications**, and free **Tawk.to chat / Microsoft Clarity** hooks.

> 🚀 **Launching?** Follow `GO-LIVE-CHECKLIST.md` — 5 free signups, ~90 minutes, everything activates via `.env.local` keys.
> 💾 **Saving/owning this?** See `HOW-TO-SAVE.md` — download the zip, push to GitHub, deploy on Vercel.
> 🔒 **Existing database?** Back it up, then review and run `supabase/migrations/20261125220000_security_remediation.sql`. Fresh installs use the secure defaults in `supabase/schema.sql`. Create an owner login, grant its server-controlled `app_metadata.hh4us_admin=true` claim, and disable public signups before opening `/admin`; see `GO-LIVE-CHECKLIST.md`.

### Newest: Stripe payments + Blog
- 💳 **Stripe** (`app/api/checkout`, `lib/stripe-*`): server-priced "Pay Now" checkout for persisted gang-sheet and 3D shop-design orders, owner-authorized 50% quote deposit links, fixed return URLs, and signed webhooks that bind paid sessions to orders. Buttons stay hidden until `NEXT_PUBLIC_STRIPE_ENABLED=1`; live activation also requires the server keys, payment schema, and webhook setup in `GO-LIVE-CHECKLIST.md`.
- 📝 **Blog** (`/blog`, content in `data/posts.js`): 4 pre-written SEO articles (DTG vs screen vs DTF, DTF file prep, shirt cost guide, banner size guide) with Article schema, related posts, and in-article CTAs. Add a post = copy an object in `data/posts.js`.

### Latest additions (all 3 tiers)
- 🇲🇽 **Spanish site**: `/es` + `/es/cotizar` (bilingual quote wizard). Leads tagged `lang:es` → 🇪🇸 badge + Translate button in admin; customer confirmation emails auto-send in Spanish.
- 📸 **Recent Work**: `/work` portfolio page + admin Portfolio tab with direct photo upload to Supabase Storage.
- 📦 **Order tracking**: `/track` — customers check status by email (progress bars from admin statuses).
- 📧 **Email capture**: "10% off first order" bar above footer → Subscribers tab in admin + CSV export.
- 🛡️ **Security defaults**: honeypot + time-gate on public forms, Supabase Auth plus a server-controlled owner claim for admin, locked-down RLS, private customer artwork with short-lived admin URLs, and a narrow tracking RPC.
- ⚡ **Promo banner**: dismissible top bar, edit in `data/site.js` → `promo`.
- 🎟 **Referral field** on quotes (shows with 🎟 in admin).
- 📱 **PWA manifest** (add-to-home-screen), 📊 conversion events (`lib/track.js`), self-hosted fonts via `next/font`, DTF low-res warning + draft autosave in the gang sheet builder.

---

## 🚀 Run Locally

Requires **Node.js 20.9+** (the minimum supported by this Next.js version).

```bash
npm install
npm run dev        # → http://localhost:3000
```

Public forms can run in **development-only demo mode** (browser storage) until you connect Supabase. Production never silently falls back to browser storage, and `/admin` always requires Supabase Auth with the owner claim.

---

## 🗄️ Connect Supabase (go live in ~5 minutes)

1. Create a free project at [supabase.com](https://supabase.com).
2. In the dashboard, open **SQL Editor**, paste the contents of `supabase/schema.sql`, and click **Run**. This creates the lead/order/catalog tables, a private `artwork` bucket, a separate public `portfolio` bucket, secure RLS policies, payment-binding columns, and the tracking RPC. For an existing database, back it up and use `supabase/migrations/20261125220000_security_remediation.sql` instead of rerunning the fresh-install schema.
3. Copy `.env.local.example` → `.env.local` and fill in from **Project Settings → API**:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   NEXT_PUBLIC_SITE_URL=http://localhost:3000
   ```
   Add `SUPABASE_SERVICE_ROLE_KEY` only as a server-side environment variable when enabling Stripe. Never expose it through a `NEXT_PUBLIC_*` variable.
4. In **Authentication → Users**, create the owner account. Using the owner-authorized Admin API/SQL step in `GO-LIVE-CHECKLIST.md`, set only that user's boolean `app_metadata.hh4us_admin=true` (never `user_metadata`). In **Authentication → Providers → Email**, disable public signups.
5. Restart `npm run dev` and sign in at `/admin` with that email and password. Sign out/in after changing the claim so the JWT refreshes.

Quote requests, contact messages, gang-sheet/3D orders, and admin catalog edits now persist in Supabase. Without keys, only local development uses browser demo storage; production submissions fail visibly instead of claiming a browser-only save.

---

## 🛠️ Admin Panel — `/admin`

Supabase Auth email/password dashboard with session restoration and sign-out. Create the owner in Supabase Authentication, grant `app_metadata.hh4us_admin=true`, and disable public signups. Other authenticated users receive no admin data; there is no public passcode or browser-storage admin bypass.

- **Dashboard stats** — lead counts, new items, total pipeline value
- **Quotes tab** — every Quote Builder submission with contact links + status workflow (new → contacted → quoted → won/lost); enter an owner-approved total and save Quoted status before creating a 50% deposit link (the instant estimate is not an approved charge)
- **Messages tab** — contact form messages (new → replied → closed)
- **Gang Sheets tab** — orders with full layout breakdown (every design's size/position) + production status (new → printing → shipped → done)
- **Products tab** — add / edit / hide / delete products **without touching code**. New products appear in the Shop and Home page instantly. Paste an image path (`/images/products/foo.jpg`) or any full image URL, with live preview.

## 🧩 Gang Sheet Builder — `/gang-sheet`

Customer-facing DTF sheet designer:

- 22"-wide canvas with inch grid + foot markers (shared browser/Stripe config in `lib/gang-sheet-pricing.js` → `SHEET`)
- Upload multiple PNG/JPG designs (drag & drop supported)
- Drag to move, gold handle to resize (aspect-locked), rotate 90°, duplicate, delete
- **Auto-Arrange** — shelf-packing algorithm that packs designs tightly to minimize footage
- Live pricing: billed by linear foot in half-foot increments with a minimum charge
- Checkout saves the complete layout to Supabase → shows up in the admin panel ready to print

Verification and production build:

```bash
npm test                 # browser/component/schema tests + Node payment tests
npm run build
npm audit --omit=dev
npm start
```

Deploy in one click on [Vercel](https://vercel.com) (recommended) — just import the repo.

---

## 📁 Project Structure

```
app/
  layout.jsx           # Root layout: navbar, footer, SEO meta, LocalBusiness JSON-LD
  page.jsx             # HOME — hero, services, featured products, how-it-works, testimonials
  globals.css          # Tailwind + brand utility classes (buttons, headings, cards)
  services/page.jsx    # SERVICES — 6 full sections with galleries + CTAs
  shop/page.jsx        # SHOP — filterable product grid + quick view
  about/page.jsx       # ABOUT — story, values, location
  contact/page.jsx     # CONTACT — form, map embed, click-to-call, socials
  quote/               # QUOTE BUILDER — 5-step wizard w/ live pricing
  gang-sheet/page.jsx  # GANG SHEET BUILDER — interactive DTF sheet designer
  3d-printing/         # 3D PRINTING — showcase, per-gram pricing, configurator
  admin/page.jsx       # ADMIN PANEL — leads, orders & product management
  faq/page.jsx         # FAQ — accordion + FAQPage rich-result schema
  areas/               # CITY LANDING PAGES — local SEO (see data/cities.js)
  sitemap.js           # Auto-generated sitemap.xml
  robots.js            # robots.txt

lib/
  supabase.js          # Supabase client (auto demo-mode without keys)
  db.js                # Unified data layer (Supabase ⇄ localStorage)
  useDbProducts.js     # Merges starter catalog + admin-added products

supabase/
  schema.sql           # Fresh-install schema with secure defaults
  migrations/          # Reviewed upgrades for an existing database

components/
  Navbar.jsx           # Sticky responsive nav
  Footer.jsx           # Footer with contact info + hours
  Icons.jsx            # Inline SVG icon set (zero dependencies)
  Section.jsx          # Scroll-reveal animation helpers
  ServiceCard.jsx      # Service preview card
  ProductCard.jsx      # Product card w/ hover + quick view
  QuickViewModal.jsx   # Product quick-view dialog
  ShopGrid.jsx         # Category filter + grid
  FeaturedProducts.jsx # Home page featured section
  Testimonials.jsx     # Auto-rotating review slider
  TrustBadges.jsx      # Trust badge strip
  CTABanner.jsx        # Gold conversion banner
  GallerySlider.jsx    # Image slider w/ thumbnails
  UploadPreview.jsx    # Drag-drop design upload + live shirt/banner mockup
  QuoteWizard.jsx      # Multi-step quote form + bulk pricing calculator
  QuickContact.jsx     # Floating WhatsApp / SMS / Call button
  GangSheetBuilder.jsx # Drag/resize/rotate canvas + auto-arrange + pricing
  admin/AdminPanel.jsx      # Dashboard, tabs, status workflows
  admin/ProductsManager.jsx # No-code product CRUD

data/
  site.js              # ⚙️ Business info (phone, address, hours, socials)
  products.js          # 🛍️ Product catalog (add products here!)
  services.js          # 🖨️ Services content + galleries
  testimonials.js      # ⭐ Customer reviews
  faqs.js              # ❓ FAQ content (feeds page + Google rich results)
  cities.js            # 📍 Service-area cities (each = a landing page)
  printing3d.js        # 🖨️ 3D print designs, materials & per-gram rates

public/images/         # 🖼️ All images live here
```

---

## 🖼️ HOW TO ADD PICTURES (30 seconds)

1. Drop your photo into `public/images/products/` (square ≈1000×1000 looks best; use `.jpg` or `.png`).
2. Reference it anywhere as `/images/products/your-photo.jpg`.

That's it — Next.js `<Image>` handles optimization, lazy-loading, and responsive sizes automatically.

## 🛍️ HOW TO ADD A PRODUCT (60 seconds)

Open `data/products.js`, copy any object in the array, and edit:

```js
{
  id: "trucker-hat",                          // unique, url-safe
  name: "Custom Trucker Hat",
  category: "Apparel",                        // Apparel | Prints | Displays
  price: 19.99,
  priceNote: "from",
  image: "/images/products/trucker-hat.jpg",  // your photo from step above
  badge: "New",                               // or null
  featured: true,                             // true = also shows on Home page
  description: "Foam-front trucker hat with your logo pressed or embroidered.",
  options: ["Embroidery", "DTF Press", "One Size"],
},
```

Save. It automatically appears in the Shop grid, category filters, Quick View, and (if `featured: true`) the Home page. **No component code changes needed.**

Same pattern for **services** (`data/services.js`), **reviews** (`data/testimonials.js`), and **business info** (`data/site.js` — phone, hours, socials, map).

---

## ✨ Features Included

- ✅ 6 pages: Home, Services, Shop, About, Contact, Quote Builder
- ✅ 5-step Quote Wizard with **instant estimate + automatic bulk-discount pricing** (edit rates in `components/QuoteWizard.jsx` → `PRICING` / `TIERS`)
- ✅ **Upload Your Design** with live t-shirt/banner mockup preview (client-side, no backend)
- ✅ Floating **WhatsApp / SMS / Call** quick-contact button
- ✅ Testimonials auto-slider, gallery sliders, Framer Motion scroll reveals
- ✅ Trust badges, CTA banners, marquee strip
- ✅ SEO: per-page meta, Open Graph, LocalBusiness JSON-LD, sitemap.xml, robots.txt
- ✅ Accessible: ARIA roles/labels, keyboard nav, focus rings, skip link
- ✅ Fully responsive, mobile-first

---

## 📧 Email Notifications (optional next step)

Forms already save to Supabase. To also get an email/SMS ping per lead:
- **Supabase Database Webhooks** → trigger on `INSERT` into `quotes` / `gang_sheets` → point at a [Resend](https://resend.com) email function or Twilio SMS.
- Or a Supabase **Edge Function** with a `pg_net` trigger for automated customer confirmation emails.

**Design file uploads:** customer artwork is stored in the private `artwork` bucket as `artwork://...` object references. Authenticated admins receive five-minute signed URLs. Public portfolio photos use the separate `portfolio` bucket; never move customer files into it.

---

## 💳 Stripe Payments (optional)

The included integration supports hosted Checkout by default and embedded Checkout as an option. It recomputes the first charge from persisted orders, stores an immutable amount snapshot and idempotency key, reuses the open session on retries, and rotates only expired unpaid sessions or exact sessions with a verified delayed-payment failure. Failed retries keep the immutable amount and receive a new idempotency key. Quote deposit-link creation requires the owner's Supabase Auth claim plus an owner-approved total with Quoted status; the customer pays the resulting hosted link without an account, and only the owner can replace a failed deposit link. Signed webhooks validate the exact bound session and snapshot, record paid or terminally failed states without allowing a stale failure to overwrite a paid order, and let an exact paid event win if it arrives after a failure event. The success page confirms only after that paid binding is durable. Caller-supplied prices/origins are ignored, and paid orders cannot open new sessions.

Follow `GO-LIVE-CHECKLIST.md` before enabling payment buttons. Required server configuration includes `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, and `NEXT_PUBLIC_SITE_URL` (or `APP_URL`). Embedded mode additionally requires `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` and `NEXT_PUBLIC_STRIPE_EMBEDDED_FORM=true`.

**Shopify-ready:** the product schema mirrors Shopify's — swap `data/products.js` for the Shopify Storefront API (`@shopify/storefront-api-client`) and keep the same `ProductCard`/`ShopGrid` components.

## 🎨 Rebranding

All brand colors live in `tailwind.config.js` (`ink` darks + `gold` accent). Change those hex values to instantly re-skin the whole site. Fonts are set in `app/globals.css` (Archivo / Archivo Black).
# Last updated: 2026-07-24 22:37:25 UTC
