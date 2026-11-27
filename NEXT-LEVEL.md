# Next-level roadmap: current audit and remaining work

Reviewed on 2026-11-27 against commit `81122b4` and the live production site. This replaces the earlier roadmap, which predated much of the recovery work.

Status labels:

- **SHIPPED:** implemented and deployed.
- **CODE READY:** implemented in the repository, but the live service still needs owner-authorized setup or verification.
- **PARTIAL:** part of the workflow exists; the customer-facing flow is incomplete.
- **NOT STARTED:** no implementation was found.

## Current handoff

- The scoped Spanish journey shipped in `81122b4c38a91d50964a6af92f8f99ec005e2d62` and was pushed to `origin/master`.
- Vercel Production deployment `8100372657` completed successfully.
- `/es` and `/es/cotizar` are live with Spanish shared chrome, a Spanish quote workflow, and `lang="es"`.
- English routes remain English. Other storefront sections were intentionally left outside the Spanish scope.
- Conversion and source-tree security remediation are **CODE READY** in this branch and are not yet deployed: the quote wizard renders its honeypot, quote-step completion events exist, automatic-discount claims are gone, the Supabase helper is environment-only, and customer-facing phone references are current.
- `SECURITY-INCIDENT.md` documents credential rotation and the separately authorized Git-history cleanup. Rotation, log review, and history cleanup remain owner actions.
- The detailed implementation ledger is `.superpowers/sdd/2026-11-26-spanish-localization/progress.md`. That directory is locally ignored, so this file is the tracked handoff and roadmap.

## Critical security issue — containment outstanding

The published `HEAD` and Git history contain a tracked `supabase_hardening.ps1` with live-looking Supabase access and owner-account credentials. The values are not reproduced in this document. The GitHub repository is public, so the credentials must be treated as compromised even if they appear old.

The current working tree replaces those literals with required environment variables and removes the owner-account block. It also adds `SECURITY-INCIDENT.md`, but that current-tree remediation does not invalidate the historical values.

Remaining owner response:

1. Revoke or rotate the Supabase access token and owner password.
2. Review Supabase access and audit logs for unauthorized use.
3. Keep replacement credentials only in the local environment or an approved secret store.
4. With explicit owner authorization, rewrite the Git history that contains the exposed values and coordinate the force-push.
5. Verify a fresh clone, all rewritten refs, and release artifacts contain no exposed values.

Deleting or sanitizing the file in a new commit does not remove it from Git history. Rotation is required even after history cleanup.

## Priorities

| Rank | Status | Finding | Next action |
|---:|---|---|---|
| 1 | **CRITICAL** | The current tree no longer embeds the exposed credential values, but the published `HEAD` and Git history still do. | Revoke the token, reset the owner password, review access logs, then complete the separately authorized history cleanup. |
| 2 | **CODE READY** | Portfolio, Auth/RLS, order tracking, Stripe, Resend, and Clarity depend on external setup that the repository cannot prove is live. | Run the owner-authorized checks in `GO-LIVE-CHECKLIST.md` and record the results. |
| 3 | **PARTIAL** | Homepage testimonials are static starter records. There is no verified Google-review source, date, or link. | Replace them with owner-verified reviews or label them clearly as sample content. |
| 4 | **PARTIAL** | Spam guards cover contact, subscriber, gang-sheet, 3D, and quote forms. The quote wizard now renders its honeypot and retains its minimum-time check. | Add server-side validation and rate limiting. Turnstile is still optional. |
| 5 | **PARTIAL** | Automatic 10% and `HUSTLE10` claims are removed. Subscriber capture remains, but campaigns and follow-ups do not exist. | Add a simple campaign workflow without promising an unvalidated automatic discount. |
| 6 | **PARTIAL** | Quote-step completion events now exist. Clarity and GA4 hooks remain, but the app bootstraps Clarity only and does not record quote-step abandonment. | Configure Clarity, add GA4 with consent handling, and record abandonment if needed. |
| 7 | **PARTIAL** | Portfolio photos upload directly to Storage. Product and 3D-design editors still require a pasted repository path or URL. | Reuse the Storage upload flow for products and 3D designs. |
| 8 | **PARTIAL** | Referral fields exist in the data model but are not shown to customers. Codes, rewards, and redemption are absent. | Add customer attribution and the repeat-order reward flow if referrals become a priority. |
| 9 | **PARTIAL** | Gang-sheet DPI checks and draft autosave work, but the generic quote upload path lacks them. Tracking uses email only. | Extend upload validation and add an optional human-readable order reference. |
| 10 | **SHIPPED FOR SCOPE** | `/es`, `/es/cotizar`, localized shared chrome, and the two-step quote flow are live. | Keep the current scope. Expand Spanish to other storefront sections only if customer data justifies it. |

## Status of the previous Tier 1 roadmap

