"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import Icon from "@/components/Icons";
import { EmbeddedCheckoutForm } from "@/components/EmbeddedCheckoutForm";
import { site } from "@/data/site";
import { track } from "@/lib/track";
import { startCheckout } from "@/lib/stripe-client";

export default function SuccessClient() {
  const router = useRouter();
  const params = useSearchParams();
  const sessionId = params.get("session_id");
  const [status, setStatus] = useState("loading"); // loading | paid | processing | failed | attention | unknown
  const [details, setDetails] = useState(null);
  const [retryClientSecret, setRetryClientSecret] = useState(null);
  const [retrySessionId, setRetrySessionId] = useState(null);
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState("");

  useEffect(() => {
    if (!sessionId) { setStatus("unknown"); return; }
    fetch(`/api/payment-status?session_id=${encodeURIComponent(sessionId)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.paid === true && d.status === "paid") {
          setDetails(d);
          setStatus("paid");
          track("payment_completed");
        } else if (["processing", "failed", "attention"].includes(d.status)) {
          setDetails(d);
          setStatus(d.status);
        } else setStatus("unknown");
      })
      .catch(() => setStatus("unknown"));
  }, [sessionId]);

  const retryPayment = async () => {
    if (!details?.kind || !details?.orderId || details.kind === "deposit") return;
    setRetrying(true);
    setRetryError("");
    try {
      const result = await startCheckout({ kind: details.kind, orderId: details.orderId });
      if (result.url) {
        window.location.href = result.url;
        return;
      }
      if (result.clientSecret && result.sessionId) {
        setRetrySessionId(result.sessionId);
        setRetryClientSecret(result.clientSecret);
        return;
      }
      throw new Error("Unexpected response from checkout API");
    } catch (err) {
      setRetryError(err.message || "Checkout failed");
    } finally {
      setRetrying(false);
    }
  };

  return (
    <section className="flex min-h-[70vh] items-center justify-center px-4 py-20" aria-live="polite">
      <div className="card w-full max-w-xl p-10 text-center">
        {status === "loading" && <p className="text-zinc-400">Confirming your payment…</p>}

        {status === "paid" && (
          <>
            <span className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-gold-400 text-ink-950">
              <Icon name="check" className="h-8 w-8" />
            </span>
            <h1 className="heading-lg mb-3">Payment Confirmed</h1>
            <p className="mb-2 text-zinc-400">
              {details?.amount ? <>We confirmed your <strong className="text-gold-400">${details.amount.toFixed(2)}</strong> payment.</> : "Your payment is confirmed."}
            </p>
            <p className="mb-8 text-zinc-400">
              Your payment is linked to your order. A Stripe receipt is on its way to your email;
              we&apos;ll review the order and keep you posted. Track it anytime on the{" "}
              <Link href="/track" className="font-bold text-gold-400 hover:underline">order tracker</Link>.
            </p>
          </>
        )}

        {status === "processing" && (
          <>
            <h1 className="heading-lg mb-3">Payment Processing</h1>
            <p className="mb-8 text-zinc-400">
              Stripe reports a completed payment, but we are still linking it to your order.
              Do not pay again. Refresh in a moment; if this message persists, call us at{" "}
              <a href={site.phoneHref} className="font-bold text-gold-400 hover:underline">{site.phone}</a>.
            </p>
          </>
        )}

        {status === "failed" && (
          <>
            {retryClientSecret ? (
              <>
                <h1 className="heading-lg mb-6">Retry Payment</h1>
                <EmbeddedCheckoutForm
                  clientSecret={retryClientSecret}
                  onSuccess={() => {
                    const replacementId = retrySessionId;
                    setRetryClientSecret(null);
                    setRetrySessionId(null);
                    setDetails(null);
                    if (!replacementId) {
                      setStatus("attention");
                      return;
                    }
                    setStatus("loading");
                    router.replace(`/pay/success?session_id=${encodeURIComponent(replacementId)}`);
                  }}
                />
              </>
            ) : (
              <>
                <h1 className="heading-lg mb-3">Payment Failed</h1>
                <p className="mb-8 text-zinc-400">
                  Your delayed payment did not go through, so no payment is confirmed for this order.
                  {details?.kind === "deposit"
                    ? " Contact us for a new deposit link; the owner must approve and create it."
                    : " You can safely try again with the same order and price."}
                </p>
                {details?.kind && details?.orderId && details.kind !== "deposit" && (
                  <button
                    type="button"
                    className="btn-primary mb-6"
                    disabled={retrying}
                    onClick={retryPayment}
                  >
                    {retrying ? "Opening Checkout…" : "Try Payment Again"}
                  </button>
                )}
                {retryError && <p role="alert" className="mb-6 text-sm text-red-300">{retryError}</p>}
              </>
            )}
          </>
        )}

        {status === "attention" && (
          <>
            <h1 className="heading-lg mb-3">Payment Needs Review</h1>
            <p className="mb-8 text-zinc-400">
              We could not match this payment to its order. Do not pay again. Call us at{" "}
              <a href={site.phoneHref} className="font-bold text-gold-400 hover:underline">{site.phone}</a>{" "}
              so we can reconcile it safely.
            </p>
          </>
        )}

        {status === "unknown" && (
          <>
            <h1 className="heading-lg mb-3">Payment Not Confirmed</h1>
            <p className="mb-8 text-zinc-400">
              We couldn&apos;t confirm this payment automatically. If you completed checkout,
              contact us before trying another payment so we can verify it. Call{" "}
              <a href={site.phoneHref} className="font-bold text-gold-400 hover:underline">{site.phone}</a>.
            </p>
          </>
        )}

        <div className="flex justify-center gap-3">
          <Link href="/" className="btn-primary">Back Home</Link>
          <Link href="/track" className="btn-secondary">Track Order</Link>
        </div>
      </div>
    </section>
  );
}
