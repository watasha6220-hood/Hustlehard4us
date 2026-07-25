\"use client\";

import { useState, useMemo, useEffect } from \"react\";
import { AnimatePresence, motion } from \"framer-motion\";
import Icon from \"./Icons\";
import UploadPreview from \"./UploadPreview\";
import { site } from \"@/data/site\";
import { db } from \"@/lib/db\";
import { uploadArtwork } from \"@/lib/storage\";
import { wizardT } from \"@/data/i18n-es\";
import { track } from \"@/lib/track\";
import { useSpamGuard, HoneypotField } from \"@/lib/spam\";

/* ---- Pricing engine (edit rates here) -------------------------------- */
const PRICING = {
  \"custom-t-shirts\": { label: \"Custom T-Shirts\", base: 14.99, unit: \"shirt\", garment: \"shirt\" },
  \"hoodies\": { label: \"Hoodies & Sweatshirts\", base: 34.99, unit: \"hoodie\", garment: \"shirt\" },
  \"banners\": { label: \"Banners & Signs\", base: 45, unit: \"banner\", garment: \"banner\" },
  \"gang-sheets\": { label: \"DTF Gang Sheets\", base: 7.99, unit: \"linear ft\", garment: \"banner\" },
  \"embroidery\": { label: \"Embroidery (hats/polos)\", base: 24.99, unit: \"piece\", garment: \"shirt\" },
  \"displays\": { label: \"Custom Displays / Booths\", base: 499, unit: \"setup\", garment: \"banner\" },
};

