"use client";

import { usePathname } from "next/navigation";
import { localeFromPathname } from "@/lib/locale";

export default function RootHtml({ children, className }) {
  const pathname = usePathname();
  const locale = localeFromPathname(pathname || "/");

  return (
    <html lang={locale} suppressHydrationWarning className={className}>
      <body>{children}</body>
    </html>
  );
}