| # | Item | Status | Current state | Remaining work |
|---:|---|---|---|---|
| 1 | Spanish site | **SHIPPED FOR SCOPE** | Spanish landing page, quote route, shared chrome, document language, metadata, and service anchors are live. | Other linked sections remain English. |
| 2 | Admin-fed portfolio | **CODE READY** | Portfolio table, RLS, admin CRUD, phone upload, owner guide, and filterable gallery are implemented. Live `/work` still showed sample entries. | Configure Supabase/Storage/owner access and publish real finished-job photos. |
| 3 | Supabase Auth and RLS | **CODE READY** | Email/password auth, server-controlled owner claim, owner-only admin policies, insert-only public lead policies, private artwork, and narrow tracking access are implemented. | Apply and verify the migration, owner account, signup setting, and live policies. |
| 4 | Spam protection | **PARTIAL** | Honeypot and minimum-time checks now cover the quote form and most other forms. | Add server-side validation and rate limiting. Turnstile is optional. |
| 5 | Stripe payments | **CODE READY** | Quote deposits, gang-sheet and 3D checkout, server-side pricing, signed webhooks, and durable payment binding are implemented. The feature flag defaults off. | Complete the production schema, secrets, webhook, test matrix, and feature-flag rollout. |

## Status of the previous Tier 2 roadmap

| # | Item | Status | Current state | Remaining work |
|---:|---|---|---|---|
| 6 | Order tracking | **CODE READY** | `/track` searches quotes, gang sheets, and 3D orders and shows status. It accepts email only. | Verify the live RPC. Add an optional order/reference number if customers need it. |
| 7 | Admin image uploads | **PARTIAL** | Portfolio uploads work from a phone. Product and 3D editors still use pasted paths or URLs. | Add direct uploads to both editors and remove the copy-URL workaround from the owner guide. |
| 8 | Email capture and follow-ups | **PARTIAL** | Footer capture, subscriber persistence, spam checks, success state, and admin CSV export work. The copy now makes no unvalidated automatic-discount promise. | Add campaigns and order follow-ups. |
| 9 | Google Reviews | **NOT STARTED** | The homepage uses static testimonials without Google attribution. | Add verified review name, rating, date, and source link. Start manually before adding an API. |
| 10 | Referral and repeat-customer hook | **PARTIAL** | Referral data plumbing exists in quotes and the admin panel. Customers cannot use it. | Render the field, accept `?ref=` attribution, create codes, and define rewards and redemption. |

## Status of the previous Tier 3 list

| Item | Status | Current state | Remaining work |
|---|---|---|---|
| DTF file checker | **PARTIAL** | Gang-sheet uploads calculate DPI and warn below 150 DPI. | Extend size and image checks to the general quote upload path. |
| Gang-sheet draft saving | **PARTIAL** | Layout items autosave and restore from `localStorage`. | Save contact details, handle image-heavy quota failures, and add an email-my-draft action if needed. |
| PWA/add-to-home-screen | **PARTIAL** | A manifest is linked. | Supply correct 192 and 512 icons, add an Apple touch icon, and add a service worker only if offline use matters. |
| Blog for SEO | **SHIPPED** | Four complete posts, metadata, Article JSON-LD, routes, and sitemap entries exist. | Maintain a publishing cadence. An admin CMS is optional. |
| Gift cards | **NOT STARTED** | No issuance, balance, redemption, expiry, refund, or fulfillment flow exists. | Defer until seasonal demand justifies the workflow. Stripe payment collection is only one part of it. |
| `next/font` self-hosting | **SHIPPED** | Archivo and Archivo Black are self-hosted at build time. | None. |
| Seasonal promo banner | **SHIPPED** | A dismissible banner reads from `data/site.js`, with separate English and Spanish copy and links. | Keep the dates manual or add date rules. Update both locale fields when editing it. |
| Conversion events | **PARTIAL** | Quote, order, contact, subscription, payment, and quote-step completion events use a shared helper. | Configure Clarity, add GA4 bootstrap and consent handling, and track quote-step abandonment if needed. |

## Documentation and content drift

- `README.md` describes the Spanish landing page and shared chrome and links the credential-incident runbook.
- `OWNERS-GUIDE.md` explains the `textEs` and `hrefEs` promo fields so an English-only edit cannot leave an old Spanish promotion live. Its example now matches the current promotion and warns that a displayed code is not applied automatically.
- Customer-facing phone references are consistent now: both `supabase/functions/notify-lead/index.ts` templates, the FAQ answers, and the contact metadata use the current business phone. The canonical value remains in `data/site.js`.
- `supabase_hardening.ps1` now reads credentials from the process environment. The published `HEAD` and Git history still require credential rotation and separately authorized cleanup.
- `UPGRADES.md` is a historical upgrade list. Portfolio, Auth, artwork storage, email capture, fonts, and several other items now have repository implementations.
- `GO-LIVE-CHECKLIST.md` remains the authoritative list for external Supabase, Resend, Tawk.to, Clarity, Stripe, and deployment gates.

## Recommended sequence

1. Revoke the exposed Supabase token, reset the owner password, and investigate their use.
2. Complete the separately authorized Git-history cleanup, then verify a fresh clone and release artifacts.
3. Complete and document the live configuration audit. Keep Stripe disabled until its full test matrix passes.
4. Replace or clearly label the static testimonials, then add genuine Google reviews as they arrive.
5. Add server-side quote validation and rate limiting; Turnstile remains optional.
6. Finish the analytics funnel and direct product-image uploads.
7. Add referrals and repeat-order rewards if the owner wants that business loop.
8. Close the smaller upload, tracking, draft-saving, and PWA gaps.
9. Treat gift cards and full-site Spanish as separate projects with their own scope.
