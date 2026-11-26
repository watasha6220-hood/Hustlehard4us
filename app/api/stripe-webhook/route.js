import { NextResponse } from "next/server";
import { stripe, isStripeConfigured } from "@/lib/stripe-server";
import { supabaseAdmin, isSupabaseAdminConfigured } from "@/lib/supabase-admin";
import {
  getCheckoutSnapshot,
  getPaymentOrderRecord,
  PaymentOrderError,
} from "@/lib/stripe-orders";

const PAID_EVENTS = new Set([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
]);
const FAILED_EVENT = "checkout.session.async_payment_failed";

function received() {
  return NextResponse.json({ received: true });
}

function reconciliationError() {
  return new PaymentOrderError("Payment requires reconciliation", 409);
}

export async function POST(req) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (
    !isStripeConfigured ||
    !isSupabaseAdminConfigured ||
    !supabaseAdmin ||
    !webhookSecret
  ) {
    return NextResponse.json({ error: "Webhook not configured" }, { status: 503 });
  }

  const signature = req.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Invalid signature" }, { status: 400 });

  let event;
  try {
    const rawBody = await req.text();
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  const isFailure = event?.type === FAILED_EVENT;
  if (!PAID_EVENTS.has(event?.type) && !isFailure) return received();
  const session = event.data?.object;
  if (isFailure) {
    if (session?.payment_status !== "unpaid" || session.status !== "complete") return received();
  } else if (session?.payment_status !== "paid") {
    return received();
  }

  try {
    const kind = session.metadata?.kind;
    const orderId = session.metadata?.orderId;
    const payment = await getPaymentOrderRecord(supabaseAdmin, kind, orderId);
    const snapshot = getCheckoutSnapshot(payment.order);

    if (
      typeof session.id !== "string" || !session.id || session.id.length > 255 ||
      payment.order.stripe_checkout_session_id !== session.id ||
      session.amount_total !== snapshot.amountCents ||
      session.currency?.toLowerCase() !== snapshot.currency ||
      session.client_reference_id !== orderId
    ) {
      if (payment.order.stripe_checkout_session_id !== session.id) throw reconciliationError();
      throw new PaymentOrderError("Payment validation failed");
    }

    if (payment.order.payment_status === "paid") return received();
    if (isFailure && payment.order.payment_status === "failed") return received();

    const nextStatus = isFailure ? "failed" : "paid";
    const { data: updated, error } = await supabaseAdmin
      .from(payment.table)
      .update({
        payment_status: nextStatus,
        ...(!isFailure && { paid_at: new Date().toISOString() }),
      })
      .eq("id", orderId)
      .eq("stripe_checkout_session_id", session.id)
      .in("payment_status", isFailure ? ["unpaid"] : ["unpaid", "failed"])
      .select("id")
      .maybeSingle();
    if (error) throw new PaymentOrderError("Unable to record payment", 500);

    if (!updated) {
      // A zero-row update is not success. Only an identical terminal bind is idempotent.
      let latest;
      try {
        latest = await getPaymentOrderRecord(supabaseAdmin, kind, orderId);
      } catch {
        throw reconciliationError();
      }
      if (
        [nextStatus, "paid"].includes(latest.order.payment_status) &&
        latest.order.stripe_checkout_session_id === session.id
      ) {
        return received();
      }
      throw reconciliationError();
    }

    return received();
  } catch (err) {
    if (err instanceof PaymentOrderError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
