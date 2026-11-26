import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createSession: vi.fn(),
  retrieveSession: vi.fn(),
  constructEvent: vi.fn(),
  from: vi.fn(),
  getUser: vi.fn(),
}));

vi.mock("@/lib/stripe-server", () => ({
  stripe: {
    checkout: { sessions: { create: mocks.createSession, retrieve: mocks.retrieveSession } },
    webhooks: { constructEvent: mocks.constructEvent },
  },
  isStripeConfigured: true,
}));

vi.mock("@/lib/supabase-admin", () => ({
  supabaseAdmin: {
    from: mocks.from,
    auth: { getUser: mocks.getUser },
  },
  isSupabaseAdminConfigured: true,
}));

import { POST as checkoutPOST } from "@/app/api/checkout/route";
import { POST as webhookPOST } from "@/app/api/stripe-webhook/route";
import { GET as paymentStatusGET } from "@/app/api/payment-status/route";
import { startCheckout } from "@/lib/stripe-client";

let tables;
let updates;
let beforeUpdate;
let stripeSessions;
let idempotentSessions;
let idempotentPayloads;
let sessionCounter;

function queryFor(table) {
  let patch;
  const filters = [];
  const matches = (row) => filters.every(({ field, operator, value }) => {
    if (operator === "is") return value === null ? row[field] == null : row[field] === value;
    if (operator === "neq") return row[field] !== value;
    if (operator === "in") return value.includes(row[field]);
    return row[field] === value;
  });
  const read = () => ({
    data: (tables[table] || []).find(matches) || null,
    error: null,
  });
  const applyUpdate = () => {
    const row = (tables[table] || []).find(matches);
    if (row && patch) {
      Object.assign(row, patch);
      updates.push({ table, id: row.id, patch });
      return { data: row, error: null };
    }
    return { data: null, error: null };
  };
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn((field, value) => {
      filters.push({ field, operator: "eq", value });
      return query;
    }),
    is: vi.fn((field, value) => {
      filters.push({ field, operator: "is", value });
      return query;
    }),
    neq: vi.fn((field, value) => {
      filters.push({ field, operator: "neq", value });
      return query;
    }),
    in: vi.fn((field, value) => {
      filters.push({ field, operator: "in", value });
      return query;
    }),
    maybeSingle: vi.fn(() => Promise.resolve(patch ? applyUpdate() : read())),
    update: vi.fn((value) => {
      patch = value;
      beforeUpdate?.();
      return query;
    }),
    then(onFulfilled, onRejected) {
      return Promise.resolve(patch ? applyUpdate() : read()).then(onFulfilled, onRejected);
    },
  };
  return query;
}

function checkoutRequest(body, headers = {}) {
  return {
    headers: new Headers({ origin: "https://attacker.example", ...headers }),
    json: vi.fn().mockResolvedValue(body),
  };
}

function webhookRequest(rawBody = "{\"id\":\"evt_test\"}") {
  return {
    headers: new Headers({ "stripe-signature": "sig_test" }),
    text: vi.fn().mockResolvedValue(rawBody),
  };
}

function gangOrder() {
  return {
    id: "gang-1",
    items: [{ w: 6, h: 6, x: 0, y: 0, rotated: false }],
    price: 0.01,
    email: "persisted@example.test",
    status: "new",
    payment_status: "unpaid",
  };
}

function printOrder() {
  return {
    id: "print-order-1",
    mode: "design",
    design_id: "crowned-dragon",
    material: "PLA",
    quantity: 1,
    rush: false,
    price: 0.01,
    email: "print@example.test",
    status: "new",
    payment_status: "unpaid",
  };
}

function paidSession(overrides = {}) {
  return {
    id: "cs_valid",
    payment_status: "paid",
    amount_total: 1598,
    currency: "usd",
    client_reference_id: "gang-1",
    metadata: { kind: "gang_sheet", orderId: "gang-1" },
    ...overrides,
  };
}

