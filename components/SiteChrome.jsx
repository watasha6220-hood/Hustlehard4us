"use client";

import { useLocale } from "@/components/LocaleProvider";
import { uiT } from "@/data/i18n-ui";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PromoBanner from "@/components/PromoBanner";
import EmailCapture from "@/components/EmailCapture";
import QuickContact from "@/components/QuickContact";

export default function SiteChrome({ children }) {
  const locale = useLocale();
  const t = uiT(locale);

  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-gold-400 focus:px-4 focus:py-2 focus:font-bold focus:text-ink-950"
      >
        {t.skipToContent}
      </a>
      <PromoBanner />
      <Navbar />
      <main id="main" role="main" lang={locale}>
        {children}
      </main>
      <EmailCapture />
      <Footer />
      <QuickContact />
    </>
  );
}
