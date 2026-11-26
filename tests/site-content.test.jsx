import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import Footer from "@/components/Footer";

vi.mock("@/components/TrustBadges", () => ({ default: () => null }));

describe("site content", () => {
  it("links the footer Facebook icon to the business page", () => {
    render(<Footer />);

    expect(screen.getByRole("link", { name: "Hustlehard4USDesigns on Facebook" })).toHaveAttribute(
      "href",
      "https://www.facebook.com/p/Hustlehard4US-Designs-LLC-61572376053596/",
    );
  });
});
