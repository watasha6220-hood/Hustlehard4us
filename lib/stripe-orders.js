import {
  designs3d,
  designBasePrice,
  MATERIALS_3D,
  PRICING_3D,
} from "@/data/printing3d";
import { priceGangSheetLength, roundGangSheetDimension } from "@/lib/gang-sheet-pricing";

export const PAYMENT_KINDS = new Set(["gang_sheet", "print3d", "deposit"]);

const TABLE_BY_KIND = {
  gang_sheet: "gang_sheets",
  print3d: "print3d_orders",
  deposit: "quotes",
};
const MAX_AMOUNT_CENTS = 1_000_000;
const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;

export class PaymentOrderError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function invalid(message, status = 400) {
  return new PaymentOrderError(message, status);
}

export function validatePaymentReference(kind, orderId) {
  if (!PAYMENT_KINDS.has(kind)) throw invalid("Invalid kind");
  if (typeof orderId !== "string" || !SAFE_ID.test(orderId)) {
    throw invalid("Invalid orderId");
  }
}

function numeric(value, label) {
  if (
    typeof value !== "number" &&
    !(typeof value === "string" && value.trim())
  ) {
    throw invalid(`Invalid ${label}`);
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw invalid(`Invalid ${label}`);
  return parsed;
}

function checkedAmount(amountCents) {
  if (
    !Number.isSafeInteger(amountCents) ||
    amountCents < 500 ||
    amountCents > MAX_AMOUNT_CENTS
  ) {
    throw invalid("Order amount is outside the allowed range");
  }
  return amountCents;
}

function derivedEmail(value) {
  if (typeof value !== "string") return undefined;
  const email = value.trim();
  return email && email.length <= 254 ? email : undefined;
}

function productName(value) {
  const name = String(value || "HH4US Designs order")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return (name || "HH4US Designs order").slice(0, 120);
}

function isRotated(item) {
  const value = item.rotated ?? item.rot;
  return value === true || value === 1 || value === 90 || value === "true" || value === "90";
}

function priceGangSheet(order) {
  if (!Array.isArray(order.items) || order.items.length === 0 || order.items.length > 500) {
    throw invalid("Invalid gang sheet items");
  }

  let usedLength = 0;
  for (const item of order.items) {
    if (!item || typeof item !== "object") throw invalid("Invalid gang sheet items");
    const w = roundGangSheetDimension(numeric(item.w, "item width"));
    const h = roundGangSheetDimension(numeric(item.h, "item height"));
    const x = item.x == null ? 0 : roundGangSheetDimension(numeric(item.x, "item position"));
    const y = roundGangSheetDimension(numeric(item.y, "item position"));
    const rotated = isRotated(item);

    if (
      w < 0.5 || w > 22 || h < 0.5 || h > 22 ||
      x < 0 || y < 0 ||
      x + (rotated ? h : w) > 22.0001
    ) {
      throw invalid("Invalid gang sheet dimensions");
    }

    const itemEnd = y + (rotated ? w : h);
    if (itemEnd > 240.0001) throw invalid("Gang sheet is too long");
    usedLength = Math.max(usedLength, itemEnd);
  }

  const pricing = priceGangSheetLength(usedLength);
  return {
    amountCents: checkedAmount(pricing.amountCents),
    description: productName(`Gang sheet — ${pricing.feet.toFixed(1)} ft`),
    email: derivedEmail(order.email),
  };
}

function normalizeDesign(staticDesign, override) {
  if (!override) return staticDesign;

  const flatPrice = Object.prototype.hasOwnProperty.call(override, "flat_price")
    ? override.flat_price
    : Object.prototype.hasOwnProperty.call(override, "flatPrice")
    ? override.flatPrice
    : staticDesign?.flatPrice ?? null;

  return {
    ...staticDesign,
    ...override,
    id: override.id || staticDesign?.id,
    name: override.name || staticDesign?.name || "3D printed design",
    weightGrams: override.weight_grams ?? override.weightGrams ?? staticDesign?.weightGrams,
    flatPrice,
  };
}

async function pricePrint3d(supabaseAdmin, order) {
  if ((order.mode || "design") !== "design") {
    throw invalid("Uploaded 3D models require a quote");
  }
  const designId = order.design_id ?? order.designId;
  if (typeof designId !== "string" || !SAFE_ID.test(designId)) {
    throw invalid("Invalid 3D design");
  }

  const { data: override, error: designError } = await supabaseAdmin
    .from("designs3d")
    .select("*")
    .eq("id", designId)
    .maybeSingle();
  if (designError) throw invalid("Unable to load 3D design", 500);

  const staticDesign = designs3d.find((design) => design.id === designId);
  const design = normalizeDesign(staticDesign, override);
  if (!design) throw invalid("3D design not found", 404);

  const weightGrams = numeric(design.weightGrams, "design weight");
  if (weightGrams <= 0 || weightGrams > 100_000) throw invalid("Invalid design weight");
  design.weightGrams = weightGrams;
  if (design.flatPrice != null) {
    design.flatPrice = numeric(design.flatPrice, "design price");
    if (design.flatPrice <= 0 || design.flatPrice > 10_000) {
      throw invalid("Invalid design price");
    }
  }

  const materialValue = order.material_id ?? order.materialId ?? order.material;
  const normalizedMaterial = typeof materialValue === "string"
    ? materialValue.trim().toLowerCase()
    : "";
  const material = MATERIALS_3D.find(
    (entry) => entry.id.toLowerCase() === normalizedMaterial || entry.name.toLowerCase() === normalizedMaterial,
  );
  if (!material) throw invalid("Invalid 3D material");

  const quantity = numeric(order.quantity, "quantity");
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10_000) {
    throw invalid("Invalid quantity");
  }

  const unitBase = designBasePrice(design, material);
  if (!Number.isFinite(unitBase) || unitBase <= 0) throw invalid("Invalid 3D price");
  const tier = PRICING_3D.bulkTiers.find((entry) => quantity >= entry.min)
    || PRICING_3D.bulkTiers.at(-1);
  let total = unitBase * (1 - tier.discount) * quantity;
  if (order.rush === true || order.rush === "true" || order.rush === 1) {
    total *= PRICING_3D.rushMultiplier;
  }
  total = Math.max(total, PRICING_3D.minOrder);

  return {
    amountCents: checkedAmount(Math.round(total * 100)),
    description: productName(`${design.name} — 3D print ×${quantity}`),
    email: derivedEmail(order.email),
  };
}

