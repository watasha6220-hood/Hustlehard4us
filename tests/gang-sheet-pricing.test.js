import { describe, expect, it } from "vitest";
import { priceGangSheetLength, SHEET } from "@/lib/gang-sheet-pricing";

describe("shared gang-sheet pricing", () => {
  it("charges the configured two-foot minimum for a short sheet", () => {
    expect(priceGangSheetLength(12)).toEqual({ feet: 2, total: 15.98, amountCents: 1598 });
  });

  it("does not round an exact half-foot boundary up", () => {
    expect(priceGangSheetLength(24)).toEqual({ feet: 2, total: 15.98, amountCents: 1598 });
    expect(priceGangSheetLength(30)).toEqual({ feet: 2.5, total: 19.98, amountCents: 1998 });
  });

  it("rounds any length above a boundary to the next half foot", () => {
    expect(priceGangSheetLength(24.01)).toEqual({ feet: 2.5, total: 19.98, amountCents: 1998 });
  });

  it("uses the same calculation after a configured rate and minimum change", () => {
    const changed = { ...SHEET, pricePerFoot: 10, minimumFeet: 3, roundToFt: 1 };
    expect(priceGangSheetLength(25, changed)).toEqual({ feet: 3, total: 30, amountCents: 3000 });
    expect(priceGangSheetLength(37, changed)).toEqual({ feet: 4, total: 40, amountCents: 4000 });
  });
});
