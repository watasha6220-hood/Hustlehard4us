import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Designs3DManager from "@/components/admin/Designs3DManager";
import PortfolioManager from "@/components/admin/PortfolioManager";
import ProductsManager from "@/components/admin/ProductsManager";
import { normalizePublicImagePath } from "@/lib/image-path";

const dbMocks = vi.hoisted(() => ({
  listDesigns3d: vi.fn(),
  listPortfolio: vi.fn(),
  listProducts: vi.fn(),
  upsertDesign3d: vi.fn(),
  upsertPortfolio: vi.fn(),
  upsertProduct: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ db: dbMocks }));
vi.mock("@/lib/supabase", () => ({ isSupabaseConfigured: false }));
vi.mock("@/lib/storage", () => ({ uploadPortfolioImage: vi.fn() }));

describe("normalizePublicImagePath", () => {
  it("changes only a leading public/ prefix", () => {
    expect(normalizePublicImagePath("/images/3d/design.jpg")).toBe("/images/3d/design.jpg");
    expect(normalizePublicImagePath("public/images/3d/design.jpg")).toBe("/images/3d/design.jpg");
    expect(normalizePublicImagePath("http://example.test/image.jpg")).toBe(
      "http://example.test/image.jpg",
    );
    expect(normalizePublicImagePath("https://example.test/public/image.jpg")).toBe(
      "https://example.test/public/image.jpg",
    );
  });

  it("trims whitespace around pasted values", () => {
    expect(normalizePublicImagePath("  /images/3d/design.jpg  ")).toBe("/images/3d/design.jpg");
    expect(normalizePublicImagePath("  public/images/3d/design.jpg  ")).toBe(
      "/images/3d/design.jpg",
    );
  });
});