beforeEach(() => {
  tables = {
    gang_sheets: [gangOrder()],
    print3d_orders: [printOrder()],
    quotes: [{
      id: "quote-1",
      estimate: 40,
      price: 0.01,
      email: "quote@example.test",
      status: "new",
      payment_status: "unpaid",
    }],
    designs3d: [],
  };
  updates = [];
  beforeUpdate = null;
  stripeSessions = new Map();
  idempotentSessions = new Map();
  idempotentPayloads = new Map();
  sessionCounter = 0;
  mocks.from.mockImplementation(queryFor);
  mocks.createSession.mockImplementation((payload, options = {}) => {
    const idempotencyKey = options.idempotencyKey;
    if (idempotencyKey && idempotentSessions.has(idempotencyKey)) {
      if (idempotentPayloads.get(idempotencyKey) !== JSON.stringify(payload)) {
        const conflict = new Error("Keys for idempotent requests can only be used with the same parameters");
        conflict.type = "StripeIdempotencyError";
        return Promise.reject(conflict);
      }
      return Promise.resolve(idempotentSessions.get(idempotencyKey));
    }
    sessionCounter += 1;
    const id = sessionCounter === 1 ? "cs_valid" : `cs_valid_${sessionCounter}`;
    const session = {
      id,
      url: `https://checkout.stripe.test/${id}`,
      client_secret: `client_secret_${id}`,
      status: "open",
      payment_status: "unpaid",
      amount_total: payload.line_items[0].price_data.unit_amount,
      currency: payload.line_items[0].price_data.currency,
      client_reference_id: payload.client_reference_id,
      metadata: payload.metadata,
    };
    stripeSessions.set(id, session);
    if (idempotencyKey) {
      idempotentSessions.set(idempotencyKey, session);
      idempotentPayloads.set(idempotencyKey, JSON.stringify(payload));
    }
    return Promise.resolve(session);
  });
  mocks.retrieveSession.mockImplementation((id) => {
    const session = stripeSessions.get(id);
    if (!session) {
      const missing = new Error("No such Checkout Session");
      missing.code = "resource_missing";
      return Promise.reject(missing);
    }
    return Promise.resolve(session);
  });
  mocks.getUser.mockResolvedValue({ data: { user: { id: "admin-1", app_metadata: { hh4us_admin: true } } }, error: null });
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://shop.example.test");
  vi.stubEnv("APP_URL", "");
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_test");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("server-authoritative checkout", () => {
  it("ignores manipulated prices, identity fields, and origin", async () => {
    tables.gang_sheets[0].items = [{ w: 12, h: 22, x: 0, y: 3, rotated: false }];
    tables.gang_sheets[0].price = 99999;

    const res = await checkoutPOST(checkoutRequest({
      kind: "gang_sheet",
      orderId: "gang-1",
      price: 0.01,
      description: "Attacker product",
      email: "attacker@example.test",
    }, { origin: "https://attacker.example" }));

    expect(res.status).toBe(200);
    const payload = mocks.createSession.mock.calls[0][0];
    expect(payload.line_items[0].price_data.unit_amount).toBe(1998);
    expect(payload.line_items[0].price_data.product_data.name).toBe("Gang sheet — 2.5 ft");
    expect(payload.customer_email).toBe("persisted@example.test");
    expect(payload.success_url).toBe("https://shop.example.test/pay/success?session_id={CHECKOUT_SESSION_ID}");
    expect(payload.cancel_url).toBe("https://shop.example.test/pay/cancelled");
    expect(payload.client_reference_id).toBe("gang-1");
    expect(payload.metadata).toEqual({ kind: "gang_sheet", orderId: "gang-1" });
    expect(payload.payment_intent_data.metadata).toEqual({ kind: "gang_sheet", orderId: "gang-1" });
  });

  it("charges the same rounded layout that the browser persists at a pricing boundary", async () => {
    tables.gang_sheets[0].items = [{ w: 6, h: 22, x: 0, y: 2.004, rotated: false }];

    const res = await checkoutPOST(checkoutRequest({ kind: "gang_sheet", orderId: "gang-1" }));

    expect(res.status).toBe(200);
    const payload = mocks.createSession.mock.calls[0][0];
    expect(payload.line_items[0].price_data.unit_amount).toBe(1598);
    expect(payload.line_items[0].price_data.product_data.name).toBe("Gang sheet — 2.0 ft");
  });

  it("uses embedded_page mode and its return URL when embedded checkout is enabled", async () => {
    vi.stubEnv("NEXT_PUBLIC_STRIPE_EMBEDDED_FORM", "true");

    const res = await checkoutPOST(checkoutRequest({ kind: "gang_sheet", orderId: "gang-1" }));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ clientSecret: "client_secret_cs_valid", sessionId: "cs_valid" });
    const payload = mocks.createSession.mock.calls[0][0];
    expect(payload.ui_mode).toBe("embedded_page");
    expect(payload.return_url).toBe("https://shop.example.test/pay/success?session_id={CHECKOUT_SESSION_ID}");
    expect(payload.success_url).toBeUndefined();
    expect(payload.cancel_url).toBeUndefined();
  });

  it("reuses one open session and its immutable amount for duplicate checkout clicks", async () => {
    const first = await checkoutPOST(checkoutRequest({ kind: "gang_sheet", orderId: "gang-1" }));
    const firstBody = await first.json();
    tables.gang_sheets[0].items = [{ w: 22, h: 22, x: 0, y: 200, rotated: false }];
    const second = await checkoutPOST(checkoutRequest({ kind: "gang_sheet", orderId: "gang-1" }));

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual(firstBody);
    expect(mocks.createSession).toHaveBeenCalledTimes(1);
    expect(tables.gang_sheets[0]).toMatchObject({
      stripe_checkout_session_id: "cs_valid",
      checkout_amount_cents: 1598,
      checkout_currency: "usd",
    });
    expect(mocks.createSession.mock.calls[0][1].idempotencyKey).toEqual(expect.any(String));
  });

  it("reuses the same reservation and idempotency key after an ambiguous create failure", async () => {
    mocks.createSession.mockImplementationOnce(() => Promise.reject(new Error("network status unknown")));
    const failed = await checkoutPOST(checkoutRequest({ kind: "gang_sheet", orderId: "gang-1" }));
    const retry = await checkoutPOST(checkoutRequest({ kind: "gang_sheet", orderId: "gang-1" }));

    expect(failed.status).toBe(500);
    expect(retry.status).toBe(200);
    expect(mocks.createSession).toHaveBeenCalledTimes(2);
    const firstKey = mocks.createSession.mock.calls[0][1]?.idempotencyKey;
    const secondKey = mocks.createSession.mock.calls[1][1]?.idempotencyKey;
    expect(firstKey).toEqual(expect.any(String));
    expect(secondKey).toBe(firstKey);
  });

  it("serializes concurrent checkout requests onto one idempotent session", async () => {
    const responses = await Promise.all([
      checkoutPOST(checkoutRequest({ kind: "gang_sheet", orderId: "gang-1" })),
      checkoutPOST(checkoutRequest({ kind: "gang_sheet", orderId: "gang-1" })),
    ]);

    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    const bodies = await Promise.all(responses.map((response) => response.json()));
    expect(bodies[0]).toEqual(bodies[1]);
    const keys = mocks.createSession.mock.calls.map((call) => call[1]?.idempotencyKey);
    expect(keys.every(Boolean)).toBe(true);
    expect(new Set(keys).size).toBe(1);
    expect(new Set(mocks.createSession.mock.calls.map((call) => call[0].line_items[0].price_data.unit_amount))).toEqual(new Set([1598]));
    expect(tables.gang_sheets[0].stripe_checkout_session_id).toBe("cs_valid");
  });

  it("does not create another checkout session for an already-paid order", async () => {
    tables.gang_sheets[0].payment_status = "paid";
    tables.gang_sheets[0].stripe_checkout_session_id = "cs_already_paid";

    const res = await checkoutPOST(checkoutRequest({ kind: "gang_sheet", orderId: "gang-1" }));

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "Order has already been paid" });
    expect(mocks.createSession).not.toHaveBeenCalled();
  });

  it("does not invent a paid result for a stored session unknown to Stripe", async () => {
    Object.assign(tables.gang_sheets[0], {
      stripe_checkout_session_id: "cs_missing",
      checkout_amount_cents: 1598,
      checkout_currency: "usd",
      checkout_description: "Gang sheet — 2.0 ft",
      checkout_idempotency_key: "hh4us_test_reservation",
    });

    const res = await checkoutPOST(checkoutRequest({ kind: "gang_sheet", orderId: "gang-1" }));

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Checkout failed" });
    expect(mocks.createSession).not.toHaveBeenCalled();
  });

  it("rejects a missing order without creating a Stripe session", async () => {
    tables.gang_sheets = [];
    const res = await checkoutPOST(checkoutRequest({ kind: "gang_sheet", orderId: "gang-1" }));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Order not found" });
    expect(mocks.createSession).not.toHaveBeenCalled();
  });

  it("recomputes a 3D design price and binds the persisted order ID", async () => {
    tables.print3d_orders[0].quantity = 5;
    const res = await checkoutPOST(checkoutRequest({
      kind: "print3d",
      orderId: "print-order-1",
      price: 0.01,
    }));

    expect(res.status).toBe(200);
    const payload = mocks.createSession.mock.calls[0][0];
    expect(payload.line_items[0].price_data.unit_amount).toBe(6480);
    expect(payload.client_reference_id).toBe("print-order-1");
    expect(payload.metadata).toEqual({ kind: "print3d", orderId: "print-order-1" });
    expect(payload.payment_intent_data.metadata).toEqual({ kind: "print3d", orderId: "print-order-1" });
  });

  it("applies admin design overrides, bulk discount, and rush pricing", async () => {
    tables.print3d_orders[0] = {
      ...printOrder(),
      quantity: 20,
      rush: true,
    };
    tables.designs3d = [{
      id: "crowned-dragon",
      name: "Admin Dragon",
      weight_grams: 100,
      flat_price: 20,
    }];

    const res = await checkoutPOST(checkoutRequest({ kind: "print3d", orderId: "print-order-1" }));
    expect(res.status).toBe(200);
    const payload = mocks.createSession.mock.calls[0][0];
    expect(payload.line_items[0].price_data.unit_amount).toBe(48000);
    expect(payload.line_items[0].price_data.product_data.name).toBe("Admin Dragon — 3D print ×20");
  });

  it("rejects upload-mode 3D checkout", async () => {
    tables.print3d_orders[0].mode = "upload";
    const res = await checkoutPOST(checkoutRequest({ kind: "print3d", orderId: "print-order-1" }));
    expect(res.status).toBe(400);
    expect(mocks.createSession).not.toHaveBeenCalled();
  });

  it("rejects a valid non-owner Supabase user for deposit link creation", async () => {
    Object.assign(tables.quotes[0], { approved_total: 40, status: "quoted" });
    mocks.getUser.mockResolvedValueOnce({ data: { user: { id: "user-1", app_metadata: {} } }, error: null });

    const res = await checkoutPOST(checkoutRequest(
      { kind: "deposit", orderId: "quote-1" },
      { authorization: "Bearer access_token_test" },
    ));

    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "Owner access required" });
    expect(mocks.createSession).not.toHaveBeenCalled();
  });

  it("requires Supabase Auth and an owner-approved quoted total for a deposit", async () => {
    const unauthenticated = await checkoutPOST(checkoutRequest({ kind: "deposit", orderId: "quote-1" }));
    expect(unauthenticated.status).toBe(401);
    expect(mocks.createSession).not.toHaveBeenCalled();

    const unapproved = await checkoutPOST(checkoutRequest(
      { kind: "deposit", orderId: "quote-1", price: 0.01 },
      { authorization: "Bearer access_token_test" },
    ));
    expect(unapproved.status).toBe(400);
    expect(mocks.createSession).not.toHaveBeenCalled();

    Object.assign(tables.quotes[0], { approved_total: 40, status: "quoted" });
    const res = await checkoutPOST(checkoutRequest(
      { kind: "deposit", orderId: "quote-1", price: 0.01 },
      { authorization: "Bearer access_token_test" },
    ));
    expect(res.status).toBe(200);
    expect(mocks.getUser).toHaveBeenCalledWith("access_token_test");
    const payload = mocks.createSession.mock.calls[0][0];
    expect(payload.line_items[0].price_data.unit_amount).toBe(2000);
    expect(payload.customer_email).toBe("quote@example.test");
    expect(payload.metadata).toEqual({ kind: "deposit", orderId: "quote-1" });
  });

  it("rotates a verified failed session without changing its amount snapshot", async () => {
    await failReservedGangCheckout();
    const firstKey = tables.gang_sheets[0].checkout_idempotency_key;

    const retry = await checkoutPOST(checkoutRequest({ kind: "gang_sheet", orderId: "gang-1" }));

    expect(retry.status).toBe(200);
    expect(await retry.json()).toEqual({ url: "https://checkout.stripe.test/cs_valid_2" });
    expect(mocks.createSession).toHaveBeenCalledTimes(2);
    expect(tables.gang_sheets[0]).toMatchObject({
      payment_status: "unpaid",
      stripe_checkout_session_id: "cs_valid_2",
      checkout_amount_cents: 1598,
      checkout_idempotency_key: expect.any(String),
    });
    expect(tables.gang_sheets[0].checkout_idempotency_key).not.toBe(firstKey);

    updates = [];
    const staleFailure = await webhookPOST(webhookRequest());
    expect(staleFailure.status).toBe(409);
    expect(updates).toHaveLength(0);
    expect(tables.gang_sheets[0]).toMatchObject({
      payment_status: "unpaid",
      stripe_checkout_session_id: "cs_valid_2",
    });
  });

  it("confirms an embedded delayed-payment retry with the replacement session ID", async () => {
    vi.stubEnv("NEXT_PUBLIC_STRIPE_EMBEDDED_FORM", "true");
    await failReservedGangCheckout();

    const retry = await checkoutPOST(checkoutRequest({ kind: "gang_sheet", orderId: "gang-1" }));

    expect(retry.status).toBe(200);
    expect(await retry.json()).toEqual({
      clientSecret: "client_secret_cs_valid_2",
      sessionId: "cs_valid_2",
    });

    Object.assign(stripeSessions.get("cs_valid_2"), { payment_status: "paid", status: "complete" });
    mocks.constructEvent.mockReturnValue({
      type: "checkout.session.async_payment_succeeded",
      data: { object: paidSession({ id: "cs_valid_2", status: "complete" }) },
    });
    expect((await webhookPOST(webhookRequest())).status).toBe(200);

    const oldStatus = await paymentStatusGET({
      url: "https://shop.example.test/api/payment-status?session_id=cs_valid",
    });
    const replacementStatus = await paymentStatusGET({
      url: "https://shop.example.test/api/payment-status?session_id=cs_valid_2",
    });
    expect(oldStatus.status).toBe(409);
    expect(replacementStatus.status).toBe(200);
    expect(await replacementStatus.json()).toEqual({
      paid: true,
      status: "paid",
      amount: 15.98,
      description: "gang_sheet",
    });
  });
});

