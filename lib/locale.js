export function localeFromPathname(pathname) {
  return pathname === "/es" || pathname.startsWith("/es/") ? "es" : "en";
}