/* Bulk discount tiers — the more you order, the lower the per-unit price */
const TIERS = [
  { min: 100, discount: 0.3, label: \"100+ units — 30% off\" },
  { min: 50, discount: 0.22, label: \"50–99 units — 22% off\" },
  { min: 24, discount: 0.15, label: \"24–49 units — 15% off\" },
  { min: 12, discount: 0.08, label: \"12–23 units — 8% off\" },
  { min: 1, discount: 0, label: \"1–11 units — standard rate\" },
];

const COLOR_OPTIONS = [\"Black\", \"White\", \"Gold\", \"Navy\", \"Red\", \"Heather Gray\", \"Teal\", \"Custom / Mixed\"];
const PRINT_OPTIONS = [\"DTG (full color)\", \"Screen Print\", \"Vinyl (HTV)\", \"Embroidery\", \"DTF Transfer\", \"Not sure — recommend for me\"];

/* Map shop product ids (from ?product= query) to wizard product keys */
const productMap = {
  \"classic-custom-tee\": \"custom-t-shirts\",
  \"full-color-dtg-tee\": \"custom-t-shirts\",
  \"team-tee-pack\": \"custom-t-shirts\",
  \"heavyweight-hoodie\": \"hoodies\",
  \"embroidered-snapback\": \"embroidery\",
  \"embroidered-polo\": \"embroidery\",
  \"vinyl-banner\": \"banners\",
  \"dtf-gang-sheet\": \"gang-sheets\",
  \"event-booth-package\": \"displays\",
};

export default function QuoteWizard({ initialProduct, lang = \"en\" }) {
  const t = wizardT(lang);
  const steps = t.steps; // we will override step labels for two-step flow
  const guard = useSpamGuard(4);
  const [step, setStep] = useState(0); // 0 = contact, 1 = details
  const [submitted, setSubmitted] = useState(false);
  const [form, setForm] = useState({
    product: productMap[initialProduct] || \"\",
    file: null,
    needsDesign: false,
    quantity: 24,
    colors: [],
    printMethod: \"\",
    notes: \"\",
    name: \"\",
    email: \"\",
    phone: \"\",
    referral: \"\",
  });

  useEffect(() => {
    track(\"quote_started\");
  }, []);

  useEffect(() => {
    if (productMap[initialProduct]) {
      setForm(f => ({ ...f, product: productMap[initialProduct] }));
    }
  }, [initialProduct]);

  const set = patch => setForm(f => ({ ...f, ...patch }));

  const pricing = PRICING[form.product];
  const estimate = useMemo(() => {
    if (!pricing) return null;
    const qty = Math.max(1, Number(form.quantity) || 1);
    const tier = TIERS.find(t => qty >= t.min) || TIERS[TIERS.length - 1];
    const unit = pricing.base * (1 - tier.discount);
    const design = form.needsDesign ? 45 : 0;
    return {
      qty,
      unit,
      tier,
      design,
      total: unit * qty + design,
    };
  }, [pricing, form.quantity, form.needsDesign]);

  const canNext = () => {
    if (step === 0) {
      // Step 0: need email and phone
      return form.email.trim() !== \"\" && form.phone.trim() !== \"\";
    }
    // Step 1: need product, quantity, and contact info (name, email, phone)
    return (
      !!form.product &&
      Number(form.quantity) >= 1 &&
      form.name.trim() !== \"\" &&
      form.email.trim() !== \"\" &&
      form.phone.trim() !== \"\"
    );
  };

  const [saving, setSaving] = useState(false);

  const submit = async e => {
    e.preventDefault();
    if (!canNext() || saving) return;
    // spam guard: honeypot filled or submitted inhumanly fast → silently drop
    if (guard.isSpam()) {
      setSubmitted(true);
      return;
    }
    setSaving(true);
    try {
      // Upload the design file to Supabase Storage (null in demo mode)
      const artworkUrl = form.file ? await uploadArtwork(form.file, \"quotes\") : null;
      // Saves to Supabase when configured, or local demo storage otherwise.
      // NOTE: product/colors are stored as English values even on /es —
      // the admin panel always reads in English. lang tags the lead 🇪🇸.
      await db.submitQuote({
        artwork_url: artworkUrl,
        product: pricing?.label || form.product,
        quantity: Number(form.quantity) || 1,
        colors: form.colors,
        print_method: form.printMethod || null,
        needs_design: form.needsDesign,
        notes: form.notes || null,
        name: form.name,
        email: form.email,
        phone: form.phone,
        referral: form.referral || null,
        lang,
        estimate: estimate ? Number(estimate.total.toFixed(2)) : null,
        status: \"new\",
      });
      track(\"quote_submitted\");
    } catch (err) {
      console.error(\"Quote save failed:\", err);
    } finally {
      setSaving(false);
      setSubmitted(true);
      window.scrollTo({ top: 0, behavior: \"smooth\" });
    }
  };

  if (submitted) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className=\"card mx-auto max-w-2xl p-8 text-center sm:p-12\"
        role=\"status\"
      >
        <span className=\"mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-gold-400 text-ink-950\">
          <Icon name=\"check\" className=\"h-8 w-8\" />
        </span>
        <h2 className=\"heading-lg mb-3\">{t.successTitle}</h2>
        <p className=\"mb-2 text-zinc-400\">
          {t.successBody(form.name.split(\" \")[0], pricing ? (lang === \"es\" ? t.products[form.product] || pricing.label : pricing.label.toLowerCase()) : \"\")}
        </p>
        {estimate && (
          <p className=\"mb-6 text-zinc-400\">
            {t.successEst}{\" \"}
            <span className=\"font-bold text-gold-400\">
              ${estimate.total.toFixed(2)}
            </span>{\" \"}
            <span className=\"text-sm\">{t.successEstNote}</span>
          </p>
        )}
        <p className=\"mb-8 text-zinc-400\">
          {t.successFollow} <strong className=\"text-white\">{t.oneDay}</strong>. {t.needFaster}{\" \"}
          <a href={site.phoneHref} className=\"font-bold text-gold-400 hover:underline\">
            {site.phone}
          </a>.
        </p>
        <button
          type=\"button\"
          className=\"btn-secondary\"
          onClick={() => {
            setSubmitted(false);
            setStep(0);
          }}
        >
          {t.another}
        </button>
      </motion.div>
    );
  }

  return (
    <form onSubmit={submit} className=\"mx-auto max-w-3xl\" aria-label=\"Quote request wizard\">
      {/* Progress */}
      <ol className=\"mb-10 flex items-center justify-between gap-1\" aria-label=\"Quote steps\">
        {/* Step labels: Contact Info, Project Details */}
        {[\"Contact Info\", \"Project Details\"].map((label, i) => (
          <li key={i} className=\"flex flex-1 flex-col items-center gap-2\">
            <span className=\"flex w-full items-center\">
              <span
                className={`h-1 flex-1 rounded ${i === 0 ? \"opacity-0\" : i <= step ? \"bg-gold-400\" : \"bg-ink-700\"}`}
                aria-hidden=\"true\"
              />
              <button
                type=\"button\"
                onClick={() => i < step && setStep(i)}
                aria-current={i === step ? \"step\" : undefined}
                aria-label={`Step ${i + 1}: ${label}${i < step ? \" (completed, click to return)\" : \"\"}`}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-extrabold transition ${\n                  i < step
                    ? \"cursor-pointer bg-gold-400 text-ink-950\"\n
                    : i === step
                    ? \"bg-gold-400 text-ink-950 shadow-glow\"\n
                    : \"bg-ink-700 text-zinc-400\"\n                }`}
              >
                {i < step ? <Icon name=\"check\" className=\"h-4 w-4\" /> : i + 1}
              </button>
              <span
                className={`h-1 flex-1 rounded ${i === 1 ? \"opacity-0\" : i < step ? \"bg-gold-400\" : \"bg-ink-700\"}`}
                aria-hidden=\"true\"
              />
            </span>
            <span className={`text-[11px] font-bold uppercase tracking-wider ${i <= step ? \"text-gold-400\" : \"text-zinc-600\"}`}>
              {label}
            </span>
          </li>
        ))}
      </ol>

      <div className=\"card p-6 sm:p-10\">
        <AnimatePresence mode=\"wait\">
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ duration: 0.25 }}
          >
            {/* STEP 0 — Contact Info (email & phone) */}
            {step === 0 && (
              <fieldset>
                <legend className=\"heading-md mb-2\">Contact Information</legend>
                <p className=\"mb-6 text-sm text-zinc-400\">
                  We’ll use this to follow up on your quote. No spam, ever.
                </p>
                <div className=\"grid gap-4 sm:grid-cols-2\">
                  <div>
                    <label className=\"block mb-2 font-medium text-zinc-300\">Email *</label>
                    <input
                      type=\"email\"
                      required
                      autoComplete=\"email\"
                      value={form.email}
                      onChange={e => set({ email: e.target.value })}
                      className=\"input w-full placeholder:text-zinc-400\"
                      placeholder=\"you@business.com\"
                    />
                  </div>
                  <div>
                    <label className=\"block mb-2 font-medium text-zinc-300\">Phone *</label>
                    <input
                      type=\"tel\"
                      required
                      autoComplete=\"tel\"
                      value={form.phone}
                      onChange={e => set({ phone: e.target.value })}
                      className=\"input w-full placeholder:text-zinc-400\"
                      placeholder=\"(661) 555-0123\"
                    />
                  </div>
                </div>
              </fieldset>
            )}

            {/* STEP 1 — Project Details */}
            {step === 1 && (
              <>
                {/* Product */}
                <fieldset>
                  <legend className=\"heading-md mb-2\">What are we printing?</legend>
                  <p className=\"mb-6 text-sm text-zinc-400\">Pick the product closest to your project.</p>
                  <div className=\"grid gap-3 sm:grid-cols-2\">
                    {Object.entries(PRICING).map(([key, p]) => (
                      <label
                        key={key}
                        className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-4 transition ${form.product === key ? \"border-gold-400 bg-gold-400/10\" : \"border-ink-700 bg-ink-800/50 hover:border-zinc-500\"}`}
                      >
                        <span>
                          <span className=\"block font-bold text-white\">{p.label}</span>
                          <span className=\"text-sm text-zinc-500\">{lang === \"es\" ? \"desde\" : \"from\"} ${p.base.toFixed(2)} / {p.unit}</span>
                        </span>
                        <input
                          type=\"radio\"
                          name=\"product\"
                          value={key}
                          checked={form.product === key}
                          onChange={() => set({ product: key })}
                          className=\"h-5 w-5 accent-gold-400\"
                        />
                      </label>
                    ))}
                  </div>
                </fieldset>

                {/* Design upload */}
                <fieldset>
                  <legend className=\"heading-md mb-2\">Design</legend>
                  <p className=\"mb-6 text-sm text-zinc-400\">
                    Have artwork ready? Drop it below and watch the live mockup. No art yet? No problem — our designers can create it.
                  </p>
                  <UploadPreview garment={pricing?.garment || \"shirt\"} onFile={file => set({ file })}/>
                  <label className=\"mt-6 flex cursor-pointer items-center gap-3 rounded-xl border border-ink-700 bg-ink-800/50 p-4\">
                    <input
                      type=\"checkbox\"
                      checked={form.needsDesign}
                      onChange={e => set({ needsDesign: e.target.checked })}
                      className=\"h-5 w-5 accent-gold-400\"
                    />
                    <span className=\"text-sm\">
                      <span className=\"font-bold text-white\">I need design help</span> <span className=\"text-zinc-400\">— add professional design service (+$45, includes 2 revisions)</span>
                    </span>
                  </label>
                </fieldset>

                {/* Quantity */}
                <fieldset>
                  <legend className=\"heading-md mb-2\">How many do you need?</legend>
                  <p className=\"mb-6 text-sm text-zinc-400\">Bulk pricing kicks in automatically — watch your per-unit price drop.</p>
                  <label className=\"label\" htmlFor=\"qty\">
                    Quantity ({pricing?.unit || \"units\"})
                  </label>
                  <input
                    id=\"qty\"
                    type=\"number\"
                    min={1}
                    max={100000}
                    value={form.quantity}
                    onChange={e => set({ quantity: e.target.value })}
                    className=\"input max-w-[180px] text-lg font-bold\"
                  />
                  <div className=\"mt-4 flex flex-wrap gap-2\">
                    {[12, 24, 50, 100, 250].map(q => (
                      <button
                        key={q}
                        type=\"button\"
                        onClick={() => set({ quantity: q })}
                        className={`rounded-full border px-4 py-1.5 text-sm font-bold transition ${Number(form.quantity) === q ? \"border-gold-400 bg-gold-400 text-ink-950\" : \"border-ink-700 text-zinc-300 hover:border-gold-400\"}`}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                  {estimate && (
                    <div className=\"mt-8 rounded-xl border border-gold-400/40 bg-gold-400/5 p-5\" aria-live=\"polite\">
                      <p className=\"mb-1 text-xs font-bold uppercase tracking-widest text-gold-400\">
                        Bulk pricing — {estimate.tier.label}
                      </p>
                      <p className=\"text-2xl font-extrabold text-white\">
                        ${estimate.unit.toFixed(2)}
                        <span className=\"text-sm font-semibold text-zinc-400\"> / {pricing.unit}</span>
                        <span className=\"mx-3 text-zinc-600\">•</span>
                        <span className=\"text-gold-400\">${(estimate.unit * estimate.qty).toFixed(2)} total</span>
                      </p>
                    </div>
                  )}
                </fieldset>

                {/* Options */}
                <fieldset>
                  <legend className=\"heading-md mb-2\">Colors & options</legend>
                  <p className=\"mb-6 text-sm text-zinc-400\">Select all garment/material colors you want, plus your preferred print method.</p>

                  <p className=\"label\">Colors</p>
                  <div className=\"mb-6 flex flex-wrap gap-2\" role=\"group\" aria-label=\"Color options\">
                    {COLOR_OPTIONS.map(c => {
                      const active = form.colors.includes(c);
                      return (
                        <button
                          key={c}
                          type=\"button\"
                          aria-pressed={active}
                          onClick={() =>
                            set({
                              colors: active
                                ? form.colors.filter(x => x !== c)
                                : [...form.colors, c],
                            })
                          }
                          className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${active
                            ? \"border-gold-400 bg-gold-400 text-ink-950\"
                            : \"border-ink-700 text-zinc-300 hover:border-gold-400\"}`}
                        >
                          {c}
                        </button>
                      );
                    })}
                  </div>

                  <label className=\"label\" htmlFor=\"method\">Print method</label>
                  <select
                    id=\"method\"
                    value={form.printMethod}
                    onChange={e => set({ printMethod: e.target.value })}
                    className=\"input mb-6\"
                  >
                    <option value=\"\">{t.methodPlaceholder}</option>
                    {PRINT_OPTIONS.map(p => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </fieldset>

                {/* Notes */}
                <fieldset>
                  <legend className=\"heading-md mb-2\">Project notes</legend>
                  <p className=\"mb-6 text-sm text-zinc-400\">Sizes breakdown, deadline, placement (front/back/sleeve), anything else we should know…</p>
                  <textarea
                    id=\"notes\"
                    rows={4}
                    value={form.notes}
                    onChange={e => set({ notes: e.target.value })}
                    placeholder=\"Sizes breakdown, deadline, placement (front/back/sleeve), anything else we should know…\"
                    className=\"input resize-none\"
                  />
                </fieldset>

                {/* Name (already have email/phone from step 0) */}
                <fieldset>
                  <legend className=\"heading-md mb-2\">Your info</legend>
                  <p className=\"mb-6 text-sm text-zinc-400\">So we know who to address the quote to.</p>
                  <div className=\"grid gap-4 sm:grid-cols-2\">
                    <div>
                      <label className=\"block mb-2 font-medium text-zinc-300\">Full name *</label>
                      <input
                        id=\"q-name\"
                        required
                        autoComplete=\"name\"
                        value={form.name}
                        onChange={e => set({ name: e.target.value })}
                        className=\"input w-full placeholder:text-zinc-400\"
                        placeholder=\"Jordan Rivera\"
                      />
                    </div>
                  </div>
                </fieldset>

                {/* Referral (optional) */}
                <fieldset>
                  <legend className=\"heading-md mb-2\">Referral / promo code (optional)</legend>
                  <p className=\"mb-6 text-sm text-zinc-400\">Friend's name or promo code</p>
                  <input
                    id=\"q-ref\"
                    value={form.referral}
                    onChange={e => set({ referral: e.target.value })}
                    className=\"input w-full placeholder:text-zinc-400\"
                    placeholder=\"Friend's name or promo code\"
                  />
                </fieldset>
              </>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Nav buttons */}
        <div className=\"mt-8 flex items-center justify-between gap-4\">
          <button
            type=\"button\"
            onClick={() => setStep(s => Math.max(0, s - 1))}
            disabled={step === 0}
            className=\"btn-secondary disabled:pointer-events-none disabled:opacity-30\"
          >
            <Icon name=\"arrowLeft\" className=\"h-4 w-4\" /> Back
          </button>

          {step < 1 ? (
            <button
              type=\"button\"
              onClick={() => canNext() && setStep(s => s + 1)}
              disabled={!canNext()}
              className=\"btn-primary disabled:pointer-events-none disabled:opacity-40\"
            >
              Continue <Icon name=\"arrowRight\" className=\"h-4 w-4\" />
            </button>
          ) : (
            <button
              type=\"submit\"
              disabled={!canNext() || saving}
              className=\"btn-primary disabled:pointer-events-none disabled:opacity-40\"
            >
              {saving ? \"Submitting…\" : \"Submit Quote Request\"} <Icon name=\"check\" className=\"h-4 w-4\" />
            </button>
          )}
        </div>
      </div>
    </form>
  );
}