import { CHRISTMAS_LOG_PRICE, christmasCakePrice } from "@/data/christmas";
// Generic BentoCake Studio partner-referral discount — step 2, DISPLAY ONLY.
// Mirrors welcomeDiscount.ts's role exactly: a preview estimate for Cart.tsx
// and Checkout.tsx, never the authoritative amount. The server
// (create-postfinance-payment) independently recomputes the eligible base
// from its own already-validated pricing and the real per-partner rate
// looked up from the `partners` table — this file is never trusted for
// anything financial, and no partner name/rate is ever hardcoded here.

// "Base cake price" — the flat size/pack price ALONE, before shape, flavour,
// design, extras or candles. Mirrors _shared/pricing.ts's CAKE_SIZES /
// DOT_CAKES_PACKS[...].price exactly (NOT welcomeDiscount.ts's
// WELCOME_VOUCHER_BASE, which is a deliberately different, frozen table) —
// duplicated here only because this Vite frontend can't import a Deno
// function's module; keep both in sync if either ever changes.
const PARTNER_BASE_CAKE_PRICE: Record<string, Record<string, number>> = {
  bento_cake: { bento: 40, retro: 40, medium: 85, large: 165 },
  rectangle_cake: { rectangle: 450, "rectangle-40": 350 },
  dot_cakes: {
    "dot-cakes-4": 28,
    "dot-cakes-6": 40,
    "dot-cakes-9": 58,
    "dot-cakes-12": 75,
    "dot-cakes-20": 120,
  },
};

// Fixed business rule for every partner (never partner-specific).
export const PARTNER_ELIGIBLE_PRODUCTS = new Set(["bento_cake", "rectangle_cake", "dot_cakes"]);

// F35 — influencer codes: also the Bento Kit (its base price, without shape,
// flavour or piping), edible printing and workshops (seat price ×
// participants = the line total); never candles. Mirrors
// INFLUENCER_ELIGIBLE_PRODUCTS / partnerBasePriceFor in
// _shared/partner-referral.ts (DIY_KIT_BASE_PRICE, EDIBLE_PRINTING_PRICE).
// Bûches (christmas_log): influencer codes only, on the log price without the
// filling supplement (Mel, 18.12.2026); never welcome or partner discount.
export const INFLUENCER_ELIGIBLE_PRODUCTS = new Set(["bento_cake", "rectangle_cake", "dot_cakes", "diy_kit", "edible_printing", "workshop", "christmas_log"]);
const FLAT_BASE_PRICE: Record<string, number> = { diy_kit: 40, edible_printing: 15, christmas_log: CHRISTMAS_LOG_PRICE };

export function getPartnerBaseCakePrice(item: { product: string; size: string; total?: number; style?: string }): number | null {
  if (item.product === "workshop") return typeof item.total === "number" ? item.total : null;
  // Noël : prix de Noël de la taille. Bûches : prix fixe (FLAT_BASE_PRICE), codes influenceurs seulement.
  if (item.product === "bento_cake") {
    const christmas = christmasCakePrice(item.style, item.size);
    if (christmas !== null) return christmas;
  }
  return FLAT_BASE_PRICE[item.product] ?? PARTNER_BASE_CAKE_PRICE[item.product]?.[item.size] ?? null;
}

// Sums the eligible base across every eligible item in the cart — the exact
// figure the partner discount rate is applied to. Never the real sale price
// (which includes flavour/extras/candles) — only ever this flat base.
export function computePartnerEligibleBase<T extends { product: string; size: string; total?: number }>(
  items: T[],
  kind: "partner" | "influencer" = "partner",
): number {
  const eligible = kind === "influencer" ? INFLUENCER_ELIGIBLE_PRODUCTS : PARTNER_ELIGIBLE_PRODUCTS;
  return items.reduce((sum, item) => {
    if (!eligible.has(item.product)) return sum;
    const base = getPartnerBaseCakePrice(item);
    return base === null ? sum : sum + base;
  }, 0);
}

export function computePartnerDiscountAmount(eligibleBase: number, discountRate: number): number {
  return Math.round(eligibleBase * discountRate * 100) / 100;
}