function priceDeposit(order) {
  if (order.status !== "quoted") {
    throw invalid("Quote must be approved with Quoted status before taking a deposit");
  }
  const approvedTotal = numeric(order.approved_total, "approved quote total");
  if (approvedTotal < 10) throw invalid("Approved quote total must be at least $10");
  const amountCents = Math.round(approvedTotal * 50);
  return {
    amountCents: checkedAmount(amountCents),
    description: "Approved custom printing deposit (50%)",
    email: derivedEmail(order.email),
  };
}

export async function getPaymentOrderRecord(supabaseAdmin, kind, orderId) {
  validatePaymentReference(kind, orderId);
  const table = TABLE_BY_KIND[kind];
  const { data: order, error } = await supabaseAdmin
    .from(table)
    .select("*")
    .eq("id", orderId)
    .maybeSingle();

  if (error) throw invalid("Unable to load order", 500);
  if (!order) throw invalid("Order not found", 404);
  return { kind, orderId, table, order, email: derivedEmail(order.email) };
}

export function getCheckoutSnapshot(order) {
  if (
    !Number.isSafeInteger(order.checkout_amount_cents) ||
    order.checkout_amount_cents < 500 ||
    order.checkout_amount_cents > MAX_AMOUNT_CENTS ||
    order.checkout_currency !== "usd" ||
    typeof order.checkout_description !== "string" ||
    !order.checkout_description.trim() ||
    order.checkout_description.length > 120
  ) {
    throw invalid("Checkout reservation requires reconciliation", 409);
  }
  return {
    amountCents: order.checkout_amount_cents,
    currency: order.checkout_currency,
    description: order.checkout_description,
  };
}

export async function getPaymentOrder(supabaseAdmin, kind, orderId) {
  const record = await getPaymentOrderRecord(supabaseAdmin, kind, orderId);
  const { order } = record;
  const pricing = kind === "gang_sheet"
    ? priceGangSheet(order)
    : kind === "print3d"
    ? await pricePrint3d(supabaseAdmin, order)
    : priceDeposit(order);

  return { ...record, ...pricing };
}