async function reserveGangCheckout() {
  const res = await checkoutPOST(checkoutRequest({ kind: "gang_sheet", orderId: "gang-1" }));
  expect(res.status).toBe(200);
  expect(tables.gang_sheets[0].stripe_checkout_session_id).toBe("cs_valid");
}

async function failReservedGangCheckout() {
  await reserveGangCheckout();
  Object.assign(stripeSessions.get("cs_valid"), { payment_status: "unpaid", status: "complete" });
  updates = [];
  mocks.constructEvent.mockReturnValue({
    type: "checkout.session.async_payment_failed",
    data: { object: paidSession({ payment_status: "unpaid", status: "complete" }) },
  });
  const res = await webhookPOST(webhookRequest());
  expect(res.status).toBe(200);
  expect(tables.gang_sheets[0].payment_status).toBe("failed");
}

describe("Stripe webhook payment binding", () => {
  it("ignores unpaid sessions", async () => {
    mocks.constructEvent.mockReturnValue({
      type: "checkout.session.completed",
      data: { object: paidSession({ payment_status: "unpaid" }) },
    });

    const res = await webhookPOST(webhookRequest());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ received: true });
    expect(updates).toHaveLength(0);
    expect(tables.gang_sheets[0].payment_status).toBe("unpaid");
  });

  it("binds a valid reserved paid session once and preserves workflow status", async () => {
    await reserveGangCheckout();
    updates = [];
    mocks.constructEvent.mockReturnValue({
      type: "checkout.session.async_payment_succeeded",
      data: { object: paidSession() },
    });

    const first = await webhookPOST(webhookRequest());
    const second = await webhookPOST(webhookRequest());
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(mocks.constructEvent).toHaveBeenCalledWith(
      "{\"id\":\"evt_test\"}",
      "sig_test",
      "whsec_test",
    );
    expect(updates).toHaveLength(1);
    expect(tables.gang_sheets[0]).toMatchObject({
      stripe_checkout_session_id: "cs_valid",
      payment_status: "paid",
      status: "new",
    });
    expect(tables.gang_sheets[0].paid_at).toEqual(expect.any(String));
  });

  it("records a verified delayed-payment failure once without changing workflow status", async () => {
    await failReservedGangCheckout();
    const failedAtUpdates = updates.length;

    const duplicate = await webhookPOST(webhookRequest());

    expect(failedAtUpdates).toBe(1);
    expect(duplicate.status).toBe(200);
    expect(await duplicate.json()).toEqual({ received: true });
    expect(updates).toHaveLength(1);
    expect(tables.gang_sheets[0]).toMatchObject({
      stripe_checkout_session_id: "cs_valid",
      payment_status: "failed",
      status: "new",
    });
  });

  it("does not let a stale failure downgrade a paid order", async () => {
    await reserveGangCheckout();
    updates = [];
    tables.gang_sheets[0].payment_status = "paid";
    mocks.constructEvent.mockReturnValue({
      type: "checkout.session.async_payment_failed",
      data: { object: paidSession({ payment_status: "unpaid", status: "complete" }) },
    });

    const res = await webhookPOST(webhookRequest());

    expect(res.status).toBe(200);
    expect(updates).toHaveLength(0);
    expect(tables.gang_sheets[0].payment_status).toBe("paid");
  });

  it("lets an exact paid event win if it arrives after the failure event", async () => {
    await failReservedGangCheckout();
    mocks.constructEvent.mockReturnValue({
      type: "checkout.session.async_payment_succeeded",
      data: { object: paidSession({ status: "complete" }) },
    });

    const res = await webhookPOST(webhookRequest());

    expect(res.status).toBe(200);
    expect(tables.gang_sheets[0]).toMatchObject({
      stripe_checkout_session_id: "cs_valid",
      payment_status: "paid",
      status: "new",
      paid_at: expect.any(String),
    });
  });

  it("rejects a delayed failure that was never reserved for the order", async () => {
    mocks.constructEvent.mockReturnValue({
      type: "checkout.session.async_payment_failed",
      data: { object: paidSession({ payment_status: "unpaid", status: "complete" }) },
    });

    const res = await webhookPOST(webhookRequest());

    expect(res.status).toBe(409);
    expect(updates).toHaveLength(0);
    expect(tables.gang_sheets[0].payment_status).toBe("unpaid");
  });

  it("returns a reconciliation conflict when a different payment wins during processing", async () => {
    await reserveGangCheckout();
    updates = [];
    mocks.constructEvent.mockReturnValue({
      type: "checkout.session.completed",
      data: { object: paidSession() },
    });
    beforeUpdate = () => {
      Object.assign(tables.gang_sheets[0], {
        payment_status: "paid",
        stripe_checkout_session_id: "cs_other_winner",
      });
    };

    const res = await webhookPOST(webhookRequest());

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "Payment requires reconciliation" });
    expect(updates).toHaveLength(0);
    expect(tables.gang_sheets[0].stripe_checkout_session_id).toBe("cs_other_winner");
  });

  it("validates against the immutable checkout snapshot after order data changes", async () => {
    await reserveGangCheckout();
    updates = [];
    tables.gang_sheets[0].items = [{ w: 22, h: 22, x: 0, y: 200, rotated: false }];
    mocks.constructEvent.mockReturnValue({
      type: "checkout.session.completed",
      data: { object: paidSession() },
    });

    const res = await webhookPOST(webhookRequest());

    expect(res.status).toBe(200);
    expect(tables.gang_sheets[0]).toMatchObject({
      checkout_amount_cents: 1598,
      stripe_checkout_session_id: "cs_valid",
      payment_status: "paid",
    });
  });

  it("rejects a paid session whose amount does not match its immutable snapshot", async () => {
    await reserveGangCheckout();
    updates = [];
    mocks.constructEvent.mockReturnValue({
      type: "checkout.session.completed",
      data: { object: paidSession({ amount_total: 1 }) },
    });

    const res = await webhookPOST(webhookRequest());
    expect(res.status).toBe(400);
    expect(updates).toHaveLength(0);
    expect(tables.gang_sheets[0].payment_status).toBe("unpaid");
  });

  it("rejects a correctly priced paid session that was never reserved for the order", async () => {
    mocks.constructEvent.mockReturnValue({
      type: "checkout.session.completed",
      data: { object: paidSession() },
    });

    const res = await webhookPOST(webhookRequest());

    expect(res.status).toBe(409);
    expect(updates).toHaveLength(0);
    expect(tables.gang_sheets[0].payment_status).toBe("unpaid");
  });

  it("returns 400 for an invalid signature", async () => {
    mocks.constructEvent.mockImplementation(() => {
      throw new Error("bad signature");
    });
    const res = await webhookPOST(webhookRequest());
    expect(res.status).toBe(400);
    expect(updates).toHaveLength(0);
  });
});

