// GET /api/payment-status?session_id=cs_...
// A success message requires both Stripe's paid state and the exact persisted order binding.

import { NextResponse } from "next/server";
import { stripe, isStripeConfigured } from "@/lib/stripe-server";
import { supabaseAdmin, isSupabaseAdminConfigured } from "@/lib/supabase-admin";
import { getCheckoutSnapshot, getPaymentOrderRecord, PaymentOrderError } from "@/lib/stripe-orders";

function attention() {
  return NextResponse.json(
    { paid: false, status: "attention", error: "Payment requires reconciliation" },
    { status: 409 },
  );
}

export async function GET(req) {
  if (!isStripeConfigured || !isSupabaseAdminConfigured || !supabaseAdmin) {
    return NextResponse.json({ error: "Payments not configured" }, { status: 503 });
  }
  const sessionId = new URL(req.url).searchParams.get("session_id");
  if (!sessionId || sessionId.length > 255) {
    return NextResponse.json({ error: "Missing or invalid session_id" }, { status: 400 });
  }

  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    const kind = session.metadata?.kind;
    const orderId = session.metadata?.orderId;
    const payment = await getPaymentOrderRecord(supabaseAdmin, kind, orderId);
    const snapshot = getCheckoutSnapshot(payment.order);

    if (
      session.id !== sessionId ||
      payment.order.stripe_checkout_session_id !== sessionId ||
      session.amount_total !== snapshot.amountCents ||
      session.currency?.toLowerCase() !== snapshot.currency ||
      session.client_reference_id !== orderId
    ) {
      return attention();
    }

    const stripePaid = session.payment_status === "paid";
    const databasePaid = payment.order.payment_status === "paid";
    const databaseFailed = payment.order.payment_status === "failed";
    if (stripePaid && databasePaid) {
      return NextResponse.json({
        paid: true,
        status: "paid",
        amount: snapshot.amountCents / 100,
        description: kind,
      });
    }
    if (databaseFailed) {
      if (!stripePaid && session.status === "complete") {
        return NextResponse.json({ paid: false, status: "failed", kind, orderId });
      }
      return attention();
    }
    if (stripePaid || session.status === "complete") {
      if (databasePaid && !stripePaid) return attention();
      return NextResponse.json({ paid: false, status: "processing" }, { status: 202 });
    }
    if (databasePaid) return attention();
    return NextResponse.json({ paid: false, status: "unpaid" });
  } catch (err) {
    if (err instanceof PaymentOrderError && err.status === 409) return attention();
    if (err instanceof PaymentOrderError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Lookup failed" }, { status: 500 });
  }
}
