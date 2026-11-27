import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import Footer from "@/components/Footer";
import { site } from "@/data/site";
import { uiT } from "@/data/i18n-ui";

vi.mock("@/components/TrustBadges", () => ({ default: () => null }));

describe("site content", () => {
  it("links the footer Facebook icon to the business page", () => {
    render(<Footer />);

    expect(screen.getByRole("link", { name: "Hustlehard4USDesigns on Facebook" })).toHaveAttribute(
      "href",
      "https://www.facebook.com/p/Hustlehard4US-Designs-LLC-61572376053596/",
    );
  });

  it("does not advertise an automatic discount or working code in the promotion", () => {
    const promotionCopy = `${site.promo.text} ${site.promo.textEs}`;

    expect(promotionCopy).not.toMatch(/10%|HUSTLE10/i);
    expect(promotionCopy).toMatch(/first-order offers/i);
    expect(promotionCopy).toMatch(/primer pedido/i);
  });

  it("keeps the English newsletter copy free of automatic-discount claims", () => {
    const email = uiT("en").email;
    const emailCopy = [
      email.headingLead,
      email.headingAccent,
      email.headingEnd,
      email.description,
      email.success,
      email.formLabel,
      email.button,
    ].join(" ");

    expect(emailCopy).not.toMatch(/10%|HUSTLE10/i);
    expect(emailCopy).toMatch(/first-order offers/i);
    expect(emailCopy).toMatch(/specials/i);
  });

  it("keeps the Spanish newsletter copy free of automatic-discount claims", () => {
    const email = uiT("es").email;
    const emailCopy = [
      email.headingLead,
      email.headingAccent,
      email.headingEnd,
      email.description,
      email.success,
      email.formLabel,
      email.button,
    ].join(" ");

    expect(emailCopy).not.toMatch(/10%|HUSTLE10/i);
    expect(emailCopy).toMatch(/primer pedido/i);
    expect(emailCopy).toMatch(/ofertas/i);
  });
});
