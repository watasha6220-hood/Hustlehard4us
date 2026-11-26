import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AdminPanel from "@/components/admin/AdminPanel";
import { db } from "@/lib/db";

const authMocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
  onAuthStateChange: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: { auth: authMocks },
}));
vi.mock("@/lib/db", () => ({
  isSupabaseConfigured: true,
  db: {
    listQuotes: vi.fn().mockResolvedValue([]),
    listMessages: vi.fn().mockResolvedValue([]),
    listGangSheets: vi.fn().mockResolvedValue([]),
    listPrint3d: vi.fn().mockResolvedValue([]),
    listSubscribers: vi.fn().mockResolvedValue([]),
    updateQuote: vi.fn(),
  },
}));
vi.mock("@/components/admin/ProductsManager", () => ({ default: () => null }));
vi.mock("@/components/admin/Designs3DManager", () => ({ default: () => null }));
vi.mock("@/components/admin/PortfolioManager", () => ({ default: () => null }));
vi.mock("@/components/Icons", () => ({ default: () => null }));

describe("admin authentication", () => {
  beforeEach(() => {
    authMocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
    authMocks.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
    authMocks.signOut.mockResolvedValue({ error: null });
    db.listQuotes.mockResolvedValue([]);
    db.updateQuote.mockResolvedValue({});
    window.sessionStorage.clear();
  });

  it("uses email/password Supabase Auth instead of a public passcode", async () => {
    const session = { access_token: "test-token", user: { id: "owner-1", email: "owner@example.com", app_metadata: { hh4us_admin: true } } };
    authMocks.signInWithPassword.mockImplementation(async () => {
      const callback = authMocks.onAuthStateChange.mock.calls[0]?.[0];
      callback?.("SIGNED_IN", session);
      return { data: { session, user: session.user }, error: null };
    });
    render(<AdminPanel />);

    expect(screen.queryByLabelText("Passcode")).not.toBeInTheDocument();
    fireEvent.change(await screen.findByLabelText("Email"), { target: { value: "owner@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "not-a-real-password" } });
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));

    expect(await screen.findByRole("button", { name: /refresh/i })).toBeInTheDocument();
    expect(authMocks.signInWithPassword).toHaveBeenCalledWith({
      email: "owner@example.com",
      password: "not-a-real-password",
    });
    expect(window.sessionStorage.getItem("hh4us_admin")).toBeNull();
  });

  it("restores only a real Supabase session and signs out through Supabase", async () => {
    const session = { access_token: "test-token", user: { id: "owner-1", email: "owner@example.com", app_metadata: { hh4us_admin: true } } };
    window.sessionStorage.setItem("hh4us_admin", "1");
    authMocks.getSession.mockResolvedValueOnce({ data: { session: null }, error: null });
    const { unmount } = render(<AdminPanel />);
    expect(await screen.findByLabelText("Email")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /refresh/i })).not.toBeInTheDocument();
    unmount();

    authMocks.getSession.mockResolvedValueOnce({ data: { session }, error: null });
    render(<AdminPanel />);
    expect(await screen.findByRole("button", { name: /refresh/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /log out/i }));
    expect(authMocks.signOut).toHaveBeenCalled();
  });

  it("denies dashboard data to an authenticated user without the owner claim", async () => {
    const session = { access_token: "test-token", user: { id: "user-1", email: "user@example.com" } };
    authMocks.getSession.mockResolvedValue({ data: { session }, error: null });
    render(<AdminPanel />);

    expect(await screen.findByRole("heading", { name: "Admin access required" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /refresh/i })).not.toBeInTheDocument();
    expect(db.listQuotes).not.toHaveBeenCalled();
    expect(db.listMessages).not.toHaveBeenCalled();
  });

  it("saves an owner-approved total and Quoted status instead of approving the instant estimate", async () => {
    const session = { access_token: "test-token", user: { id: "owner-1", email: "owner@example.com", app_metadata: { hh4us_admin: true } } };
    authMocks.getSession.mockResolvedValue({ data: { session }, error: null });
    db.listQuotes.mockResolvedValue([{
      id: "quote-1",
      created_at: "2026-11-25T00:00:00Z",
      name: "Jordan",
      product: "Custom T-Shirts",
      quantity: 24,
      estimate: 40,
      status: "new",
      email: "jordan@example.com",
      phone: "661-555-0100",
    }]);
    db.updateQuote.mockResolvedValue({ id: "quote-1", approved_total: 60, status: "quoted" });
    render(<AdminPanel />);

    const approved = await screen.findByLabelText("Approved total for Jordan");
    fireEvent.change(approved, { target: { value: "60" } });
    fireEvent.click(screen.getByRole("button", { name: "Approve quote" }));

    await waitFor(() => expect(db.updateQuote).toHaveBeenCalledWith("quote-1", {
      approved_total: 60,
      status: "quoted",
    }));
  });
});
