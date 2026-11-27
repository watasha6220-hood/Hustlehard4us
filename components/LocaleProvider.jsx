"use client";

import { createContext, useContext, useEffect } from "react";
import { usePathname } from "next/navigation";
import { localeFromPathname } from "@/lib/locale";

const LocaleContext = createContext("en");

export function useLocale() {
  return useContext(LocaleContext);
}

export default function LocaleProvider({ children }) {
  const pathname = usePathname();
  const locale = localeFromPathname(pathname);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}
