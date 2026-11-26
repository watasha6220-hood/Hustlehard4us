import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const stripeMocks = vi.hoisted(() => ({
  loadStripe: vi.fn(),
  provider: vi.fn(),
}));

vi.mock("@stripe/stripe-js", () => ({ loadStripe: stripeMocks.loadStripe }));
vi.mock("@stripe/react-stripe-js", () => ({
  EmbeddedCheckoutProvider: ({ children, options, stripe }) => {
    stripeMocks.provider({ options, stripe });
    return <div>{children}</div>;
  },
  EmbeddedCheckout: () => <div data-testid="stripe-checkout">Secure Stripe Checkout</div>,
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("embedded Stripe Checkout", () => {
  it("mounts Stripe with the configured key and order-bound client secret", async () => {
    vi.stubEnv("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY", "pk_test_checkout");
    const stripePromise = Promise.resolve({ id: "stripe" });
    stripeMocks.loadStripe.mockReturnValue(stripePromise);
    const { EmbeddedCheckoutForm } = await import("@/components/EmbeddedCheckoutForm");

    render(<EmbeddedCheckoutForm clientSecret="cs_secret_test" onSuccess={vi.fn()} />);

    expect(screen.getByTestId("stripe-checkout")).toBeInTheDocument();
    expect(stripeMocks.loadStripe).toHaveBeenCalledWith("pk_test_checkout");
    const { options, stripe } = stripeMocks.provider.mock.calls.at(-1)[0];
    expect(options.clientSecret).toBe("cs_secret_test");
    expect(stripe).toBe(stripePromise);
  });

  it("runs the completion callback when Stripe reports completion", async () => {
    vi.stubEnv("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY", "pk_test_checkout");
    stripeMocks.loadStripe.mockResolvedValue({ id: "stripe" });
    const { EmbeddedCheckoutForm } = await import("@/components/EmbeddedCheckoutForm");
    const onSuccess = vi.fn();

    render(<EmbeddedCheckoutForm clientSecret="cs_secret_test" onSuccess={onSuccess} />);
    const { options } = stripeMocks.provider.mock.calls.at(-1)[0];
    act(() => options.onComplete());

    expect(onSuccess).toHaveBeenCalledOnce();
  });
});
