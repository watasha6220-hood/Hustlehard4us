export const isStripeEnabled = process.env.NEXT_PUBLIC_STRIPE_ENABLED === "1";

export async function startCheckout({ kind, orderId, accessToken }) {
  const res = await fetch("/api/checkout", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
    },
    body: JSON.stringify({ kind, orderId }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Checkout failed");
  return data; // Returns { url: string } or { clientSecret: string, sessionId: string }
}
