import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import QuoteWizard from "@/components/QuoteWizard";
import { db } from "@/lib/db";
import { track } from "@/lib/track";

vi.mock("@/lib/db", () => ({
  db: { submitQuote: vi.fn() },
}));

vi.mock("@/lib/storage", () => ({ uploadArtwork: vi.fn() }));
vi.mock("@/lib/track", () => ({ track: vi.fn() }));
vi.mock("@/components/UploadPreview", () => ({ default: () => null }));
vi.mock("@/components/Icons", () => ({ default: () => null }));
vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }) => <>{children}</>,
  motion: { div: ({ children }) => <div>{children}</div> },
}));

function fillContactDetails() {
  fireEvent.change(screen.getByLabelText("Full name *"), { target: { value: "Jordan Rivera" } });
  fireEvent.change(screen.getByLabelText("Email *"), { target: { value: "jordan@example.com" } });
  fireEvent.change(screen.getByLabelText("Phone *"), { target: { value: "661-555-0100" } });
}

function advanceToProjectDetails() {
  fillContactDetails();
  fireEvent.click(screen.getByRole("button", { name: /continue/i }));
  expect(screen.getByText("Project Details")).toBeInTheDocument();
}

function chooseProduct() {
  fireEvent.click(screen.getByLabelText(/Custom T-Shirts/i));
}

describe("quote funnel integrity", () => {
  let currentTime;

  beforeEach(() => {
    currentTime = 10000;
    vi.spyOn(Date, "now").mockImplementation(() => currentTime);
    vi.spyOn(console, "error").mockImplementation(() => {});
    db.submitQuote.mockReset();
    db.submitQuote.mockResolvedValue({});
    track.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders the hidden website honeypot in the quote form", () => {
    render(<QuoteWizard />);

    const honeypot = document.querySelector('input[name="website"]');
    expect(honeypot).toBeInTheDocument();
    expect(honeypot).toHaveAttribute("tabindex", "-1");
    expect(honeypot.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it("does not submit a quote when the honeypot is filled", async () => {
    render(<QuoteWizard />);
    const honeypot = document.querySelector('input[name="website"]');
    fireEvent.change(honeypot, { target: { value: "https://spam.example" } });

    advanceToProjectDetails();
    chooseProduct();
    currentTime += 5000;
    fireEvent.click(screen.getByRole("button", { name: /submit quote request/i }));

    expect(await screen.findByRole("heading", { name: "Request Submitted!" })).toBeInTheDocument();
    expect(db.submitQuote).not.toHaveBeenCalled();
  });

  it("rejects a quote submitted before the four-second time gate", async () => {
    render(<QuoteWizard />);
    advanceToProjectDetails();
    chooseProduct();

    fireEvent.click(screen.getByRole("button", { name: /submit quote request/i }));

    expect(await screen.findByRole("heading", { name: "Request Submitted!" })).toBeInTheDocument();
    expect(db.submitQuote).not.toHaveBeenCalled();
    expect(track).not.toHaveBeenCalledWith("quote_submitted");
  });

  it("does not advance or track contact-step completion for invalid contact data", () => {
    render(<QuoteWizard />);
    fireEvent.change(screen.getByLabelText("Full name *"), { target: { value: "Jordan Rivera" } });
    fireEvent.change(screen.getByLabelText("Email *"), { target: { value: "not-an-email" } });
    fireEvent.change(screen.getByLabelText("Phone *"), { target: { value: "661-555-0100" } });

    const continueButton = screen.getByRole("button", { name: /continue/i });
    expect(continueButton).toBeDisabled();
    fireEvent.click(continueButton);

    expect(screen.getByText("Contact Information")).toBeInTheDocument();
    expect(screen.queryByText("What are we printing?")).not.toBeInTheDocument();
    expect(track).not.toHaveBeenCalledWith("quote_step_1_completed");
  });

  it("tracks completion of the contact step when valid details advance the wizard", () => {
    render(<QuoteWizard />);

    advanceToProjectDetails();

    expect(track).toHaveBeenCalledWith("quote_step_1_completed");
  });

  it("tracks contact-step completion only once per quote session", () => {
    render(<QuoteWizard />);
    advanceToProjectDetails();

    fireEvent.click(screen.getByRole("button", { name: /back/i }));
    expect(screen.getByText("Contact Information")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));

    const stepOneEvents = track.mock.calls.filter(([event]) => event === "quote_step_1_completed");
    expect(stepOneEvents).toHaveLength(1);
  });

  it("tracks both quote completion events after a successful submission", async () => {
    render(<QuoteWizard />);
    advanceToProjectDetails();
    chooseProduct();
    currentTime += 5000;

    fireEvent.click(screen.getByRole("button", { name: /submit quote request/i }));

    expect(await screen.findByRole("heading", { name: "Request Submitted!" })).toBeInTheDocument();
    await waitFor(() => {
      expect(track).toHaveBeenCalledWith("quote_step_2_completed");
      expect(track).toHaveBeenCalledWith("quote_submitted");
    });
  });

  it("does not track project-step completion when persistence fails", async () => {
    db.submitQuote.mockRejectedValueOnce(new Error("database unavailable"));
    render(<QuoteWizard />);
    advanceToProjectDetails();
    chooseProduct();
    currentTime += 5000;

    fireEvent.click(screen.getByRole("button", { name: /submit quote request/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/could not submit/i);
    expect(track).not.toHaveBeenCalledWith("quote_step_2_completed");
    expect(track).not.toHaveBeenCalledWith("quote_submitted");
  });
});
