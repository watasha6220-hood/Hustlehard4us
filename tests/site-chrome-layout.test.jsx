import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Footer from "@/components/Footer";
import QuickContact from "@/components/QuickContact";
import TrustBadges from "@/components/TrustBadges";
import TrustBadgesEs from "@/components/es/TrustBadgesEs";

const mockLocale = vi.hoisted(() => ({ value: "en" }));

vi.mock("@/components/LocaleProvider", () => ({
  useLocale: () => mockLocale.value,
}));

vi.mock("@/components/Section", () => ({
  Reveal: ({ children }) => <div>{children}</div>,
}));

describe("shared chrome layout", () => {
  beforeEach(() => {
    mockLocale.value = "en";
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("keeps the quick-contact button clear of the Tawk chat bubble", () => {
    vi.stubEnv("NEXT_PUBLIC_TAWK_PROPERTY_ID", "property-id");
    vi.stubEnv("NEXT_PUBLIC_TAWK_WIDGET_ID", "widget-id");

    render(<QuickContact />);

    const button = screen.getByRole("button", { name: "Open quick contact menu" });
    expect(button.parentElement).toHaveClass("right-24");
    expect(button.parentElement).not.toHaveClass("right-5");
    expect(button).toHaveClass("bg-gold-300");
  });

  it("keeps the quick-contact button in the corner when Tawk is not configured", () => {
    vi.stubEnv("NEXT_PUBLIC_TAWK_PROPERTY_ID", "");
    vi.stubEnv("NEXT_PUBLIC_TAWK_WIDGET_ID", "");

    render(<QuickContact />);

    const button = screen.getByRole("button", { name: "Open quick contact menu" });
    expect(button.parentElement).toHaveClass("right-5");
    expect(button.parentElement).not.toHaveClass("right-24");
  });

  it.each([
    { name: "property ID", propertyId: "property-id", widgetId: "" },
    { name: "widget ID", propertyId: "", widgetId: "widget-id" },
  ])("keeps the quick-contact button in the corner when only the $name is configured", ({
    propertyId,
    widgetId,
  }) => {
    vi.stubEnv("NEXT_PUBLIC_TAWK_PROPERTY_ID", propertyId);
    vi.stubEnv("NEXT_PUBLIC_TAWK_WIDGET_ID", widgetId);

    render(<QuickContact />);

    const button = screen.getByRole("button", { name: "Open quick contact menu" });
    expect(button.parentElement).toHaveClass("right-5");
    expect(button.parentElement).not.toHaveClass("right-24");
  });

  it("stacks all English footer trust badges in one column", () => {
    render(<Footer />);

    const trustBadges = screen.getByRole("region", { name: "Why choose us" });
    expect(trustBadges.children).toHaveLength(4);
    expect(trustBadges).not.toHaveClass("grid");
    expect(trustBadges.querySelector('[class*="grid-cols-"]')).not.toBeInTheDocument();
    expect(within(trustBadges).getByRole("heading", { name: "Fast Turnaround" })).toBeInTheDocument();
    expect(within(trustBadges).getByRole("heading", { name: "Premium Quality" })).toBeInTheDocument();
    expect(within(trustBadges).getByRole("heading", { name: "100% Custom Work" })).toBeInTheDocument();
    expect(within(trustBadges).getByRole("heading", { name: "No Minimums*" })).toBeInTheDocument();
  });

  it("stacks all Spanish footer trust badges in one column", () => {
    mockLocale.value = "es";

    render(<Footer />);

    const trustBadges = screen.getByRole("region", { name: "Por qué elegirnos" });
    expect(trustBadges.children).toHaveLength(4);
    expect(trustBadges).not.toHaveClass("grid");
    expect(trustBadges.querySelector('[class*="grid-cols-"]')).not.toBeInTheDocument();
    expect(within(trustBadges).getByRole("heading", { name: "Entrega Rápida" })).toBeInTheDocument();
    expect(within(trustBadges).getByRole("heading", { name: "Calidad Premium" })).toBeInTheDocument();
    expect(within(trustBadges).getByRole("heading", { name: "100% Personalizado" })).toBeInTheDocument();
    expect(within(trustBadges).getByRole("heading", { name: "Sin Mínimos*" })).toBeInTheDocument();
  });

  it("keeps the default trust-badge sections full-width", () => {
    render(
      <>
        <TrustBadges />
        <TrustBadgesEs />
      </>,
    );

    expect(
      screen.getByRole("region", { name: "Why choose us" })
        .querySelector('[class~="lg:grid-cols-4"]'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Por qué elegirnos" })
        .querySelector('[class~="lg:grid-cols-4"]'),
    ).toBeInTheDocument();
  });
});
