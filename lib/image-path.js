export function normalizePublicImagePath(value) {
  const path = (value || "").trim();
  return path.startsWith("public/") ? `/${path.slice("public/".length)}` : path;
}
