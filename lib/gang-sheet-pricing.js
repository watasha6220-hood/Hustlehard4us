// Single pricing authority for the browser estimate and server-side Stripe charge.
export const SHEET = Object.freeze({
  widthIn: 22,
  maxLengthIn: 240,
  minItemIn: 0.5,
  maxItemIn: 22,
  pricePerFoot: 7.99,
  minimumFeet: 2,
  roundToFt: 0.5,
});

export function roundGangSheetDimension(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Number(number.toFixed(2)) : number;
}

export function priceGangSheetLength(usedLengthIn, pricing = SHEET) {
  const length = Number(usedLengthIn);
  if (!Number.isFinite(length) || length < 0) throw new Error("Invalid gang sheet length");
  if (!length) return { feet: 0, total: 0, amountCents: 0 };

  const rawFeet = length / 12;
  const feet = Math.max(
    pricing.minimumFeet,
    Math.ceil(rawFeet / pricing.roundToFt - 1e-10) * pricing.roundToFt,
  );
  const amountCents = Math.round(feet * pricing.pricePerFoot * 100);
  return { feet, total: amountCents / 100, amountCents };
}
