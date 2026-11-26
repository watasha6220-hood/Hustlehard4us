import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import GangSheetBuilder from "@/components/GangSheetBuilder";
import Print3DConfigurator from "@/components/Print3DConfigurator";
import { db } from "@/lib/db";
import { uploadArtwork } from "@/lib/storage";
import { startCheckout } from "@/lib/stripe-client";

const navigation = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: navigation.push }),
}));
vi.mock("@/lib/db", () => ({
  db: {
    submitGangSheet: vi.fn(),
    submitPrint3d: vi.fn(),
  },
}));
vi.mock("@/lib/storage", () => ({ uploadArtwork: vi.fn() }));
vi.mock("@/lib/track", () => ({ track: vi.fn() }));
vi.mock("@/lib/spam", () => ({
  useSpamGuard: () => ({ hp: "", setHp: vi.fn(), isSpam: () => false }),
  HoneypotField: () => null,
}));
vi.mock("@/lib/stripe-client", () => ({
  isStripeEnabled: true,
  startCheckout: vi.fn(),
}));
vi.mock("@/lib/useDbDesigns", async () => {
  const { designs3d } = await import("@/data/printing3d");
  return { useDbDesigns: () => ({ designs: designs3d }) };
});
vi.mock("@/components/EmbeddedCheckoutForm", () => ({
  EmbeddedCheckoutForm: ({ onSuccess }) => (
    <button type="button" onClick={onSuccess}>Complete embedded payment</button>
  ),
}));
vi.mock("@/components/Icons", () => ({ default: () => null }));
vi.mock("next/image", () => ({
  default: ({ fill, priority, ...props }) => <img {...props} />,
}));
vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }) => <>{children}</>,
  motion: new Proxy({}, {
    get: (_, tag) => ({ children, initial, animate, exit, transition, whileHover, whileTap, layout, ...props }) => (
      <>{/* Keep the rendered element without Framer's browser-only animation props. */}
        {(() => {
          const Element = tag;
          return <Element {...props}>{children}</Element>;
        })()}
      </>
    ),
  }),
}));

const gangItem = {
  id: "design-1",
  src: "data:image/png;base64,Zm9v",
  name: "logo.png",
  w: 6,
  h: 6,
  x: 0,
  y: 0,
  ar: 1,
  rot: 0,
  pxW: 1200,
};

function renderGangCheckout(item = gangItem) {
  window.localStorage.setItem("hh4us_gangsheet_draft", JSON.stringify({ items: [item] }));
  render(<GangSheetBuilder />);
  fireEvent.click(screen.getByRole("button", { name: /order this sheet/i }));
  fireEvent.change(screen.getByLabelText("Full name *"), { target: { value: "Jordan Rivera" } });
  fireEvent.change(screen.getByLabelText("Email *"), { target: { value: "jordan@example.com" } });
  fireEvent.change(screen.getByLabelText("Phone *"), { target: { value: "661-555-0100" } });
}

function renderPrint3d() {
  render(<Print3DConfigurator />);
  fireEvent.change(screen.getByLabelText("Name *"), { target: { value: "Jordan Rivera" } });
  fireEvent.change(screen.getByLabelText("Email *"), { target: { value: "jordan@example.com" } });
  fireEvent.change(screen.getByLabelText("Phone *"), { target: { value: "661-555-0100" } });
}

describe("paid order submission integrity", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("ResizeObserver", class {
      observe() {}
      disconnect() {}
    });
    startCheckout.mockResolvedValue({ clientSecret: "test-secret", sessionId: "cs_initial" });
  });

  it("does not save a gang-sheet order when artwork upload fails", async () => {
    uploadArtwork.mockResolvedValueOnce(null);
    renderGangCheckout();

    fireEvent.click(screen.getByRole("button", { name: /place order/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/could not upload/i);
    expect(db.submitGangSheet).not.toHaveBeenCalled();
    expect(screen.queryByText("Gang Sheet Ordered!")).not.toBeInTheDocument();
  });

  it("does not show a gang-sheet confirmation after persistence fails", async () => {
    uploadArtwork.mockResolvedValueOnce("https://example.test/artwork.png");
    db.submitGangSheet.mockRejectedValueOnce(new Error("database unavailable"));
    renderGangCheckout();

    fireEvent.click(screen.getByRole("button", { name: /place order/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/could not place/i);
    expect(screen.queryByText("Gang Sheet Ordered!")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Full name *")).toHaveValue("Jordan Rivera");
  });

  it("displays and persists the rounded layout price at a half-foot boundary", async () => {
    uploadArtwork.mockResolvedValueOnce("artwork://gang-sheets/design.png");
    db.submitGangSheet.mockResolvedValueOnce({ id: "gang-1" });
    renderGangCheckout({ ...gangItem, h: 22, y: 2.004 });

    fireEvent.click(screen.getByRole("button", { name: /place order/i }));

    expect(await screen.findByText("Gang Sheet Ordered!")).toBeInTheDocument();
    expect(screen.getByText("$15.98")).toBeInTheDocument();
    expect(db.submitGangSheet).toHaveBeenCalledWith(expect.objectContaining({
      sheet_length: 24,
      price: 15.98,
      items: [expect.objectContaining({ h: 22, y: 2 })],
    }));
  });

  it("navigates initial embedded gang-sheet completion to its durable status URL", async () => {
    uploadArtwork.mockResolvedValueOnce("artwork://gang-sheets/design.png");
    db.submitGangSheet.mockResolvedValueOnce({ id: "gang-1" });
    startCheckout.mockResolvedValueOnce({ clientSecret: "gang-secret", sessionId: "cs_gang_initial" });
    renderGangCheckout();

    fireEvent.click(screen.getByRole("button", { name: /place order/i }));
    expect(await screen.findByText("Gang Sheet Ordered!")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /pay \$[\d.]+ now/i }));
    fireEvent.click(await screen.findByRole("button", { name: "Complete embedded payment" }));

    expect(navigation.push).toHaveBeenCalledWith("/pay/success?session_id=cs_gang_initial");
  });

  it("does not show a 3D confirmation after persistence fails", async () => {
    db.submitPrint3d.mockRejectedValueOnce(new Error("database unavailable"));
    renderPrint3d();

    fireEvent.click(screen.getByRole("button", { name: /submit print order/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/could not submit/i);
    expect(screen.queryByText("Print Order Received!")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Name *")).toHaveValue("Jordan Rivera");
  });

  it("binds 3D checkout to the persisted order", async () => {
    db.submitPrint3d.mockResolvedValueOnce({ id: "print-order-1" });
    renderPrint3d();

    fireEvent.click(screen.getByRole("button", { name: /submit print order/i }));
    expect(await screen.findByText("Print Order Received!")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /pay \$[\d.]+ now/i }));

    expect(startCheckout).toHaveBeenCalledWith(expect.objectContaining({
      kind: "print3d",
      orderId: "print-order-1",
    }));
  });

  it("navigates initial embedded 3D completion to its durable status URL", async () => {
    db.submitPrint3d.mockResolvedValueOnce({ id: "print-order-1" });
    startCheckout.mockResolvedValueOnce({ clientSecret: "print-secret", sessionId: "cs_print_initial" });
    renderPrint3d();

    fireEvent.click(screen.getByRole("button", { name: /submit print order/i }));
    expect(await screen.findByText("Print Order Received!")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /pay \$[\d.]+ now/i }));
    fireEvent.click(await screen.findByRole("button", { name: "Complete embedded payment" }));

    expect(navigation.push).toHaveBeenCalledWith("/pay/success?session_id=cs_print_initial");
  });
});
