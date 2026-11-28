"use client";

import Link from "next/link";
import Icon from "./Icons";
import { site } from "@/data/site";
import { services } from "@/data/services";
import { cities } from "@/data/cities";
import TrustBadges from "./TrustBadges";
import TrustBadgesEs from "./es/TrustBadgesEs";
import { useLocale } from "@/components/LocaleProvider";
import { uiT } from "@/data/i18n-ui";

export default function Footer() {
  const locale = useLocale();
  const t = uiT(locale);
  const isSpanish = locale === "es";
  const quickLinks = [
    { key: "shopProducts", href: "/shop" },
    { key: "gangSheet", href: "/gang-sheet" },
    { key: "printing3d", href: "/3d-printing" },
    { key: "recentWork", href: "/work" },
    { key: "quote", href: isSpanish ? "/es/cotizar" : "/quote" },
    { key: "track", href: "/track" },
    { key: "faq", href: "/faq" },
    { key: "blog", href: "/blog" },
    { key: "about", href: "/about" },
    { key: "contact", href: "/contact" },
  ];

  return (
    <footer role="contentinfo" className="border-t border-ink-700 bg-ink-900 bg-grit">
      <div className="container-x grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-4">
        {/* Brand */}
        <div>
          <div className="mb-4 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-gold-400 font-display text-sm text-ink-950">
              HH
            </span>
            <div className="leading-none">
              <p className="font-display text-sm uppercase text-white">Hustlehard4USDesigns</p>
              <p className="text-[11px] font-bold uppercase tracking-[0.35em] text-gold-400">Hustlehard4USDesigns</p>
            </div>
          </div>
          <p className="mb-5 text-sm leading-relaxed text-zinc-400">
            {t.footer.brandDescription}
          </p>
          <div className="flex gap-3">
            {[
              { name: "instagram", href: site.social.instagram, label: "Instagram" },
              { name: "facebook", href: site.social.facebook, label: "Facebook" },
              { name: "tiktok", href: site.social.tiktok, label: "TikTok" },
            ].map((s) => (
              <a
                key={s.name}
                href={s.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${site.name} ${isSpanish ? "en" : "on"} ${s.label}`}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-ink-700 text-zinc-300 transition hover:border-gold-400 hover:text-gold-400"
              >
                <Icon name={s.name} className="h-5 w-5" />
              </a>
            ))}
          </div>
        </div>

        {/* Services */}
        <nav aria-label={t.footer.servicesAria}>
          <h3 className="heading-md mb-4 text-base">{t.footer.servicesHeading}</h3>
          <ul className="space-y-2.5 text-sm text-zinc-400">
            {services.map((s) => (
              <li key={s.id}>
                <Link
                  href={isSpanish ? `/es#servicio-${s.id}` : `/services#${s.id}`}
                  className="transition hover:text-gold-300"
                >
                  {t.footer.serviceNames[s.id] || s.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        {/* Trust Badges */}
        {isSpanish ? <TrustBadgesEs compact /> : <TrustBadges compact />}

        {/* Quick links */}
        <nav aria-label={t.footer.quickLinksAria}>
          <h3 className="heading-md mb-4 text-base">{t.footer.quickLinksHeading}</h3>
          <ul className="space-y-2.5 text-sm text-zinc-400">
            {quickLinks.map((link) => (
              <li key={link.key}>
                <Link href={link.href} className="transition hover:text-gold-300">
                  {t.footer.links[link.key]}
                </Link>
              </li>
            ))}
            <li>
              <Link
                href={isSpanish ? "/" : "/es"}
                className="font-semibold text-gold-400 transition hover:text-gold-300"
              >
                {isSpanish ? t.footer.links.english : t.footer.links.spanish}
              </Link>
            </li>
          </ul>
          <h3 className="heading-md mb-3 mt-6 text-base">{t.footer.areasHeading}</h3>
          <ul className="flex flex-wrap gap-x-3 gap-y-1.5 text-sm text-zinc-400">
            {cities.map((c) => (
              <li key={c.slug}>
                <Link href={`/areas/${c.slug}`} className="transition hover:text-gold-300">
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        {/* Contact */}
        <div>
          <h3 className="heading-md mb-4 text-base">{t.footer.contactHeading}</h3>
          <ul className="space-y-3 text-sm text-zinc-400">
            <li className="flex gap-3">
              <Icon name="pin" className="h-5 w-5 shrink-0 text-gold-400" />
              <address className="not-italic">
                {site.address.street}
                <br />
                {site.address.city}, {site.address.stateShort} {site.address.zip}
              </address>
            </li>
            <li className="flex gap-3">
              <Icon name="phone" className="h-5 w-5 shrink-0 text-gold-400" />
              <a href={site.phoneHref} className="transition hover:text-gold-300">{site.phone}</a>
            </li>
            <li className="flex gap-3">
              <Icon name="mail" className="h-5 w-5 shrink-0 text-gold-400" />
              <a href={`mailto:${site.email}`} className="break-all transition hover:text-gold-300">{site.email}</a>
            </li>
            <li className="flex gap-3">
              <Icon name="clock" className="h-5 w-5 shrink-0 text-gold-400" />
              <div>
                {t.footer.hours.map((h) => (
                  <p key={h.days}>
                    <span className="font-semibold text-zinc-300">{h.days}:</span> {h.time}
                  </p>
                ))}
              </div>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-ink-700">
        <div className="container-x flex flex-col items-center justify-between gap-2 py-5 text-xs text-zinc-500 sm:flex-row">
          <p>© {new Date().getFullYear()} {site.name}. <span>{t.footer.copyright}</span></p>
          <p>{t.footer.serviceArea}</p>
        </div>
      </div>
    </footer>
  );
}
