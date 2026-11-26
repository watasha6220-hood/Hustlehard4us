// POST /api/checkout — creates or resumes a server-priced, order-bound Stripe Checkout Session.

import { NextResponse } from "next/server";
import { stripe, isStripeConfigured } from "@/lib/stripe-server";
import { supabaseAdmin, isSupabaseAdminConfigured } from "@/lib/supabase-admin";
import { isHH4USAdmin } from "@/lib/admin-auth";
import {
  getCheckoutSnapshot,
  getPaymentOrder,
  getPaymentOrderRecord,
  PaymentOrderError,
  validatePaymentReference,
} from "@/lib/stripe-orders";

function checkoutOrigin() {
  const value = process.env.NEXT_PUBLIC_SITE_URL || process.env.APP_URL;
  if (!value) return null;
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

function bearerToken(req) {
  const authorization = req.headers.get("authorization") || "";
  const match = authorization.match(/^Bearer\s+([^\s]+)$/i);
  return match?.[1] || null;
}

function newReservation(payment) {
  return {
    checkout_amount_cents: payment.amountCents,
    checkout_currency: "usd",
    checkout_description: payment.description,
    checkout_idempotency_key: `hh4us_${crypto.randomUUID()}`,
  };
}

function reservationKey(order) {
  const key = order.checkout_idempotency_key;
  if (typeof key !== "string" || !key || key.length > 255) {
    throw new PaymentOrderError("Checkout reservation requires reconciliation", 409);
  }
  return key;
}

function validateSession(session, record, snapshot, expectedId) {
  if (
    typeof session?.id !== "string" || !session.id || session.id.length > 255 ||
    (expectedId && session.id !== expectedId) ||
    session.amount_total !== snapshot.amountCents ||
    session.currency?.toLowerCase() !== snapshot.currency ||
    session.client_reference_id !== record.orderId ||
    session.metadata?.kind !== record.kind ||
    session.metadata?.orderId !== record.orderId
  ) {
    throw new PaymentOrderError(
      expectedId ? "Stored checkout requires reconciliation" : "Stripe returned an invalid checkout session",
      expectedId ? 409 : 500,
    );
  }
}

function checkoutResponse(session, embeddedForm) {
  if (embeddedForm) {
    if (!session.client_secret) throw new PaymentOrderError("Checkout cannot be resumed", 500);
    return NextResponse.json({ clientSecret: session.client_secret, sessionId: session.id });
  }
  if (!session.url) throw new PaymentOrderError("Checkout cannot be resumed", 500);
  return NextResponse.json({ url: session.url });
}

async function expireQuietly(sessionId) {
  try {
    if (typeof stripe.checkout.sessions.expire === "function") {
      await stripe.checkout.sessions.expire(sessionId);
    }
  } catch {
    // The database remains blocked for reconciliation; never create another payable session here.
  }
}

async function createOrResumeSession(initialRecord, embeddedForm, origin) {
  let record = initialRecord;

  // A small bounded loop handles concurrent reservations and safe session rotation.
  for (let attempt = 0; attempt < 6; attempt += 1) {
    if (record.order.payment_status === "paid") {
      throw new PaymentOrderError("Order has already been paid", 409);
    }

    if (record.order.stripe_checkout_session_id) {
      const expectedId = record.order.stripe_checkout_session_id;
      const snapshot = getCheckoutSnapshot(record.order);
      const session = await stripe.checkout.sessions.retrieve(expectedId);
      validateSession(session, record, snapshot, expectedId);

      if (session.payment_status === "paid") {
        throw new PaymentOrderError("Payment is awaiting confirmation", 409);
      }
      const canResume = record.order.payment_status === "unpaid" && session.status === "open";
      if (canResume) return checkoutResponse(session, embeddedForm);

      const canRotateExpired = record.order.payment_status === "unpaid" && session.status === "expired";
      const canRetryFailed = record.order.payment_status === "failed" && session.status === "complete";
      if (!canRotateExpired && !canRetryFailed) {
        throw new PaymentOrderError("Payment is processing or checkout is closed", 409);
      }

      // Replace only an expired unpaid session or a verified terminal failure.
      // Keep the original amount snapshot, but never reuse the old idempotency key.
      const replacement = {
        ...snapshot,
        checkout_idempotency_key: `hh4us_${crypto.randomUUID()}`,
      };
      const values = {
        payment_status: "unpaid",
        checkout_amount_cents: replacement.amountCents,
        checkout_currency: replacement.currency,
        checkout_description: replacement.description,
        checkout_idempotency_key: replacement.checkout_idempotency_key,
        stripe_checkout_session_id: null,
      };
      const { data: rotated, error } = await supabaseAdmin
        .from(record.table)
        .update(values)
        .eq("id", record.orderId)
        .eq("payment_status", record.order.payment_status)
        .eq("stripe_checkout_session_id", expectedId)
        .select("*")
        .maybeSingle();
      if (error) throw new PaymentOrderError("Unable to rotate checkout reservation", 500);
      record = rotated
        ? { ...record, order: rotated }
        : await getPaymentOrderRecord(supabaseAdmin, record.kind, record.orderId);
      continue;
    }

    if (!record.order.checkout_idempotency_key) {
      // No Stripe call has a reservation key yet, so it is safe to establish the snapshot.
      const priced = await getPaymentOrder(supabaseAdmin, record.kind, record.orderId);
      const { data: reserved, error } = await supabaseAdmin
        .from(record.table)
        .update(newReservation(priced))
        .eq("id", record.orderId)
        .eq("payment_status", "unpaid")
        .is("stripe_checkout_session_id", null)
        .is("checkout_idempotency_key", null)
        .select("*")
        .maybeSingle();
      if (error) throw new PaymentOrderError("Unable to reserve checkout", 500);
      if (!reserved) {
        record = await getPaymentOrderRecord(supabaseAdmin, record.kind, record.orderId);
        continue;
      }
      record = { ...priced, order: reserved };
    }

    const snapshot = getCheckoutSnapshot(record.order);
    const idempotencyKey = reservationKey(record.order);
    const binding = { kind: record.kind, orderId: record.orderId };
    const session = await stripe.checkout.sessions.create({
      ...(embeddedForm
        ? {
            ui_mode: "embedded_page",
            return_url: `${origin}/pay/success?session_id={CHECKOUT_SESSION_ID}`,
          }
        : {
            success_url: `${origin}/pay/success?session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${origin}/pay/cancelled`,
          }),
      mode: "payment",
      customer_email: record.email,
      line_items: [
        {
          price_data: {
            currency: snapshot.currency,
            unit_amount: snapshot.amountCents,
            product_data: { name: snapshot.description },
          },
          quantity: 1,
        },
      ],
      client_reference_id: record.orderId,
      metadata: binding,
      payment_intent_data: { metadata: binding },
    }, { idempotencyKey });
    validateSession(session, record, snapshot);

    const { data: bound, error } = await supabaseAdmin
      .from(record.table)
      .update({ stripe_checkout_session_id: session.id })
      .eq("id", record.orderId)
      .eq("payment_status", "unpaid")
      .is("stripe_checkout_session_id", null)
      .eq("checkout_idempotency_key", idempotencyKey)
      .select("id")
      .maybeSingle();
    if (error) throw new PaymentOrderError("Unable to bind checkout session", 500);

    if (!bound) {
      let latest;
      try {
        latest = await getPaymentOrderRecord(supabaseAdmin, record.kind, record.orderId);
      } catch {
        await expireQuietly(session.id);
        throw new PaymentOrderError("Checkout requires reconciliation", 409);
      }
      if (latest.order.stripe_checkout_session_id === session.id) {
        if (latest.order.payment_status === "paid") {
          throw new PaymentOrderError("Order has already been paid", 409);
        }
        return checkoutResponse(session, embeddedForm);
      }
      // Do not leave an unbound, payable session behind after losing a binding race.
      await expireQuietly(session.id);
      throw new PaymentOrderError("Checkout requires reconciliation", 409);
    }

    return checkoutResponse(session, embeddedForm);
  }

  throw new PaymentOrderError("Checkout reservation is contended; please retry", 409);
}

export async function POST(req) {
  if (!isStripeConfigured || !isSupabaseAdminConfigured || !supabaseAdmin) {
    return NextResponse.json({ error: "Payments not configured" }, { status: 503 });
  }
  const origin = checkoutOrigin();
  if (!origin) {
    return NextResponse.json({ error: "Checkout return URL not configured" }, { status: 503 });
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    // Deliberately ignore every caller-supplied field other than the reference.
    const { kind, orderId } = body || {};
    validatePaymentReference(kind, orderId);

    if (kind === "deposit") {
      const token = bearerToken(req);
      if (!token) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
      const { data, error } = await supabaseAdmin.auth.getUser(token);
      if (error || !data?.user) {
        return NextResponse.json({ error: "Invalid authentication" }, { status: 401 });
      }
      if (!isHH4USAdmin(data.user)) {
        return NextResponse.json({ error: "Owner access required" }, { status: 403 });
      }
    }

    const record = await getPaymentOrderRecord(supabaseAdmin, kind, orderId);
    const embeddedForm = process.env.NEXT_PUBLIC_STRIPE_EMBEDDED_FORM === "true";
    return await createOrResumeSession(record, embeddedForm, origin);
  } catch (err) {
    if (err instanceof PaymentOrderError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Checkout failed" }, { status: 500 });
  }
}
