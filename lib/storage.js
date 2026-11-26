"use client";

// Customer artwork lives in a private Supabase Storage bucket. Orders store
// object references, never permanent public URLs; authenticated admins request
// short-lived signed URLs when they need to inspect a file.

import { supabase, isSupabaseConfigured } from "./supabase";

const BUCKET = "artwork";
const PORTFOLIO_BUCKET = "portfolio";
const REFERENCE_PREFIX = "artwork://";
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set([
  "png", "jpg", "jpeg", "webp", "gif", "pdf", "ai", "eps", "svg",
  "stl", "3mf", "obj", "step", "stp",
]);

const safeName = (name) =>
  name.toLowerCase().replace(/[^a-z0-9.]+/g, "-").replace(/(^-|-$)/g, "");

function objectPath(reference) {
  if (reference.startsWith(REFERENCE_PREFIX)) return reference.slice(REFERENCE_PREFIX.length);
  if (/^https?:\/\//i.test(reference)) {
    try {
      const url = new URL(reference);
      const markers = [
        "/storage/v1/object/public/artwork/",
        "/storage/v1/object/sign/artwork/",
      ];
      const marker = markers.find((value) => url.pathname.includes(value));
      return marker ? decodeURIComponent(url.pathname.split(marker)[1]) : null;
    } catch {
      return null;
    }
  }
  return reference.replace(/^\/+/, "");
}

/** Upload and validate an object in the selected bucket. */
async function uploadObject(fileOrDataUrl, prefix, bucket) {
  if (!fileOrDataUrl) return null;
  if (!isSupabaseConfigured) throw new Error("Artwork storage is not configured");

  try {
    let blob = fileOrDataUrl;
    let ext = "png";

    if (typeof fileOrDataUrl === "string") {
      const res = await fetch(fileOrDataUrl);
      if (!res.ok) throw new Error("Could not read artwork data");
      blob = await res.blob();
      ext = (blob.type.split("/")[1] || "png").split("+")[0];
    } else {
      ext = (fileOrDataUrl.name?.split(".").pop() || "png").toLowerCase();
    }

    ext = ext === "jpeg" ? "jpg" : ext;
    if (!ALLOWED_EXTENSIONS.has(ext)) throw new Error("This artwork file type is not supported");
    if (!blob.size || blob.size > MAX_FILE_BYTES) {
      throw new Error("Artwork must be between 1 byte and 25 MB");
    }

    const id = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const fileName = typeof fileOrDataUrl === "string"
      ? `design.${ext}`
      : safeName(fileOrDataUrl.name) || `design.${ext}`;
    const path = `${safeName(prefix) || "design"}/${id}-${fileName}`;

    const { error } = await supabase.storage.from(bucket).upload(path, blob, {
      cacheControl: "3600",
      upsert: false,
    });
    if (error) throw error;
    return path;
  } catch (err) {
    console.error("Artwork upload failed:", err);
    throw err;
  }
}

/** Upload customer artwork and return a private object reference for the order. */
export async function uploadArtwork(fileOrDataUrl, prefix = "design") {
  if (!fileOrDataUrl) return null;
  const path = await uploadObject(fileOrDataUrl, prefix, BUCKET);
  return `${REFERENCE_PREFIX}${path}`;
}

/** Portfolio photos are public marketing assets, kept separate from customer files. */
export async function uploadPortfolioImage(fileOrDataUrl, prefix = "portfolio") {
  if (!fileOrDataUrl) return null;
  const path = await uploadObject(fileOrDataUrl, prefix, PORTFOLIO_BUCKET);
  const { data } = supabase.storage.from(PORTFOLIO_BUCKET).getPublicUrl(path);
  if (!data?.publicUrl) throw new Error("Storage did not return a portfolio image URL");
  return data.publicUrl;
}

/** Resolve a new object reference or a legacy Supabase public URL for an admin. */
export async function getArtworkUrl(reference) {
  const path = objectPath(reference);
  if (!path) return reference; // Preserve legacy non-Supabase external links.
  if (path.split("/").includes("..")) throw new Error("Invalid artwork reference");
  if (!isSupabaseConfigured) throw new Error("Artwork storage is not configured");

  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 300);
  if (error) throw error;
  if (!data?.signedUrl) throw new Error("Storage did not return a signed artwork URL");
  return data.signedUrl;
}
