"use client";

import { useEffect, useMemo, useRef } from "react";
import { loadStripe } from "@stripe/stripe-js";
import { EmbeddedCheckout, EmbeddedCheckoutProvider } from "@stripe/react-stripe-js";

// Initialize Stripe.js once, outside render, as required by Stripe.
const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
const stripePromise = publishableKey ? loadStripe(publishableKey) : null;

export function EmbeddedCheckoutForm({ clientSecret, onSuccess }) {
  const onSuccessRef = useRef(onSuccess);
  useEffect(() => {
    onSuccessRef.current = onSuccess;
  }, [onSuccess]);
  const options = useMemo(() => ({
    clientSecret,
    onComplete: () => onSuccessRef.current?.(),
  }), [clientSecret]);

  if (!stripePromise) {
    return (
      <p role="alert" className="w-full text-sm text-red-300">
        Embedded checkout is not configured. Add the Stripe publishable key or use hosted checkout.
      </p>
    );
  }

  return (
    <div className="w-full text-left" data-testid="embedded-checkout">
      <EmbeddedCheckoutProvider stripe={stripePromise} options={options}>
        <EmbeddedCheckout />
      </EmbeddedCheckoutProvider>
    </div>
  );
}
