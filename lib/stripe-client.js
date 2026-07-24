export const isStripeEnabled = process.env.NEXT_PUBLIC_STRIPE_ENABLED === "1";

export async function startCheckout({ kind, price, description, email, orderId }) {
  const res = await fetch("/api/checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind, price, description, email, orderId }),
  });
  return res.json(); // Returns { url: string } or { clientSecret: string }
}