describe("durable payment confirmation", () => {
  const statusRequest = (id = "cs_valid") => ({
    url: `https://shop.example.test/api/payment-status?session_id=${id}`,
  });

  it("does not confirm an open unpaid Checkout Session", async () => {
    await reserveGangCheckout();

    const res = await paymentStatusGET(statusRequest());

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ paid: false, status: "unpaid" });
  });

  it("reports processing while Stripe is paid but the exact order binding is not durable", async () => {
    await reserveGangCheckout();
    Object.assign(stripeSessions.get("cs_valid"), { payment_status: "paid", status: "complete" });

    const res = await paymentStatusGET(statusRequest());

    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ paid: false, status: "processing" });
    expect(tables.gang_sheets[0].payment_status).toBe("unpaid");
  });

  it("reports a terminal delayed-payment failure with its same-order retry reference", async () => {
    await failReservedGangCheckout();

    const res = await paymentStatusGET(statusRequest());

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      paid: false,
      status: "failed",
      kind: "gang_sheet",
      orderId: "gang-1",
    });
  });

  it("confirms only when Stripe and the persisted exact session binding are paid", async () => {
    await reserveGangCheckout();
    Object.assign(stripeSessions.get("cs_valid"), { payment_status: "paid", status: "complete" });
    Object.assign(tables.gang_sheets[0], { payment_status: "paid", paid_at: new Date().toISOString() });

    const res = await paymentStatusGET(statusRequest());

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      paid: true,
      status: "paid",
      amount: 15.98,
      description: "gang_sheet",
    });
  });

  it("requires reconciliation for a paid session bound to a different checkout", async () => {
    await reserveGangCheckout();
    stripeSessions.set("cs_other", paidSession({ id: "cs_other", status: "complete" }));

    const res = await paymentStatusGET(statusRequest("cs_other"));

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      paid: false,
      status: "attention",
      error: "Payment requires reconciliation",
    });
  });
});

describe("browser checkout helper", () => {
  it("sends only the order reference and optional bearer token", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({ url: "https://checkout.stripe.test/cs_valid" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await startCheckout({
      kind: "deposit",
      orderId: "quote-1",
      price: 0.01,
      description: "ignored",
      email: "attacker@example.test",
      accessToken: "access_token_test",
    });

    const [, options] = fetchMock.mock.calls[0];
    expect(JSON.parse(options.body)).toEqual({ kind: "deposit", orderId: "quote-1" });
    expect(options.headers.Authorization).toBe("Bearer access_token_test");
  });

  it("throws the API error on non-2xx responses", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: false,
      json: vi.fn().mockResolvedValue({ error: "Order not found" }),
    }));
    await expect(startCheckout({ kind: "gang_sheet", orderId: "missing" }))
      .rejects.toThrow("Order not found");
  });
});
