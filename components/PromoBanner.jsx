"use client";

// Dismissible promo bar — controlled from data/site.js → site.promo.
// Set text to "" to hide site-wide. Dismissal remembered per-message.

import { useState, useEffect } from "react";
import Link from "next/link";
import Icon from "./Icons";
import { site } from "@/data/site";
import { useLocale } from "@/components/LocaleProvider";
import { uiT } from "@/data/i18n-ui";

export default function PromoBanner() {
  const locale = useLocale();
  const t = uiT(locale);
  const promo = site.promo;
  const promoText = locale === "es" ? promo.textEs : promo.text;
  const promoHref = locale === "es" ? promo.hrefEs : promo.href;
  // render immediately (SSR-visible); hide after mount if previously dismissed
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!promoText) {
      setDismissed(false);
      return;
    }
    const storageKey = `hh4us_promo_${locale}_${promoText}`;
    const legacyEnglishKey = locale === "en" ? `hh4us_promo_${promoText}` : null;
    const isDismissed =
      localStorage.getItem(storageKey) === "1" ||
      (legacyEnglishKey && localStorage.getItem(legacyEnglishKey) === "1");

    if (isDismissed && legacyEnglishKey) localStorage.setItem(storageKey, "1");
    setDismissed(Boolean(isDismissed));
  }, [locale, promoText]);

  if (!promoText || dismissed) return null;

  return (
    <div className="relative bg-gold-400 text-center" role="region" aria-label={t.promo.regionLabel}>
      <Link
        href={promoHref}
        className="block px-10 py-2 text-sm font-extrabold uppercase tracking-wide text-ink-950 hover:underline"
      >
        ⚡ {promoText}
      </Link>
      <button
        type="button"
        aria-label={t.promo.dismiss}
        onClick={() => {
          localStorage.setItem(`hh4us_promo_${locale}_${promoText}`, "1");
          setDismissed(true);
        }}
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-ink-950/70 hover:text-ink-950"
      >
        <Icon name="close" className="h-4 w-4" />
      </button>
    </div>
  );
}
