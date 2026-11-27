import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import QuoteWizard from "@/components/QuoteWizard";
import ContactContent from "@/components/ContactContent";
import EmailCapture from "@/components/EmailCapture";
import { db } from "@/lib/db";

vi.mock("@/lib/db", () => ({
  db: {
    submitQuote: vi.fn(),
    submitMessage: vi.fn(),
    subscribe: vi.fn(),
  },
}));

vi.mock("@/lib/storage", () => ({ uploadArtwork: vi.fn() }));
vi.mock("@/lib/track", () => ({ track: vi.fn() }));
vi.mock("@/lib/spam", () => ({
  useSpamGuard: () => ({ hp: "", setHp: vi.fn(), isSpam: () => false }),
  HoneypotField: () => null,
}));
vi.mock("@/components/UploadPreview", () => ({ default: () => null }));
vi.mock("@/components/Icons", () => ({ default: () => null }));
vi.mock("@/components/Section", () => ({ Reveal: ({ children }) => <div>{children}</div> }));
vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }) => <>{children}</>,
  motion: { div: ({ children }) => <div>{children}</div> },
}));

async function reachQuoteDetails() {
  render(<QuoteWizard />);
  fireEvent.change(screen.getByLabelText("Full name *"), { target: { value: "Jordan Rivera" } });
  fireEvent.change(screen.getByLabelText("Email *"), { target: { value: "jordan@example.com" } });
  fireEvent.change(screen.getByLabelText("Phone *"), { target: { value: "661-555-0100" } });
  fireEvent.click(screen.getByRole("button", { name: /continue/i }));
  fireEvent.click(screen.getByLabelText(/custom t-shirts/i));
}

describe("customer submission integrity", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("collects the required name and enables a valid quote submission", async () => {
    db.submitQuote.mockResolvedValueOnce({ id: "quote-1" });
    await reachQuoteDetails();

    const submit = screen.getByRole("button", { name: /submit quote request/i });
    expect(submit).toBeEnabled();
    fireEvent.click(submit);

    expect(await screen.findByText("Request Submitted!")).toBeInTheDocument();
    expect(db.submitQuote).toHaveBeenCalledWith(expect.objectContaining({
      name: "Jordan Rivera",
      email: "jordan@example.com",
      phone: "661-555-0100",
    }));
  });

  it("keeps the quote form and shows an error instead of false success", async () => {
    db.submitQuote.mockRejectedValueOnce(new Error("database unavailable"));
    await reachQuoteDetails();

    fireEvent.click(screen.getByRole("button", { name: /submit quote request/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/could not submit/i);
    expect(screen.queryByText("Request Submitted!")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /back/i }));
    expect(screen.getByLabelText("Full name *")).toHaveValue("Jordan Rivera");
  });

  it("keeps the contact form and shows an error instead of false success", async () => {
    db.submitMessage.mockRejectedValueOnce(new Error("database unavailable"));
    render(<ContactContent />);
    fireEvent.change(screen.getByLabelText("Full name *"), { target: { value: "Jordan Rivera" } });
    fireEvent.change(screen.getByLabelText("Email *"), { target: { value: "jordan@example.com" } });
    fireEvent.change(screen.getByLabelText("Project details *"), { target: { value: "24 shirts" } });

    fireEvent.click(screen.getByRole("button", { name: /send message/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/could not send/i);
    expect(screen.queryByText("Message Sent!")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Project details *")).toHaveValue("24 shirts");
  });

  it("does not claim a newsletter subscription succeeded after a storage failure", async () => {
    db.subscribe.mockRejectedValueOnce(new Error("database unavailable"));
    render(<EmailCapture />);
    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "jordan@example.com" } });

    fireEvent.click(screen.getByRole("button", { name: /keep me posted/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/could not subscribe/i);
    expect(screen.queryByText(/you're on the list!/i)).not.toBeInTheDocument();
    expect(window.localStorage.getItem("hh4us_subscribed")).not.toBe("1");
  });
});
