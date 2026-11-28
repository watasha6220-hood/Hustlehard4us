"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Icon from "./Icons";
import { site } from "@/data/site";
import { useLocale } from "@/components/LocaleProvider";
import { uiT } from "@/data/i18n-ui";

/** Floating quick-contact button: WhatsApp, SMS, and Call */
export default function QuickContact() {
  const [open, setOpen] = useState(false);
  const locale = useLocale();
  const t = uiT(locale);
  // Tawk.to: 20px inset + 64px launcher + 12px gap = 96px (right-24).
  const hasTawkChat = Boolean(
    process.env.NEXT_PUBLIC_TAWK_PROPERTY_ID && process.env.NEXT_PUBLIC_TAWK_WIDGET_ID,
  );

  const actions = [
    { key: "whatsapp", label: t.quickContact.whatsapp, href: site.whatsappHref, icon: "chat", bg: "bg-[#25D366]" },
    { key: "text", label: t.quickContact.text, href: site.smsHref, icon: "mail", bg: "bg-sky-500" },
    { key: "call", label: t.quickContact.call, href: site.phoneHref, icon: "phone", bg: "bg-gold-400" },
  ];

  return (
    <div className={`fixed bottom-5 ${hasTawkChat ? "right-24" : "right-5"} z-50 flex flex-col items-end gap-3`}>
      <AnimatePresence>
        {open &&
          actions.map((a, i) => (
            <motion.a
              key={a.key}
              href={a.href}
              target={a.key === "whatsapp" ? "_blank" : undefined}
              rel={a.key === "whatsapp" ? "noopener noreferrer" : undefined}
              initial={{ opacity: 0, y: 12, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.9 }}
              transition={{ delay: i * 0.05 }}
              className={`flex items-center gap-2 rounded-full ${a.bg} py-2.5 pl-4 pr-5 text-sm font-bold text-ink-950 shadow-card`}
              aria-label={a.label}
            >
              <Icon name={a.icon} className="h-4 w-4" />
              {a.label}
            </motion.a>
          ))}
      </AnimatePresence>

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? t.quickContact.closeMenu : t.quickContact.openMenu}
        className="flex h-14 w-14 items-center justify-center rounded-full bg-gold-300 text-ink-950 shadow-glow transition hover:bg-gold-400 active:scale-95"
      >
        <Icon name={open ? "close" : "chat"} className="h-6 w-6" />
      </button>
    </div>
  );
}
