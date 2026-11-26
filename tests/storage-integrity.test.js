import { beforeEach, describe, expect, it, vi } from "vitest";

const storageMocks = vi.hoisted(() => ({
  upload: vi.fn(),
  createSignedUrl: vi.fn(),
  getPublicUrl: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({
  isSupabaseConfigured: true,
  supabase: {
    storage: {
      from: () => ({
        upload: storageMocks.upload,
        createSignedUrl: storageMocks.createSignedUrl,
        getPublicUrl: storageMocks.getPublicUrl,
      }),
    },
  },
}));

import { getArtworkUrl, uploadArtwork, uploadPortfolioImage } from "@/lib/storage";

describe("artwork upload integrity", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("rejects a failed upload instead of silently returning null", async () => {
    storageMocks.upload.mockResolvedValueOnce({ error: new Error("bucket unavailable") });
    const file = new File(["artwork"], "logo.png", { type: "image/png" });

    await expect(uploadArtwork(file, "quotes")).rejects.toThrow("bucket unavailable");
  });

  it("stores a private object reference instead of a permanent public URL", async () => {
    storageMocks.upload.mockResolvedValueOnce({ error: null });
    const file = new File(["artwork"], "logo.png", { type: "image/png" });

    const reference = await uploadArtwork(file, "quotes");

    expect(reference).toMatch(/^artwork:\/\/quotes\/.+-logo\.png$/);
    expect(reference).not.toContain("https://");
  });

  it("creates a short-lived signed URL for an authenticated admin", async () => {
    storageMocks.createSignedUrl.mockResolvedValueOnce({
      data: { signedUrl: "https://example.test/signed-artwork" },
      error: null,
    });

    await expect(getArtworkUrl("artwork://quotes/logo.png")).resolves.toBe("https://example.test/signed-artwork");
    expect(storageMocks.createSignedUrl).toHaveBeenCalledWith("quotes/logo.png", 300);
  });

  it("keeps intentionally public portfolio images in their separate bucket", async () => {
    storageMocks.upload.mockResolvedValueOnce({ error: null });
    storageMocks.getPublicUrl.mockReturnValueOnce({
      data: { publicUrl: "https://example.test/portfolio/job.png" },
    });
    const file = new File(["image"], "job.png", { type: "image/png" });

    await expect(uploadPortfolioImage(file, "portfolio")).resolves.toBe("https://example.test/portfolio/job.png");
    expect(storageMocks.getPublicUrl).toHaveBeenCalledWith(expect.stringMatching(/^portfolio\/.+-job\.png$/));
  });
});
