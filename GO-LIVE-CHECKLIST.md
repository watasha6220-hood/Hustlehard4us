# ✅ Go-Live Checklist

The recovery code is prepared locally. A successful local build does **not** mean the live Vercel, Supabase, or Stripe configuration has changed. Complete these owner-authorized steps separately, and never paste secret values into Git, chat, screenshots, or documentation.

## 0. Credential incident

A previously tracked PowerShell helper contained live-looking Supabase access and owner-account credentials. The current script has been sanitized, but the historical values remain compromised until they are rotated and the authorized history cleanup is complete.

- [ ] Follow [`SECURITY-INCIDENT.md`](SECURITY-INCIDENT.md) to revoke the exposed token and reset the owner password.
- [ ] Review Supabase access and audit logs before applying any live migration.
- [ ] Set replacement credentials only in the local environment or approved secret store.
- [ ] Complete and verify the separately authorized Git-history cleanup before treating the repository as free of the exposed values.

---

## 1. Supabase — database, Auth, and artwork files

### Fresh project
- [ ] Create a project at **supabase.com**.
- [ ] Back up any existing data before running SQL.
- [ ] SQL Editor → run all of `supabase/schema.sql`.
- [ ] Confirm it creates the private `artwork` bucket and separate public `portfolio` bucket.

### Existing project
- [ ] Back up the database and review current policies, payment rows, and storage objects.
- [ ] During an approved maintenance window, run `supabase/migrations/20261125220000_security_remediation.sql` once.
- [ ] Verify anonymous users can submit new unpaid leads/orders but cannot read or update customer data.
- [ ] Verify the owner can read leads and open artwork through short-lived signed URLs.
- [ ] Legacy public artwork URLs stop being public when the bucket becomes private; the admin panel resolves supported legacy Supabase URLs through signed access. Do not make the bucket public again as a shortcut.

### Environment and owner account
- [ ] Project Settings → API → configure `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- [ ] For Stripe only, configure `SUPABASE_SERVICE_ROLE_KEY` as a **server-only** Vercel/environment secret. Never expose it through `NEXT_PUBLIC_*`.
- [ ] Authentication → Users → add the owner's email and a strong unique password.
- [ ] Grant only the intended owner's Auth user the boolean `app_metadata.hh4us_admin=true` through an owner-authorized Supabase Admin API or SQL method. Never use caller-editable `user_metadata`. One SQL form, after replacing the placeholder with the owner's Auth user UUID, is:
  ```sql
  update auth.users
  set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
    || '{"hh4us_admin":true}'::jsonb
  where id = 'REPLACE_WITH_OWNER_AUTH_USER_UUID';
  ```
  This is a live Auth change and requires separate owner authorization. Do not put a real user UUID or credentials in Git.
- [ ] Authentication → Providers → Email → turn OFF public signups. This is defense in depth, not a substitute for the owner claim on existing users.
- [ ] Sign out and back in at `/admin` to refresh the owner's JWT; there is no admin passcode environment variable or demo-storage admin mode.
- [ ] With a separate non-owner Auth test user, verify `/admin` shows Admin access required and direct customer-table/artwork queries return no administrative data. Remove the test user after verification.

## 2. Resend — optional email notifications
- [ ] Sign up at **resend.com** and create an API key.
- [ ] Deploy the included edge function only with owner authorization:
  ```
  npx supabase functions deploy notify-lead --no-verify-jwt
  npx supabase secrets set RESEND_API_KEY=re_xxx OWNER_EMAIL=your@email.com
  ```
- [ ] Supabase Dashboard → Database → Webhooks → create INSERT webhooks for `quotes`, `messages`, `gang_sheets`, and `print3d_orders` pointing to the function URL.
- [ ] Send one authorized test lead and verify both owner and customer email behavior.

## 3. Tawk.to — optional live chat
- [ ] Administration → Chat Widget → locate `https://embed.tawk.to/PROPERTY_ID/WIDGET_ID`.
- [ ] Configure `NEXT_PUBLIC_TAWK_PROPERTY_ID` and `NEXT_PUBLIC_TAWK_WIDGET_ID`.
- [ ] Verify the chat bubble only after the IDs exist.

## 4. Microsoft Clarity — optional analytics
- [ ] Create a Clarity project and configure `NEXT_PUBLIC_CLARITY_ID`.
- [ ] Review privacy/consent requirements before recording real customer sessions.

