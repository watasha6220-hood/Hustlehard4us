// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const schema = readFileSync(new URL("../supabase/schema.sql", import.meta.url), "utf8");
const migration = readFileSync(new URL("../supabase/migrations/20261125220000_security_remediation.sql", import.meta.url), "utf8");
const legacyAuthHardening = readFileSync(new URL("../supabase/auth-hardening.sql", import.meta.url), "utf8");

describe("database security defaults", () => {
  it.each([
    "public read quotes",
    "public update quotes",
    "public read messages",
    "public update messages",
    "public read gang_sheets",
    "public update gang_sheets",
    "public read print3d",
    "public update print3d",
    "public read subscribers",
    "public write products",
    "public update products",
    "public delete products",
    "public write designs3d",
    "public update designs3d",
    "public delete designs3d",
    "public write portfolio",
    "public update portfolio",
    "public delete portfolio",
    "public read artwork",
  ])("does not create the insecure %s policy", (policy) => {
    expect(schema).not.toContain(`create policy "${policy}"`);
  });

  it("requires an explicit owner claim for admin policies and keeps customer artwork private", () => {
    for (const sql of [schema, migration]) {
      expect(sql).toContain("create or replace function public.is_hh4us_admin()");
      expect(sql).not.toMatch(/to authenticated\s+using \(true\)/);
      expect(sql).not.toMatch(/to authenticated\s+with check \(true\)/);
    }
    expect(schema).toContain('create policy "auth read quotes"');
    expect(schema).toContain('create policy "auth update products"');
    expect(schema).toContain("values ('artwork', 'artwork', false), ('portfolio', 'portfolio', true)");
    expect(schema).toContain('create policy "auth read artwork"');
    expect(schema).toContain("status = 'new' and payment_status = 'unpaid'");
    expect(schema).toContain("stripe_checkout_session_id is null and paid_at is null");
  });

  it("does not retain a legacy script that grants admin access to every authenticated user", () => {
    expect(legacyAuthHardening).not.toMatch(/create\s+policy/i);
    expect(legacyAuthHardening).toContain("20261125220000_security_remediation.sql");
  });

  it("prepares durable unique payment bindings in the existing-database migration", () => {
    for (const table of ["quotes", "gang_sheets", "print3d_orders"]) {
      expect(migration).toContain(`alter table public.${table} add column if not exists stripe_checkout_session_id`);
      expect(migration).toContain(`create unique index if not exists ${table}_stripe_session_unique`);
    }
    expect(migration).toContain("stripe_checkout_session_id is null and paid_at is null");
    expect(migration).toContain("update storage.buckets set public = false where id = 'artwork'");
    expect(migration).toContain('grant execute on function public.track_orders(text) to anon, authenticated');
  });

  it("keeps anonymous inserts free of payment reservations and quote approvals", () => {
    for (const sql of [schema, migration]) {
      expect(sql).toContain("checkout_amount_cents is null and checkout_currency is null");
      expect(sql).toContain("checkout_description is null and checkout_idempotency_key is null");
      expect(sql).toContain("approved_total is null");
    }
  });

  it.each(["quotes", "gang_sheets", "print3d_orders"])("stores immutable checkout snapshots on %s", (table) => {
    expect(schema).toContain(`alter table ${table} add column if not exists checkout_amount_cents integer`);
    expect(schema).toContain(`alter table ${table} add column if not exists checkout_currency text`);
    expect(schema).toContain(`alter table ${table} add column if not exists checkout_description text`);
    expect(schema).toContain(`alter table ${table} add column if not exists checkout_idempotency_key text`);
    expect(migration).toContain(`alter table public.${table} add column if not exists checkout_amount_cents integer`);
    expect(migration).toContain(`alter table public.${table} add column if not exists checkout_currency text`);
    expect(migration).toContain(`alter table public.${table} add column if not exists checkout_description text`);
    expect(migration).toContain(`alter table public.${table} add column if not exists checkout_idempotency_key text`);
  });

  it("separates owner-approved quote totals from instant estimates", () => {
    expect(schema).toContain("alter table quotes add column if not exists approved_total numeric");
    expect(migration).toContain("alter table public.quotes add column if not exists approved_total numeric");
  });
});
