import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const supabaseMocks = vi.hoisted(() => ({
  configured: true,
  rpc: vi.fn(),
  from: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({
  get isSupabaseConfigured() { return supabaseMocks.configured; },
  get supabase() {
    return { rpc: supabaseMocks.rpc, from: supabaseMocks.from };
  },
}));

import { db } from "@/lib/db";

function selectResult(error) {
  return {
    select: () => ({
      ilike: () => Promise.resolve({ data: null, error }),
    }),
  };
}

describe("data layer integrity", () => {
  beforeEach(() => {
    supabaseMocks.configured = true;
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    window.localStorage.clear();
  });

  it("refuses browser-only demo writes outside development", async () => {
    supabaseMocks.configured = false;
    vi.stubEnv("NODE_ENV", "production");

    await expect(db.submitQuote({ name: "Jordan" })).rejects.toThrow(/storage is not configured/i);
    expect(window.localStorage.getItem("hh4us_quotes")).toBeNull();
  });

  it("allows explicit local demo writes in development", async () => {
    supabaseMocks.configured = false;
    vi.stubEnv("NODE_ENV", "development");

    const row = await db.submitQuote({ name: "Jordan" });

    expect(row).toMatchObject({ name: "Jordan" });
    expect(JSON.parse(window.localStorage.getItem("hh4us_quotes"))).toHaveLength(1);
  });

  it.each([
    ["quotes", (row) => db.submitQuote(row)],
    ["messages", (row) => db.submitMessage(row)],
    ["subscribers", (row) => db.subscribe(row.name)],
    ["gang_sheets", (row) => db.submitGangSheet(row)],
    ["print3d_orders", (row) => db.submitPrint3d(row)],
  ])("inserts into %s without anonymous RETURNING and preserves the client UUID", async (table, submit) => {
    const insert = vi.fn((row) => ({
      select: () => { throw new Error("anonymous SELECT policy would reject RETURNING"); },
      then(onFulfilled, onRejected) {
        return Promise.resolve({ data: null, error: null }).then(onFulfilled, onRejected);
      },
    }));
    supabaseMocks.from.mockImplementation((name) => {
      expect(name).toBe(table);
      return { insert };
    });

    const saved = await submit({ name: "Jordan" });

    const id = insert.mock.calls[0][0].id;
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    expect(saved).toMatchObject(table === "subscribers" ? { id, email: "Jordan" } : { id, name: "Jordan" });
  });

  it("surfaces tracking failures instead of returning empty order history", async () => {
    supabaseMocks.rpc.mockResolvedValueOnce({ data: null, error: new Error("tracking unavailable") });
    const databaseError = new Error("select denied");
    supabaseMocks.from.mockImplementation(() => selectResult(databaseError));

    await expect(db.trackOrders("jordan@example.com")).rejects.toThrow("select denied");
  });
});