## 5. Business details and search ownership
- [ ] Verify the displayed business name, address, phone, hours, service claims, turnaround claims, portfolio images, and testimonials with the owner.
- [ ] Verify the exact same business details in Google Business Profile.
- [ ] Search Console → HTML tag verification → configure `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`.
- [ ] Submit `https://YOURDOMAIN.com/sitemap.xml` after deployment.

## 6. Stripe payments — required server and webhook gates

Do not set `NEXT_PUBLIC_STRIPE_ENABLED=1` until the payment schema migration and all server variables are in place.

- [ ] Apply the approved-quote total, immutable checkout snapshot/idempotency columns, payment columns, and unique session indexes from the fresh schema or existing-database migration.
- [ ] Existing unpaid rows with a legacy `stripe_checkout_session_id` but no checkout snapshot require owner reconciliation; the code intentionally blocks them instead of guessing a price from mutable order data. Do not backfill snapshots from current estimates.
- [ ] Configure the Vercel/Node runtime as **Node.js 20.9 or newer**.
- [ ] Configure `NEXT_PUBLIC_SITE_URL=https://YOURDOMAIN.com` (or `APP_URL`) for fixed Stripe return URLs.
- [ ] Configure server-only `STRIPE_SECRET_KEY` and `SUPABASE_SERVICE_ROLE_KEY`.
- [ ] Stripe → Developers → Webhooks → add endpoint `https://YOURDOMAIN.com/api/stripe-webhook`.
- [ ] Subscribe that endpoint to `checkout.session.completed`, `checkout.session.async_payment_succeeded`, and `checkout.session.async_payment_failed`.
- [ ] Copy the endpoint's signing secret into server-only `STRIPE_WEBHOOK_SECRET`.
- [ ] Keep hosted Checkout enabled by default. Embedded Checkout additionally requires `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` and `NEXT_PUBLIC_STRIPE_EMBEDDED_FORM=true`.
- [ ] In Stripe **test mode only**, with explicit owner authorization, test a gang-sheet order, a shop-design 3D order, an owner-approved 50% quote deposit, a declined payment, delayed success, delayed failure and same-order retry, repeated/concurrent checkout clicks, duplicate delivery, and out-of-order failure/success events.
- [ ] Confirm repeated clicks reuse the same open session and snapshot; an ambiguous retry uses the same Stripe idempotency key. Only an expired unpaid session or an exact session with a verified terminal failure can rotate, and a failed retry receives a new idempotency key without changing the amount snapshot.
- [ ] Confirm the signed webhook sets `payment_status=paid`, stores the unique Checkout Session ID and `paid_at`, and does not overwrite the production workflow status. Confirm a verified delayed failure sets `payment_status=failed`, duplicates are idempotent, a stale failure cannot downgrade a paid order, and an exact paid event can win after a failure event.
- [ ] Confirm a paid order cannot open another Checkout Session; an unreserved, different-session, unpaid, or snapshot-mismatched webhook cannot mark an order paid or failed; and a different winning session returns a reconciliation error.
- [ ] Confirm `/pay/success` shows confirmation only after Stripe's paid session exactly matches the persisted paid order binding. Stripe-paid/database-unbound shows Processing, a terminal delayed failure shows Payment Failed with same-order retry (or owner contact for deposits), and a mismatched binding shows Payment Needs Review. For initial gang-sheet and 3D embedded checkout, confirm completion navigates to the checkout `session_id` and immediate/refresh status reaches durable paid or Processing rather than resetting to a fresh order form. For embedded retry, confirm completion navigates to the replacement `session_id` and both immediate status and refresh reach durable paid confirmation; the original session must not be reused for confirmation.
- [ ] Only then set `NEXT_PUBLIC_STRIPE_ENABLED=1`. Swap test keys for live keys and rotate/reconfigure the live webhook secret as a separate authorized launch step.

## 7. Deploy — separate authorization gate
- [ ] Review the complete diff and verify `npm test`, `npm run build`, `npm audit --omit=dev`, and `git diff --check`.
- [ ] Obtain explicit confirmation immediately before any commit or push.
- [ ] Push the reviewed source, then import/select that commit in Vercel.
- [ ] Add required environment values to the intended Vercel environment(s); do not copy local secret files into Git.
- [ ] Confirm the deployed commit and domain, then run only authorized smoke tests.
- [ ] Apply live Supabase/Stripe changes separately; a Vercel deployment does not apply SQL or create webhooks.
