import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SuccessClient from "@/app/pay/success/SuccessClient";
import { track } from "@/lib/track";
import { startCheckout } from "@/lib/stripe-client";

const navigation = vi.hoisted(() => ({ sessionId: "cs_valid", replace: vi.fn() }));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams({ session_id: navigation.sessionId }),
  useRouter: () => ({ replace: navigation.replace }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }) => <a href={href} {...props}>{children}</a>,
}));
vi.mock("@/components/Icons", () => ({ default: () => null }));
vi.mock("@/components/EmbeddedCheckoutForm", () => ({
  EmbeddedCheckoutForm: ({ onSuccess }) => (
    <div data-testid="retry-checkout">
      Retry checkout
      <button type="button" onClick={onSuccess}>Complete retry payment</button>
    </div>
  ),
}));
vi.mock("@/lib/track", () => ({ track: vi.fn() }));
vi.mock("@/lib/stripe-client", () => ({ startCheckout: vi.fn() }));

function mockStatus(body, status = 200) {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    status,
    json: vi.fn().mockResolvedValue(body),
  }));
}

describe("payment success states", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    navigation.sessionId = "cs_valid";
    navigation.replace.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("confirms only a durably bound paid response", async () => {
    mockStatus({ paid: true, status: "paid", amount: 15.98 });
    render(<SuccessClient />);

    expect(await screen.findByRole("heading", { name: "Payment Confirmed" })).toBeInTheDocument();
    expect(screen.getByText("$15.98")).toBeInTheDocument();
    expect(track).toHaveBeenCalledWith("payment_completed");
  });

  it("does not call a Stripe-paid but unbound payment a confirmed order", async () => {
    mockStatus({ paid: false, status: "processing" }, 202);
    render(<SuccessClient />);

    expect(await screen.findByRole("heading", { name: "Payment Processing" })).toBeInTheDocument();
    expect(screen.queryByText(/Payment Received/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Do not pay again/i)).toBeInTheDocument();
    expect(track).not.toHaveBeenCalled();
  });

  it("tells the customer to seek reconciliation without retrying a mismatched payment", async () => {
    mockStatus({ paid: false, status: "attention" }, 409);
    render(<SuccessClient />);

    expect(await screen.findByRole("heading", { name: "Payment Needs Review" })).toBeInTheDocument();
    expect(screen.getByText(/Do not pay again/i)).toBeInTheDocument();
    expect(track).not.toHaveBeenCalled();
  });

  it("confirms an embedded retry against its replacement session after completion", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        status: 200,
        json: vi.fn().mockResolvedValue({ paid: false, status: "failed", kind: "gang_sheet", orderId: "gang-1" }),
      })
      .mockResolvedValueOnce({
        status: 200,
        json: vi.fn().mockResolvedValue({ paid: true, status: "paid", amount: 15.98 }),
      });
    vi.stubGlobal("fetch", fetchMock);
    navigation.replace.mockImplementation((href) => {
      navigation.sessionId = new URL(href, "https://shop.example.test").searchParams.get("session_id");
    });
    startCheckout.mockResolvedValue({ clientSecret: "cs_retry_secret", sessionId: "cs_replacement" });
    render(<SuccessClient />);

    expect(await screen.findByRole("heading", { name: "Payment Failed" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try Payment Again" }));
    fireEvent.click(await screen.findByRole("button", { name: "Complete retry payment" }));

    expect(navigation.replace).toHaveBeenCalledWith("/pay/success?session_id=cs_replacement");
    expect(await screen.findByRole("heading", { name: "Payment Confirmed" })).toBeInTheDocument();
    expect(startCheckout).toHaveBeenCalledWith({ kind: "gang_sheet", orderId: "gang-1" });
    expect(fetchMock.mock.calls[1][0]).toBe("/api/payment-status?session_id=cs_replacement");
    expect(track).toHaveBeenCalledWith("payment_completed");
  });

  it("keeps failed deposit retries behind the owner-only link workflow", async () => {
    mockStatus({ paid: false, status: "failed", kind: "deposit", orderId: "quote-1" });
    render(<SuccessClient />);

    expect(await screen.findByRole("heading", { name: "Payment Failed" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try Payment Again" })).not.toBeInTheDocument();
    expect(screen.getByText(/new deposit link/i)).toBeInTheDocument();
    expect(startCheckout).not.toHaveBeenCalled();
  });

  it("does not treat an inconsistent paid flag without paid status as confirmation", async () => {
    mockStatus({ paid: true, status: "processing" }, 202);
    render(<SuccessClient />);

    expect(await screen.findByRole("heading", { name: "Payment Processing" })).toBeInTheDocument();
    expect(track).not.toHaveBeenCalled();
  });
});
