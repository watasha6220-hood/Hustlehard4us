import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { metadata as contactMetadata } from "@/app/contact/page";
import { faqs } from "@/data/faqs";

const hardeningScriptPath = resolve(import.meta.dirname, "..", "supabase_hardening.ps1");
const hardeningScript = readFileSync(hardeningScriptPath, "utf8");
const notifyLeadFunction = readFileSync(
  resolve(import.meta.dirname, "..", "supabase", "functions", "notify-lead", "index.ts"),
  "utf8",
);
const pwshAvailable = !spawnSync("pwsh", ["-NoProfile", "-Command", "exit 0"], { encoding: "utf8" }).error;

describe("credential and notification hygiene", () => {
  it("does not assign credential-like literals in the hardening script", () => {
    const hasCredentialLiteral =
      /\$(?:Env:)?[A-Za-z0-9_]*(?:token|password|secret|owner)[A-Za-z0-9_]*\s*=\s*["'][^"']+["']/i.test(
        hardeningScript,
      ) ||
      /Set-Item\s+(?:env:)?[A-Za-z0-9_]*(?:token|password|secret|owner)[A-Za-z0-9_]*\s+["'][^"']+["']/i.test(
        hardeningScript,
      ) ||
      /SetEnvironmentVariable\s*\([^,]+,\s*["'][^"']+["']/i.test(hardeningScript);

    expect(hasCredentialLiteral).toBe(false);
  });

  it("reads required credentials from the environment before invoking Supabase", () => {
    const tokenCheckIndex = hardeningScript.indexOf("SUPABASE_ACCESS_TOKEN is required");
    const projectCheckIndex = hardeningScript.indexOf("SUPABASE_PROJECT_REF is required");
    const linkIndex = hardeningScript.indexOf("supabase link");
    const readsAccessToken = hardeningScript.includes("$Env:SUPABASE_ACCESS_TOKEN");
    const readsProjectRef = hardeningScript.includes("$Env:SUPABASE_PROJECT_REF");

    expect(readsAccessToken).toBe(true);
    expect(readsProjectRef).toBe(true);
    expect(tokenCheckIndex).toBeGreaterThan(-1);
    expect(projectCheckIndex).toBeGreaterThan(-1);
    expect(linkIndex).toBeGreaterThan(-1);
    expect(tokenCheckIndex).toBeLessThan(linkIndex);
    expect(projectCheckIndex).toBeLessThan(linkIndex);
  });

  it.skipIf(!pwshAvailable)("fails before any Supabase command when credentials are missing", () => {
    const environment = { ...process.env };
    delete environment.SUPABASE_ACCESS_TOKEN;
    delete environment.SUPABASE_PROJECT_REF;

    const result = spawnSync("pwsh", ["-NoProfile", "-File", hardeningScriptPath], {
      encoding: "utf8",
      env: environment,
    });
    const output = `${result.stdout || ""}\n${result.stderr || ""}`;

    expect(result.status).not.toBe(0);
    expect(output).toContain("SUPABASE_ACCESS_TOKEN is required");
    expect(output).not.toContain("supabase link");
  });

  it("uses the current business phone in customer notifications", () => {
    expect(notifyLeadFunction.includes("(661) 480-5275")).toBe(true);
    expect(notifyLeadFunction.includes("tel:+16614805275")).toBe(true);
  });

  it("does not use the old business phone in customer notifications", () => {
    expect(notifyLeadFunction.includes("(213) 841-3068")).toBe(false);
    expect(notifyLeadFunction.includes("tel:+12138413068")).toBe(false);
  });

  it("uses the current business phone in customer-facing FAQ and contact content", () => {
    const customerFacingCopy = [contactMetadata.description, ...faqs.map((faq) => faq.a)].join(" ");

    expect(customerFacingCopy).toContain("(661) 480-5275");
    expect(customerFacingCopy).not.toContain("(213) 841-3068");
  });
});