describe("admin image paths", () => {
  beforeEach(() => {
    dbMocks.listDesigns3d.mockResolvedValue([]);
    dbMocks.listPortfolio.mockResolvedValue([]);
    dbMocks.listProducts.mockResolvedValue([]);
    dbMocks.upsertDesign3d.mockResolvedValue({});
    dbMocks.upsertPortfolio.mockResolvedValue({});
    dbMocks.upsertProduct.mockResolvedValue({});
  });

  it("stores a product image as a public-site path instead of a filesystem path", async () => {
    render(<ProductsManager />);
    fireEvent.click(screen.getByRole("button", { name: "+ Add Product" }));
    fireEvent.change(screen.getByLabelText("Name *"), { target: { value: "Test Product" } });
    fireEvent.change(screen.getByLabelText("Price * (number)"), { target: { value: "25" } });
    fireEvent.change(screen.getByLabelText("Image path or URL *"), {
      target: { value: "public/images/products/test.jpg" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Product" }));

    await waitFor(() => {
      expect(dbMocks.upsertProduct).toHaveBeenCalledWith(
        expect.objectContaining({ image: "/images/products/test.jpg" }),
      );
    });
  });

  it("stores a 3D design image as a public-site path instead of a filesystem path", async () => {
    render(<Designs3DManager />);
    fireEvent.click(screen.getByRole("button", { name: "+ Add 3D Design" }));
    fireEvent.change(screen.getByLabelText("Name *"), { target: { value: "Test Design" } });
    fireEvent.change(screen.getByLabelText("Image path or URL *"), {
      target: { value: "public/images/3d/test.jpg" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Design" }));

    await waitFor(() => {
      expect(dbMocks.upsertDesign3d).toHaveBeenCalledWith(
        expect.objectContaining({ image: "/images/3d/test.jpg" }),
      );
    });
  });

  it("stores a portfolio image as a public-site path instead of a filesystem path", async () => {
    render(<PortfolioManager />);
    fireEvent.click(screen.getByRole("button", { name: "+ Add Job" }));
    fireEvent.change(screen.getByLabelText("Title *"), { target: { value: "Test Job" } });
    fireEvent.change(screen.getByLabelText("Image path or URL"), {
      target: { value: "public/images/portfolio/test.jpg" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Job" }));

    await waitFor(() => {
      expect(dbMocks.upsertPortfolio).toHaveBeenCalledWith(
        expect.objectContaining({ image: "/images/portfolio/test.jpg" }),
      );
    });
  });

  it("preserves a complete external image URL", async () => {
    render(<ProductsManager />);
    fireEvent.click(screen.getByRole("button", { name: "+ Add Product" }));
    fireEvent.change(screen.getByLabelText("Name *"), { target: { value: "Test Product" } });
    fireEvent.change(screen.getByLabelText("Price * (number)"), { target: { value: "25" } });
    fireEvent.change(screen.getByLabelText("Image path or URL *"), {
      target: { value: "https://example.test/photo.jpg" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Product" }));

    await waitFor(() => {
      expect(dbMocks.upsertProduct).toHaveBeenCalledWith(
        expect.objectContaining({ image: "https://example.test/photo.jpg" }),
      );
    });
  });

  it("normalizes a loaded product path for display, editing, saving, and visibility changes", async () => {
    dbMocks.listProducts.mockResolvedValue([
      {
        id: "legacy-product",
        name: "Legacy Product",
        category: "Apparel",
        price: 25,
        price_note: "from",
        image: "public/images/products/legacy.jpg",
        badge: null,
        featured: false,
        description: "",
        options: [],
        active: true,
      },
    ]);
    render(<ProductsManager />);

    let name = await screen.findByText("Legacy Product");
    let row = name.closest("tr");
    expect(row.querySelector("img")).toHaveAttribute("src", "/images/products/legacy.jpg");

    fireEvent.click(within(row).getByRole("button", { name: "Edit" }));
    expect(screen.getByLabelText("Image path or URL *")).toHaveValue(
      "/images/products/legacy.jpg",
    );
    fireEvent.click(screen.getByRole("button", { name: "Save Product" }));

    await waitFor(() => {
      expect(dbMocks.upsertProduct).toHaveBeenCalledWith(
        expect.objectContaining({ image: "/images/products/legacy.jpg" }),
      );
    });

    dbMocks.upsertProduct.mockClear();
    name = await screen.findByText("Legacy Product");
    row = name.closest("tr");
    fireEvent.click(within(row).getByRole("button", { name: "Hide" }));

    await waitFor(() => {
      expect(dbMocks.upsertProduct).toHaveBeenCalledWith(
        expect.objectContaining({ image: "/images/products/legacy.jpg", active: false }),
      );
    });
  });

  it("normalizes a loaded 3D design path for display, editing, saving, and visibility changes", async () => {
    dbMocks.listDesigns3d.mockResolvedValue([
      {
        id: "legacy-design",
        name: "Legacy Design",
        image: "public/images/3d/legacy.jpg",
        weight_grams: 50,
        size_note: "",
        badge: null,
        blurb: "",
        flat_price: null,
        flat_note: "",
        active: true,
      },
    ]);
    render(<Designs3DManager />);

    let name = await screen.findByText("Legacy Design");
    let row = name.closest("tr");
    expect(row.querySelector("img")).toHaveAttribute("src", "/images/3d/legacy.jpg");

    fireEvent.click(within(row).getByRole("button", { name: "Edit" }));
    expect(screen.getByLabelText("Image path or URL *")).toHaveValue("/images/3d/legacy.jpg");
    fireEvent.click(screen.getByRole("button", { name: "Save Design" }));

    await waitFor(() => {
      expect(dbMocks.upsertDesign3d).toHaveBeenCalledWith(
        expect.objectContaining({ image: "/images/3d/legacy.jpg" }),
      );
    });

    dbMocks.upsertDesign3d.mockClear();
    name = await screen.findByText("Legacy Design");
    row = name.closest("tr");
    fireEvent.click(within(row).getByRole("button", { name: "Hide" }));

    await waitFor(() => {
      expect(dbMocks.upsertDesign3d).toHaveBeenCalledWith(
        expect.objectContaining({ image: "/images/3d/legacy.jpg", active: false }),
      );
    });
  });

  it("normalizes a loaded portfolio path for display, editing, saving, and visibility changes", async () => {
    dbMocks.listPortfolio.mockResolvedValue([
      {
        id: "legacy-job",
        title: "Legacy Job",
        category: "Apparel",
        image: "public/images/portfolio/legacy.jpg",
        caption: "",
        active: true,
      },
    ]);
    render(<PortfolioManager />);

    let title = await screen.findByText("Legacy Job");
    let card = title.closest(".card");
    expect(card.querySelector("img")).toHaveAttribute("src", "/images/portfolio/legacy.jpg");

    fireEvent.click(within(card).getByRole("button", { name: "Edit" }));
    expect(screen.getByLabelText("Image path or URL")).toHaveValue("/images/portfolio/legacy.jpg");
    fireEvent.click(screen.getByRole("button", { name: "Save Job" }));

    await waitFor(() => {
      expect(dbMocks.upsertPortfolio).toHaveBeenCalledWith(
        expect.objectContaining({ image: "/images/portfolio/legacy.jpg" }),
      );
    });

    dbMocks.upsertPortfolio.mockClear();
    title = await screen.findByText("Legacy Job");
    card = title.closest(".card");
    fireEvent.click(within(card).getByRole("button", { name: "Hide" }));

    await waitFor(() => {
      expect(dbMocks.upsertPortfolio).toHaveBeenCalledWith(
        expect.objectContaining({ image: "/images/portfolio/legacy.jpg", active: false }),
      );
    });
  });
});
