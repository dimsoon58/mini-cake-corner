// Single server-side source of truth for every product price. Never trust
// item.total from the client — this module is the only place a charge is
// ever computed. Every lookup either resolves to a real number or fails
// explicitly (PricingResult.ok === false) — there is no `?? 0` / `|| 0`
// fallback anywhere in this file, by design: an unknown id must reject the
// transaction, never silently charge nothing.

import { WORKSHOP_PRICE, WORKSHOP_MAX_PARTICIPANTS, getWorkshopSession } from "./workshops.ts";
import {
  CHRISTMAS_CAKE_PRICES,
  CHRISTMAS_CLASSIC_FLAVOURS,
  CHRISTMAS_LOG_IDS,
  CHRISTMAS_LOG_PRICE,
  CHRISTMAS_LOG_SIZE,
  LOG_FLAVOUR_SURCHARGES,
  christmasEditionCakeSurcharge,
  isChristmasCakeDesign,
  type ChristmasSize,
} from "./christmas.ts";

export const NUMBER_CANDLE_ID = "number-candle";
export const NUMBER_CANDLE_PRICE = 5;
export const NUMBER_CANDLE_DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

// baseCakePrice: the flat size/pack price ALONE — before shape, flavour,
// design, extras or candles — for the 3 partner-discount-eligible products
// (bento_cake, rectangle_cake, dot_cakes) only. Computed from the exact same
// already-validated lookup priceCakeFamily/priceDotCakes use for `total`
// below (never a second, separately-maintained calculation) — undefined for
// every other product, including workshop/diy_kit/edible_printing/candles,
// which have no "base cake price" concept at all.
export type PricingResult =
  | { ok: true; total: number; baseCakePrice?: number }
  | { ok: false; reason: string };

export interface CandleInput {
  id: string;
  quantity: number;
  hasPack: boolean;
  colors?: string[];
  digit?: string;
  // The Number Candle's real, live shape (candleCartHelpers.ts /
  // CartContext.CandleSelection): several digits in ONE entry, e.g.
  // { id: "number-candle", quantity: 2, digits: ["1", "8"] }. `digit`
  // (singular) above is kept for backward compatibility but is not what
  // the frontend actually ever sends today.
  digits?: string[];
}

export interface PricingInput {
  product: string;
  size: string | null;
  shape: string | null;
  // Raw flavour ids — one entry for bento/rectangle/diy_kit, 1..N for dot_cakes.
  flavors: string[];
  design: string | null; // = style id
  extras: string[];
  candles: CandleInput[];
  // Workshop only — ignored for every other product.
  workshopType?: string | null;
  workshopSessionId?: string | null;
  workshopParticipants?: number | null;
}

const fail = (reason: string): PricingResult => ({ ok: false, reason });

// Moved here 2026-09-16 (was a local copy inside create-postfinance-payment/
// index.ts) so the new partner-referral discount/commission math can share
// the exact same rounding rule instead of a second copy.
export function roundToCents(amount: number): number {
  return Math.round(amount * 100) / 100;
}

// ── Bento / Retro / Medium / Large / Rectangle ─────────────────────────────
// Source of truth verified against Catalog.tsx (the live add-to-cart page)
// on 2026-08-26. `data/customization.ts` and Catalog.tsx were found to
// diverge on 3 rectangle designs — data/customization.ts has since been
// corrected to match, and this table follows that corrected version.

type SizeKey = "bento" | "retro" | "medium" | "large" | "rectangle" | "rectangle-40";
type SizePriceMap = Partial<Record<SizeKey, number>>;

export const CAKE_SIZES: Record<SizeKey, number> = {
  bento: 40, retro: 40, medium: 85, large: 165, rectangle: 450,
  // The Rectangle Cake M (02.12.2026, Mel) : 40 parts, 25 × 30 cm. Le L reste "rectangle".
  "rectangle-40": 350,
};

export const CAKE_SHAPES: Record<string, SizePriceMap> = {
  round: { bento: 0, retro: 0, medium: 0, large: 0, rectangle: 0, "rectangle-40": 0 },
  heart: { bento: 3, retro: 3, medium: 5, large: 5 },
};

export const CAKE_FLAVORS: Record<string, SizePriceMap> = {
  // Standard
  vanilla: { bento: 0, retro: 0, medium: 0, large: 0, rectangle: 0, "rectangle-40": 0 },
  "red-velvet": { bento: 0, retro: 0, medium: 0, large: 0, rectangle: 0, "rectangle-40": 0 },
  chocolate: { bento: 0, retro: 0, medium: 0, large: 0, rectangle: 0, "rectangle-40": 0 },
  // Special
  "chocolate-lovers": { bento: 2, retro: 2, medium: 5, large: 10, rectangle: 20, "rectangle-40": 15 },
  "dark-berrylicious": { bento: 2, retro: 2, medium: 5, large: 10, rectangle: 20, "rectangle-40": 15 },
  "white-berrylicious": { bento: 2, retro: 2, medium: 5, large: 10, rectangle: 20, "rectangle-40": 15 },
  "salted-caramel": { bento: 2, retro: 2, medium: 5, large: 10, rectangle: 20, "rectangle-40": 15 },
  "lemon-curd": { bento: 2, retro: 2, medium: 5, large: 10, rectangle: 20, "rectangle-40": 15 },
  // Deluxe
  "chocolate-lover-berrylicious": { bento: 4, retro: 4, medium: 10, large: 15, rectangle: 30, "rectangle-40": 20 },
  tiramisu: { bento: 4, retro: 4, medium: 10, large: 15, rectangle: 30, "rectangle-40": 20 },
  praline: { bento: 4, retro: 4, medium: 10, large: 15, rectangle: 30, "rectangle-40": 20 },
  "pistachio-lovers": { bento: 4, retro: 4, medium: 10, large: 15, rectangle: 30 },
  "passion-fruit": { bento: 4, retro: 4, medium: 10, large: 15, rectangle: 30, "rectangle-40": 20 },
  "vanilla-gf": { bento: 4, retro: 4, medium: 10, large: 15, rectangle: 30 },
  "red-velvet-gf": { bento: 4, retro: 4, medium: 10, large: 15, rectangle: 30 },
  "chocolate-gf": { bento: 4, retro: 4, medium: 10, large: 15, rectangle: 30 },
  // Gluten-Free Premium
  "chocolate-gf-berrylicious": { bento: 6, retro: 6, medium: 15, large: 25, rectangle: 50 },
  "vanilla-gf-berrylicious": { bento: 6, retro: 6, medium: 15, large: 25, rectangle: 50 },
  "lemon-curd-gf": { bento: 6, retro: 6, medium: 15, large: 25, rectangle: 50 },
  "chocolate-lovers-gf": { bento: 6, retro: 6, medium: 15, large: 25, rectangle: 50 },
  // Gluten-Free Deluxe
  "orange-blossom-gf": { bento: 8, retro: 8, medium: 20, large: 30, rectangle: 60 },
  "pistachio-gf": { bento: 8, retro: 8, medium: 20, large: 30, rectangle: 60 },
  "tiramisu-gf": { bento: 8, retro: 8, medium: 20, large: 30, rectangle: 60 },
  "passion-fruit-gf": { bento: 8, retro: 8, medium: 20, large: 30, rectangle: 60 },
  "praline-gf": { bento: 8, retro: 8, medium: 20, large: 30, rectangle: 60 },
};

export const CAKE_DESIGNS: Record<string, SizePriceMap> = {
  "normal-without-border": { bento: 0, retro: 2, medium: 0, large: 0, rectangle: 0, "rectangle-40": 0 },
  "normal-with-border": { bento: 0, retro: 3, medium: 0, large: 0, rectangle: 0, "rectangle-40": 0 },
  "heart-bomb": { bento: 3, retro: 5, medium: 10, large: 15, rectangle: 20, "rectangle-40": 25 },
  "retro-vintage": { retro: 6, medium: 10, large: 15, rectangle: 30, "rectangle-40": 30 },
  "glitter-cherries-retro": { retro: 13, medium: 20, large: 30, rectangle: 55 },
  "pearl-border-retro": { retro: 40, medium: 67, large: 98, rectangle: 225, "rectangle-40": 140 },
  "retro-ribbons": { retro: 11, medium: 18, large: 25, rectangle: 50 },
  "roses-please": { bento: 3, retro: 8, medium: 15, large: 20, rectangle: 40, "rectangle-40": 35 },
  "retro-glitter-cake": { retro: 11, medium: 20, large: 27, rectangle: 55 },
  "printed-picture": { bento: 15, retro: 15, medium: 15, large: 15, "rectangle-40": 15 },
  "shag-cake": { retro: 12, medium: 20, large: 30, rectangle: 50, "rectangle-40": 45 },
  "rainbow-cake": { retro: 15, medium: 20, large: 30, rectangle: 50, "rectangle-40": 40 },
  "custom-drawing": { bento: 8, retro: 10, medium: 10, large: 15, "rectangle-40": 20 },
  "cherries-retro": { retro: 10, medium: 18, large: 27, rectangle: 50 },
  "scattered-retro-pearls": { retro: 10, medium: 16, large: 23, rectangle: 45 },
  "gold-leaves-style": { bento: 3, retro: 4, medium: 5, large: 8, rectangle: 12 },
  "golden-cake": { retro: 15, medium: 25, large: 40, rectangle: 70, "rectangle-40": 50 },
  "pearl-number": { bento: 6, retro: 6, medium: 6, large: 6, rectangle: 10 },
  "retro-ribbons-glitter": { retro: 21, medium: 33, large: 45, "rectangle-40": 55 },
  "butterfly-garden": { retro: 10, medium: 15, large: 20, rectangle: 35, "rectangle-40": 30 },
  "glitter-base": { bento: 8, retro: 8, medium: 10, large: 12, rectangle: 25 },
  "gender-reveal": { bento: 5, retro: 7, medium: 10, large: 15, rectangle: 40, "rectangle-40": 15 },
  "gems": { bento: 5, retro: 8, medium: 15, large: 25, "rectangle-40": 35 },
  "sprinkles-with-border": { bento: 3, retro: 4, medium: 5, large: 6, rectangle: 10 },
  "rectangle-signature": { rectangle: 30, "rectangle-40": 30 },
  "rectangle-raspberries": { rectangle: 60, "rectangle-40": 60 },
  "rectangle-flowers": { rectangle: 45, "rectangle-40": 45 },
  // Collection Originale (09.12.2026, Mel) : fruits du décor compris.
  // Retro / Medium / Large / Rectangle M seulement.
  "raspberry-cloud": { retro: 6, medium: 8, large: 15, "rectangle-40": 20 },
  "ruby-sparkle": { retro: 8, medium: 10, large: 17, "rectangle-40": 23 },
};

// -- Inspirations gallery --------------------------------------------------
// Each Inspiration photo (src/pages/Inspiration.tsx / src/data/inspirations.ts)
// has its own custom price per size -- there is no single flat price for
// "inspiration" the way there is for every fixed catalogue design above.
// Catalog.tsx sends the per-photo id ("inspiration-N", where N is the
// STABLE image number registered on that entry in
// src/data/inspirations.ts's INSPIRATIONS array -- NOT its position in
// that array, which can change) as order_items.design specifically so the
// server can charge the correct one instead of rejecting every size (the
// bug this table fixes: there was no "inspiration" key here at all, so
// "design inspiration unavailable for size X" fired for every single
// Inspiration order regardless of size).
//
// MUST be kept byte-for-byte in sync with src/data/inspirations.ts's
// INSPIRATIONS array (same id -> same price object) -- this is a
// duplicate by necessity (Deno functions can't import from src/), same
// convention as every other shared table/template duplicated across that
// boundary elsewhere in this repo. Run
// scripts/check-inspiration-pricing-sync.mjs to verify these two files
// still agree.
export const INSPIRATION_DESIGNS: Record<string, SizePriceMap> = {
  "inspiration-1": { retro: 14, medium: 21, large: 31 },
  "inspiration-2": { retro: 22, medium: 30, large: 40 },
  "inspiration-3": { retro: 19, medium: 30, large: 45 },
  "inspiration-4": { retro: 8, medium: 15, large: 20 },
  "inspiration-6": { bento: 0, retro: 0, medium: 0, large: 0 },
  "inspiration-7": { bento: 11, retro: 12, medium: 15, large: 21 },
  "inspiration-8": { bento: 3, retro: 5, medium: 10, large: 15 },
  "inspiration-9": { bento: 15, retro: 15, medium: 15, large: 15 },
  "inspiration-10": { bento: 3, retro: 4, medium: 5, large: 8 },
  "inspiration-11": { bento: 15, retro: 15, medium: 15, large: 15 },
  "inspiration-12": { bento: 3, retro: 4, medium: 5, large: 6 },
  "inspiration-13": { retro: 45, medium: 75, large: 108 },
  "inspiration-14": { retro: 13, medium: 20, large: 30 },
  "inspiration-15": { retro: 10, medium: 15, large: 23 },
  "inspiration-16": { retro: 10, medium: 16, large: 23 },
  "inspiration-17": { bento: 3, retro: 5, medium: 10, large: 15 },
  "inspiration-18": { retro: 14, medium: 21, large: 31 },
  "inspiration-19": { retro: 8, medium: 15, large: 20 },
  "inspiration-20": { bento: 0, retro: 0, medium: 0, large: 0 },
  "inspiration-21": { retro: 21, medium: 31, large: 41 },
  "inspiration-22": { retro: 40, medium: 67, large: 98 },
  "inspiration-23": { retro: 20, medium: 33, large: 48 },
  "inspiration-24": { retro: 40, medium: 67, large: 98 },
  "inspiration-25": { bento: 3, retro: 4, medium: 5, large: 6 },
  "inspiration-26": { retro: 8, medium: 10, large: 15 },
  "inspiration-27": { bento: 0, retro: 0, medium: 0, large: 0 },
  "inspiration-28": { bento: 10, retro: 12, medium: 16, large: 23 },
  "inspiration-29": { retro: 15, medium: 20, large: 30 },
  "inspiration-30": { retro: 12, medium: 15, large: 21 },
  "inspiration-31": { bento: 3, retro: 4, medium: 5, large: 8 },
  "inspiration-32": { bento: 0, retro: 0, medium: 0, large: 0 },
  "inspiration-33": { bento: 6, retro: 8, medium: 15, large: 20 },
  "inspiration-34": { retro: 21, medium: 25, large: 30 },
  "inspiration-35": { bento: 4, retro: 4, medium: 6, large: 10 },
  "inspiration-36": { bento: 3, retro: 5, medium: 10, large: 15 },
  "inspiration-37": { bento: 6, retro: 8, medium: 15, large: 20 },
  "inspiration-38": { bento: 6, retro: 8, medium: 15, large: 20 },
  "inspiration-39": { bento: 8, retro: 8, medium: 10, large: 15 },
  "inspiration-40": { retro: 18, medium: 26, large: 35 },
  "inspiration-41": { retro: 10, medium: 16, large: 23 },
  "inspiration-42": { bento: 3, retro: 5, medium: 10, large: 15 },
  "inspiration-43": { bento: 8, retro: 8, medium: 10, large: 15 },
  "inspiration-44": { retro: 13, medium: 25, large: 32 },
  "inspiration-45": { bento: 8, retro: 8, medium: 10, large: 15 },
  "inspiration-46": { bento: 8, retro: 8, medium: 10, large: 15 },
  "inspiration-47": { retro: 11, medium: 18, large: 25 },
  "inspiration-48": { retro: 22, medium: 30, large: 45 },
  "inspiration-49": { retro: 12, medium: 20, large: 30 },
  "inspiration-50": { retro: 15, medium: 24, large: 33 },
  "inspiration-51": { retro: 13, medium: 23, large: 30 },
  "inspiration-52": { retro: 11, medium: 18, large: 25 },
  "inspiration-53": { bento: 0, retro: 0, medium: 0, large: 0 },
  "inspiration-54": { retro: 6, medium: 10, large: 15 },
  "inspiration-55": { bento: 8, retro: 8, medium: 10, large: 15 },
  "inspiration-56": { retro: 11, medium: 18, large: 25 },
  "inspiration-57": { retro: 6, medium: 10, large: 15 },
  "inspiration-58": { retro: 13, medium: 18, large: 25 },
  "inspiration-59": { retro: 6, medium: 10, large: 15 },
  "inspiration-60": { retro: 10, medium: 15, large: 23 },
  "inspiration-61": { retro: 12, medium: 20, large: 28 },
  "inspiration-62": { retro: 16, medium: 25, large: 35 },
  "inspiration-63": { retro: 20, medium: 33, large: 48 },
  "inspiration-64": { retro: 6, medium: 10, large: 15 },
  "inspiration-65": { retro: 11, medium: 18, large: 25 },
  "inspiration-66": { retro: 10, medium: 14, large: 18 },
  "inspiration-67": { retro: 11, medium: 18, large: 25 },
  "inspiration-68": { retro: 10, medium: 18, large: 27 },
  "inspiration-69": { bento: 6, retro: 8, medium: 15, large: 20 },
  "inspiration-70": { retro: 6, medium: 8, large: 10 },
  "inspiration-71": { retro: 6, medium: 10, large: 15 },
  "inspiration-72": { retro: 12, medium: 21, large: 28 },
  "inspiration-73": { retro: 8, medium: 12, large: 17 },
  "inspiration-74": { retro: 11, medium: 18, large: 25 },
  "inspiration-75": { bento: 9, retro: 12, medium: 20, large: 28 },
  "inspiration-76": { retro: 13, medium: 23, large: 30 },
  "inspiration-77": { bento: 6, retro: 8, medium: 15, large: 20 },
  "inspiration-78": { bento: 3, retro: 4, medium: 5, large: 8 },
  "inspiration-79": { bento: 11, retro: 12, medium: 15, large: 20 },
  "inspiration-80": { bento: 13, retro: 20, medium: 27, large: 52 },
  "inspiration-81": { retro: 10, medium: 15, large: 20 },
  "inspiration-82": { bento: 10, retro: 12, medium: 16, large: 23 },
  "inspiration-83": { bento: 0, retro: 0, medium: 0, large: 0 },
};

// ── Option Gold (peinture dorée), 01.12.2026 (Mel) ─────────────────────
// Suppléments automatiques : « gold-text » quand la couleur du texte est
// « gold » (et qu'il y a un texte), « gold-hearts » quand un Heart Bomb a
// les cœurs « gold ». Ils s'additionnent. Mêmes prix que le site :
// src/lib/goldOptions.ts — garder les deux en phase.
export const GOLD_COLOUR_ID = "gold";
export const GOLD_TEXT_EXTRA = "gold-text";
export const GOLD_HEARTS_EXTRA = "gold-hearts";
export const GOLD_TEXT_PRICE: SizePriceMap = { bento: 2, retro: 2, medium: 3, large: 4, rectangle: 5 };
export const GOLD_HEARTS_PRICE: SizePriceMap = { bento: 2, retro: 3, medium: 6, large: 8, rectangle: 20 };
const GOLD_EXTRAS = [GOLD_TEXT_EXTRA, GOLD_HEARTS_EXTRA];

/** Suppléments dorés dus pour ces couleurs (texte doré seulement s'il y a un texte). */
export function goldExtrasExpected(c: { design?: string | null; text_color?: string | null; cake_text?: string | null; decoration_color?: string | null }): string[] {
  const out: string[] = [];
  if (String(c.text_color ?? "").trim().toLowerCase() === GOLD_COLOUR_ID && String(c.cake_text ?? "").trim()) out.push(GOLD_TEXT_EXTRA);
  const deco = String(c.decoration_color ?? "").split(",").map((x) => x.trim().toLowerCase());
  if (c.design === "heart-bomb" && deco.includes(GOLD_COLOUR_ID)) out.push(GOLD_HEARTS_EXTRA);
  return out;
}

/**
 * null si les suppléments dorés envoyés correspondent aux couleurs choisies,
 * sinon la raison (or choisi sans supplément, ou supplément sans or).
 */
export function goldExtrasMismatch(extras: string[] | null | undefined, c: Parameters<typeof goldExtrasExpected>[0]): string | null {
  const sent = (extras ?? []).filter((e) => GOLD_EXTRAS.includes(e)).sort().join(",");
  const want = goldExtrasExpected(c).sort().join(",");
  return sent === want ? null : `gold supplements do not match the colours (expected [${want}], got [${sent}])`;
}

// ── Règles de couleurs (10.12.2026, Mel) ─────────────────────────────────
// Couleurs incluses selon la taille, puis un supplément par couleur en plus
// (prix selon la taille), avec un maximum. Mêmes règles que le site :
// src/lib/colourRules.ts — garder les deux en phase.
//   • Shag : 3 / 4 / 5 incluses (Rectangles 5), une seule en plus.
//   • Designs à palette : base toujours incluse ; décor Bento/Retro 1,
//     Medium 2, Large 3 (Rectangles 3) inclus ; 5 couleurs au total.
//   • Écriture : offerte si elle reprend la base ou le décor, sinon elle
//     compte comme une couleur en plus (l'or a son propre supplément).
// Supplément automatique : un seul extra « extra-colours-N ».
export const SHAG_STYLE = "shag-cake";
export const EXTRA_COLOUR_PRICE: Readonly<Record<string, number>> = {
  bento: 2, retro: 2, medium: 3, large: 4, "rectangle-40": 5, rectangle: 6,
};
interface ColourRule { included: Readonly<Record<string, number>>; max: Readonly<Record<string, number>> }
const SHAG_RULE: ColourRule = {
  included: { retro: 3, medium: 4, large: 5, rectangle: 5, "rectangle-40": 5 },
  max: { retro: 4, medium: 5, large: 6, rectangle: 6, "rectangle-40": 6 },
};
const PALETTE_RULE: ColourRule = {
  included: { bento: 1, retro: 1, medium: 2, large: 3, rectangle: 3, "rectangle-40": 3 },
  max: { bento: 3, retro: 3, medium: 4, large: 4, rectangle: 4, "rectangle-40": 4 },
};
export const PALETTE_STYLES: readonly string[] = [
  "retro-vintage", "pearl-border-retro", "retro-ribbons", "retro-glitter-cake", "cherries-retro",
  "glitter-cherries-retro", "scattered-retro-pearls", "retro-ribbons-glitter", "custom-drawing",
  "rectangle-signature", "rectangle-raspberries", "rectangle-flowers", "gold-leaves-style",
  "sprinkles-with-border", "glitter-base", "pearl-number",
];
const colourRuleOf = (design: string | null | undefined): ColourRule | undefined =>
  design === SHAG_STYLE ? SHAG_RULE : PALETTE_STYLES.includes(String(design ?? "")) ? PALETTE_RULE : undefined;
export const MAX_EXTRA_COLOURS = Math.max(
  ...[SHAG_RULE, PALETTE_RULE].flatMap((r) => Object.keys(r.included).map((s) => r.max[s] - r.included[s])),
);
export const extraColoursId = (n: number) => `extra-colours-${n}`;
export const EXTRA_COLOUR_IDS: string[] = Array.from({ length: MAX_EXTRA_COLOURS }, (_, i) => extraColoursId(i + 1));
const extraColoursPrice = (n: number): SizePriceMap =>
  Object.fromEntries(Object.entries(EXTRA_COLOUR_PRICE).map(([s, p]) => [s, n * p])) as SizePriceMap;

const colourTokens = (v: string | null | undefined): string[] =>
  String(v ?? "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);

type ColourInput = { design?: string | null; size?: string | null; base_color?: string | null; decoration_color?: string | null; text_color?: string | null; cake_text?: string | null };

/** Couleurs utilisées / incluses / maximum pour ce gâteau (null : pas de règle). */
export function colourUsageOf(c: ColourInput): { used: number; included: number; max: number } | null {
  const r = colourRuleOf(c.design);
  const size = String(c.size ?? "");
  if (!r || r.included[size] === undefined) return null;
  const deco = colourTokens(c.decoration_color);
  const t = String(c.text_color ?? "").trim().toLowerCase();
  const textNew = !!t && t !== "gold" && !!String(c.cake_text ?? "").trim()
    && t !== String(c.base_color ?? "").trim().toLowerCase() && !deco.includes(t);
  return { used: deco.length + (textNew ? 1 : 0), included: r.included[size], max: r.max[size] };
}

/** Supplément « couleurs en plus » dû : [] ou ["extra-colours-N"]. */
export function colourExtrasExpected(c: ColourInput): string[] {
  const u = colourUsageOf(c);
  if (!u) return [];
  const n = Math.max(0, Math.min(u.used, u.max) - u.included);
  return n > 0 ? [extraColoursId(n)] : [];
}

/** null si le supplément envoyé suit les couleurs (et le maximum est respecté), sinon la raison. */
export function colourExtrasMismatch(extras: string[] | null | undefined, c: ColourInput): string | null {
  const u = colourUsageOf(c);
  if (u && u.used > u.max) return `too many colours for this design and size (${u.used}, at most ${u.max})`;
  const sent = (extras ?? []).filter((e) => EXTRA_COLOUR_IDS.includes(e)).sort().join(",");
  const want = colourExtrasExpected(c).join(",");
  return sent === want ? null : `extra colour supplement does not match the colours (expected [${want}], got [${sent}])`;
}

// ── Supplément couleur foncée (10.12.2026, Mel) ─────────────────────────
// Un supplément par gâteau dès que la base ou une couleur du décor (bordure,
// roses comprises) est noire ou bordeaux. Écriture et rubans exclus. Pas en
// Rectangle L. Même règle que le site : src/lib/colourRules.ts (DARK_COLOUR_*).
export const DARK_COLOUR_IDS: readonly string[] = ["black", "burgundy"];
export const DARK_COLOUR_EXTRA = "dark-colour";
export const DARK_COLOUR_PRICE: SizePriceMap = { bento: 1.5, retro: 1.5, medium: 2.5, large: 3.5, "rectangle-40": 4.5 };

type DarkInput = { size?: string | null; base_color?: string | null; decoration_color?: string | null };
export function darkColourExpected(c: DarkInput): string[] {
  const deco = String(c.decoration_color ?? "").split(",").map((x) => x.trim().toLowerCase().replace(/^(roses|border)-/, "")).filter(Boolean);
  const cols = [String(c.base_color ?? "").trim().toLowerCase(), ...deco];
  const priced = (DARK_COLOUR_PRICE as Record<string, number>)[String(c.size ?? "")] !== undefined;
  return priced && cols.some((x) => DARK_COLOUR_IDS.includes(x)) ? [DARK_COLOUR_EXTRA] : [];
}
/** null si le supplément couleur foncée envoyé correspond aux couleurs, sinon la raison. */
export function darkColourMismatch(extras: string[] | null | undefined, c: DarkInput): string | null {
  const sent = (extras ?? []).filter((e) => e === DARK_COLOUR_EXTRA).join(",");
  const want = darkColourExpected(c).join(",");
  return sent === want ? null : `dark colour supplement does not match the colours (expected [${want}], got [${sent}])`;
}

export const CAKE_EXTRAS: Record<string, SizePriceMap> = {
  [DARK_COLOUR_EXTRA]: DARK_COLOUR_PRICE,
  ...Object.fromEntries(EXTRA_COLOUR_IDS.map((id, i) => [id, extraColoursPrice(i + 1)])),
  [GOLD_TEXT_EXTRA]: GOLD_TEXT_PRICE,
  [GOLD_HEARTS_EXTRA]: GOLD_HEARTS_PRICE,
  "gold-leaves": { bento: 3, retro: 4, medium: 5, large: 8, rectangle: 12 },
  cherries: { retro: 4, medium: 8, large: 12, rectangle: 20 },
  "glitter-cherries": { retro: 7, medium: 10, large: 15, rectangle: 25 },
  "scattered-pearl": { bento: 2, retro: 4, medium: 6, large: 8, rectangle: 15 },
  glitter: { bento: 5, retro: 5, medium: 10, large: 12, rectangle: 25 },
  "glitter-base": { bento: 8, retro: 8, medium: 10, large: 12, rectangle: 25 },
  "glitter-in-the-air": { bento: 10, retro: 10, medium: 15, large: 20 },
  "pearl-border": { retro: 10, medium: 17, large: 25, rectangle: 60 },
  retro: { retro: 6, medium: 10, large: 15, rectangle: 30 },
  ribbons: { bento: 5, retro: 5, medium: 8, large: 10, rectangle: 20 },
  "pearl-number": { bento: 6, retro: 6, medium: 6, large: 6, rectangle: 10 },
  butterfly: { retro: 6, medium: 8, large: 10, rectangle: 20 },
  sprinkles: { bento: 3, retro: 4, medium: 5, large: 6, rectangle: 10 },
  "printed-picture": { bento: 15, retro: 15, medium: 15, large: 15 },
  gems: { bento: 5, retro: 8, medium: 15, large: 25 },
  // Commandes manuelles de l'admin seulement (27.11.2026) : intérieur Gender
  // Reveal sur n'importe quel design, même prix que le design Gender Reveal.
  // Depuis le 10.12.2026 aussi sur le site : Gender Reveal avec un style de
  // déco (Retro, Heart Bomb, Shag, Bordure, Butterfly).
  "gender-reveal": { bento: 5, retro: 7, medium: 10, large: 15, rectangle: 40, "rectangle-40": 15 },
};

// ── Candles (shared by embedded and standalone purchases) ─────────────────

interface CandleCatalogEntry {
  unitPrice: number;
  hasPack: boolean;
  packSize?: number;
  packPrice?: number;
}

export const CANDLES: Record<string, CandleCatalogEntry> = {
  puppy: { unitPrice: 2, hasPack: false },
  "teddy-bear": { unitPrice: 2, hasPack: false },
  cherry: { unitPrice: 2, hasPack: false },
  heart: { unitPrice: 2, hasPack: false },
  daisy: { unitPrice: 2, hasPack: false },
  ribbon: { unitPrice: 2, hasPack: false },
  soccer: { unitPrice: 2, hasPack: false },
  "pink-car": { unitPrice: 2, hasPack: false },
  "red-car": { unitPrice: 2, hasPack: false },
  "blue-car": { unitPrice: 2, hasPack: false },
  "yellow-car": { unitPrice: 2, hasPack: false },
  "pink-ombre": { unitPrice: 1, hasPack: true, packSize: 6, packPrice: 5 },
  "blue-ombre": { unitPrice: 1, hasPack: true, packSize: 6, packPrice: 5 },
  rainbow: { unitPrice: 1, hasPack: true, packSize: 6, packPrice: 5 },
  "spiral-pastel": { unitPrice: 1, hasPack: true, packSize: 6, packPrice: 5 },
  "shiny-spiral": { unitPrice: 1, hasPack: true, packSize: 6, packPrice: 5 },
  "thick-spiral": { unitPrice: 2, hasPack: true, packSize: 6, packPrice: 10 },
  "pink-gold-spiral": { unitPrice: 1, hasPack: true, packSize: 6, packPrice: 5 },
  "silver-spiral": { unitPrice: 1, hasPack: true, packSize: 6, packPrice: 5 },
  "gold-spiral": { unitPrice: 1, hasPack: true, packSize: 6, packPrice: 5 },
  "spiral-champagne": { unitPrice: 1, hasPack: true, packSize: 6, packPrice: 5 },
};

export const FAMILY_CANDLE_COLORS: Record<string, string[]> = {
  "thick-spiral": ["green", "blue", "purple", "pink", "yellow"],
  "shiny-spiral": ["red", "purple", "green", "gold", "pink", "blue"],
  "spiral-pastel": ["blue", "purple", "dark-pink", "light-pink", "yellow", "green"],
  rainbow: ["turquoise", "dark-blue", "blue", "green", "purple", "light-pink", "dark-pink", "yellow", "orange"],
};

export function priceCandle(entry: CandleInput): PricingResult {
  // Number Candle — CHF 5 per digit. Real shape is `digits` (an array: one
  // entry can carry several digits at once, e.g. ["1", "8"] for CHF 10);
  // `digit` (singular) is accepted too for backward compatibility, but the
  // frontend only ever sends `digits` today (candleCartHelpers.ts /
  // CartContext.CandleSelection). This branch used to only trigger on
  // `entry.digit`, so a real `digits`-shaped entry fell through to the
  // generic CANDLES[entry.id] lookup below and was rejected as "unknown
  // candle id: number-candle" — number-candle is a flat-rate digit picker,
  // never a real CANDLES catalogue entry.
  const hasDigits = entry.digit !== undefined || (Array.isArray(entry.digits) && entry.digits.length > 0);
  if (hasDigits || entry.id === NUMBER_CANDLE_ID) {
    if (entry.id !== NUMBER_CANDLE_ID) return fail(`unknown candle id for digit entry: ${entry.id}`);
    const digits = Array.isArray(entry.digits) && entry.digits.length > 0
      ? entry.digits
      : (entry.digit !== undefined ? [entry.digit] : []);
    if (digits.length === 0) return fail("number candle entry has no digit selected");
    if (!digits.every((d) => NUMBER_CANDLE_DIGITS.includes(d))) {
      return fail(`invalid digit in number candle selection: ${digits.join(",")}`);
    }
    if (!Number.isInteger(entry.quantity) || entry.quantity < 1) return fail("invalid candle quantity");
    // Defence in depth: quantity must exactly match how many digits were
    // actually selected — never trust a client-computed quantity that could
    // drift from the real digit count (exactly the class of bug this fixes
    // on the frontend side; this is the server-side backstop).
    if (entry.quantity !== digits.length) {
      return fail(`number candle quantity (${entry.quantity}) does not match digit count (${digits.length})`);
    }
    return { ok: true, total: entry.quantity * NUMBER_CANDLE_PRICE };
  }

  const candle = CANDLES[entry.id];
  if (!candle) return fail(`unknown candle id: ${entry.id}`);

  if (entry.colors) {
    const family = FAMILY_CANDLE_COLORS[entry.id];
    if (!family) return fail(`${entry.id} has no colour family — colors not allowed`);
    const packSize = candle.packSize ?? 6;
    if (!Number.isInteger(entry.quantity) || entry.quantity < 1) return fail("invalid candle quantity");
    if (entry.colors.length !== entry.quantity) return fail("colour count must equal quantity");
    if (entry.quantity > packSize - 1) return fail("too many loose pieces for this candle — use a pack");
    if (new Set(entry.colors).size !== entry.colors.length) return fail("duplicate colours not allowed");
    if (!entry.colors.every((c) => family.includes(c))) return fail("unknown colour id for this candle family");
    return { ok: true, total: candle.unitPrice * entry.quantity };
  }

  if (!Number.isInteger(entry.quantity) || entry.quantity < 1) return fail("invalid candle quantity");

  // `entry.hasPack` is not consulted for pricing beyond this point — it's
  // display-only (mirrors candleProductHasPack in the cart), same as the
  // live candleCartHelpers.ts. Embedded pack purchases (ColorFamilyCandleCard)
  // only ever produce an exact multiple of packSize, so this formula prices
  // them identically to a stricter "exact multiple" rule; standalone pack
  // purchases can be adjusted by +/-1 in Cart.tsx down to any quantity, and
  // this auto-threshold formula (packs + loose remainder) is what Cart.tsx's
  // own local calculation already charges for that case — requiring an
  // exact multiple here would reject a cart edit that has always worked.
  if (candle.hasPack && entry.quantity >= (candle.packSize ?? 6)) {
    const packSize = candle.packSize ?? 6;
    const packs = Math.floor(entry.quantity / packSize);
    const remaining = entry.quantity % packSize;
    return { ok: true, total: packs * (candle.packPrice ?? 0) + remaining * candle.unitPrice };
  }
  return { ok: true, total: candle.unitPrice * entry.quantity };
}

function priceCandles(candles: CandleInput[]): PricingResult {
  let total = 0;
  for (const entry of candles) {
    const r = priceCandle(entry);
    if (!r.ok) return r;
    total += r.total;
  }
  return { ok: true, total };
}

// ── DIY Kit ─────────────────────────────────────────────────────────────
// Single fixed size ("kit-bento") — every table below is flat, not
// size-keyed. Flavour set intentionally narrower than CAKE_FLAVORS: only
// what KitBentoCake.tsx actually offers today (no pistachio-lovers, per
// explicit instruction to keep current product availability as-is).

export const DIY_KIT_BASE_PRICE = 40;
export const DIY_KIT_SHAPES: Record<string, number> = { round: 0, heart: 3 };
export const DIY_KIT_PIPING: Record<string, number> = { "piping-2-bags": 0, "piping-3-bags": 2 };

export const DIY_KIT_FLAVORS: Record<string, number> = {
  vanilla: 0, "red-velvet": 0, chocolate: 0,
  "chocolate-lovers": 2, "dark-berrylicious": 2, "white-berrylicious": 2, "salted-caramel": 2, "lemon-curd": 2,
  "chocolate-lover-berrylicious": 4, tiramisu: 4, praline: 4, "passion-fruit": 4,
  "vanilla-gf": 4, "red-velvet-gf": 4, "chocolate-gf": 4,
  "chocolate-gf-berrylicious": 6, "vanilla-gf-berrylicious": 6, "lemon-curd-gf": 6, "chocolate-lovers-gf": 6,
  "orange-blossom-gf": 8, "pistachio-gf": 8, "tiramisu-gf": 8, "passion-fruit-gf": 8, "praline-gf": 8,
};

// ── Dot Cakes ───────────────────────────────────────────────────────────
// Same flavour-tier restriction as DIY Kit above. DotCakes.tsx imports the
// full Gluten-Free Premium/Deluxe categories too (behind its "See
// gluten-free flavours" toggle), so every tier below must stay in sync with
// every flavour selectable there.

export const DOT_CAKES_PACKS: Record<string, { size: number; flavours: number; price: number }> = {
  "dot-cakes-4": { size: 4, flavours: 2, price: 28 },
  "dot-cakes-6": { size: 6, flavours: 3, price: 40 },
  "dot-cakes-9": { size: 9, flavours: 3, price: 58 },
  "dot-cakes-12": { size: 12, flavours: 4, price: 75 },
  "dot-cakes-20": { size: 20, flavours: 5, price: 120 },
};

export const DOT_CAKES_FLAVOR_TIER: Record<string, number> = {
  vanilla: 0, "red-velvet": 0, chocolate: 0,
  "chocolate-lovers": 1.5, "dark-berrylicious": 1.5, "white-berrylicious": 1.5, "salted-caramel": 1.5, "lemon-curd": 1.5,
  "chocolate-lover-berrylicious": 2.5, tiramisu: 2.5, praline: 2.5, "passion-fruit": 2.5,
  "vanilla-gf": 2.5, "red-velvet-gf": 2.5, "chocolate-gf": 2.5,
  "chocolate-gf-berrylicious": 3.5, "vanilla-gf-berrylicious": 3.5, "lemon-curd-gf": 3.5, "chocolate-lovers-gf": 3.5,
  "orange-blossom-gf": 5, "tiramisu-gf": 5, "passion-fruit-gf": 5, "praline-gf": 5,
};

// ── Edible Printing ─────────────────────────────────────────────────────
export const EDIBLE_PRINTING_PRICE = 15;

// ── Per-product recompute ───────────────────────────────────────────────

function priceCakeFamily(input: PricingInput, product: "bento_cake" | "rectangle_cake"): PricingResult {
  const validSizes = product === "rectangle_cake" ? ["rectangle", "rectangle-40"] : ["bento", "retro", "medium", "large"];
  if (!input.size || !validSizes.includes(input.size)) return fail(`invalid size ${input.size} for ${product}`);
  const size = input.size as SizeKey;

  // Gâteau de Noël (design "noel-<id>") : son propre prix par taille, forme
  // ronde, ni extras ni bougies — voir _shared/christmas.ts.
  if (product === "bento_cake" && isChristmasCakeDesign(input.design)) return priceChristmasCake(input, size as ChristmasSize);

  const basePrice = CAKE_SIZES[size];

  const shape = input.shape || "round";
  const shapePrice = CAKE_SHAPES[shape]?.[size];
  if (shapePrice === undefined) return fail(`shape ${shape} unavailable for size ${size}`);

  if (input.flavors.length !== 1) return fail("exactly one flavor expected for this product");
  const flavorPrice = CAKE_FLAVORS[input.flavors[0]]?.[size];
  if (flavorPrice === undefined) return fail(`flavor ${input.flavors[0]} unavailable for size ${size}`);

  if (!input.design) return fail("design is required");
  // An Inspiration cake's design id is "inspiration-N" (see
  // INSPIRATION_DESIGNS above) — checked as a fallback so every fixed
  // catalogue design above keeps resolving exactly as before.
  const designPrice = (CAKE_DESIGNS[input.design] ?? INSPIRATION_DESIGNS[input.design])?.[size];
  if (designPrice === undefined) return fail(`design ${input.design} unavailable for size ${size}`);

  // Option Gold : chaque supplément doré une seule fois ; cœurs dorés = Heart Bomb seulement.
  for (const g of GOLD_EXTRAS) {
    if (input.extras.filter((e) => e === g).length > 1) return fail(`extra ${g} can only be added once`);
  }
  if (input.extras.includes(GOLD_HEARTS_EXTRA) && input.design !== "heart-bomb") return fail("gold hearts are only for the Heart Bomb design");

  let extrasTotal = 0;
  for (const extraId of input.extras) {
    const price = CAKE_EXTRAS[extraId]?.[size];
    if (price === undefined) return fail(`extra ${extraId} unavailable for size ${size}`);
    extrasTotal += price;
  }

  const candlesResult = priceCandles(input.candles);
  if (!candlesResult.ok) return candlesResult;

  return {
    ok: true,
    total: basePrice + shapePrice + flavorPrice + designPrice + extrasTotal + candlesResult.total,
    baseCakePrice: basePrice,
  };
}

function priceChristmasCake(input: PricingInput, size: ChristmasSize): PricingResult {
  const design = input.design as string;
  const basePrice = CHRISTMAS_CAKE_PRICES[design]?.[size];
  if (basePrice === undefined) return fail(`christmas design ${design} unavailable for size ${size}`);
  if ((input.shape || "round") !== "round") return fail("christmas cakes are round only");
  if (input.extras.length > 0) return fail("christmas cakes take no extras");
  if (input.candles.length > 0) return fail("christmas cakes take no candles");
  if (input.flavors.length !== 1) return fail("exactly one flavor expected for this product");
  const flavourId = input.flavors[0];
  const flavourPrice = CHRISTMAS_CLASSIC_FLAVOURS.includes(flavourId)
    ? CAKE_FLAVORS[flavourId]?.[size]
    : christmasEditionCakeSurcharge(flavourId, size);
  if (flavourPrice === undefined) return fail(`flavor ${flavourId} unavailable for christmas cakes`);
  // baseCakePrice = prix de Noël de la taille, sans le supplément de goût :
  // c'est la base des réductions (bienvenue, influenceur, partenaire).
  return { ok: true, total: basePrice + flavourPrice, baseCakePrice: basePrice };
}

// Bûche de Noël : pas de baseCakePrice (pas de remise de bienvenue ni de
// partenaire). Codes influenceurs : base fixe via partnerBasePriceFor.
function priceChristmasLog(input: PricingInput): PricingResult {
  if (input.size !== CHRISTMAS_LOG_SIZE) return fail(`invalid size ${input.size} for christmas_log`);
  if (!input.design || !CHRISTMAS_LOG_IDS.includes(input.design)) return fail(`unknown christmas log ${input.design}`);
  if (input.extras.length > 0 || input.candles.length > 0) return fail("christmas logs take no extras or candles");
  if (input.flavors.length !== 1) return fail("exactly one flavor expected for this product");
  const surcharge = LOG_FLAVOUR_SURCHARGES[input.flavors[0]];
  if (surcharge === undefined) return fail(`flavor ${input.flavors[0]} unavailable for christmas logs`);
  return { ok: true, total: CHRISTMAS_LOG_PRICE + surcharge };
}

function priceDiyKit(input: PricingInput): PricingResult {
  if (input.size !== "kit-bento") return fail(`invalid size ${input.size} for diy_kit`);
  const shape = input.shape || "round";
  const shapePrice = DIY_KIT_SHAPES[shape];
  if (shapePrice === undefined) return fail(`unknown shape ${shape}`);
  if (input.flavors.length !== 1) return fail("exactly one flavor expected");
  const flavorPrice = DIY_KIT_FLAVORS[input.flavors[0]];
  if (flavorPrice === undefined) return fail(`unknown or unavailable flavor ${input.flavors[0]} for diy_kit`);
  const pipingExtras = input.extras.filter((e) => e in DIY_KIT_PIPING);
  if (pipingExtras.length !== 1 || input.extras.length !== 1) return fail("exactly one piping option expected");
  const pipingPrice = DIY_KIT_PIPING[pipingExtras[0]];
  const candlesResult = priceCandles(input.candles);
  if (!candlesResult.ok) return candlesResult;
  return { ok: true, total: DIY_KIT_BASE_PRICE + shapePrice + flavorPrice + pipingPrice + candlesResult.total };
}

function priceDotCakes(input: PricingInput): PricingResult {
  const pack = input.size ? DOT_CAKES_PACKS[input.size] : undefined;
  if (!pack) return fail(`invalid dot cakes pack ${input.size}`);
  if (input.flavors.length < 1 || input.flavors.length > pack.flavours) return fail("invalid flavour count for this pack");
  if (new Set(input.flavors).size !== input.flavors.length) return fail("duplicate flavours");

  const dotsPerFlavour = pack.size / input.flavors.length;
  let surcharge = 0;
  for (const flavorId of input.flavors) {
    const tier = DOT_CAKES_FLAVOR_TIER[flavorId];
    if (tier === undefined) return fail(`flavor ${flavorId} unavailable for dot_cakes`);
    surcharge += dotsPerFlavour * tier;
  }
  const candlesResult = priceCandles(input.candles);
  if (!candlesResult.ok) return candlesResult;
  return {
    ok: true,
    total: Math.round((pack.price + surcharge + candlesResult.total) * 100) / 100,
    baseCakePrice: pack.price,
  };
}

function priceEdiblePrinting(input: PricingInput): PricingResult {
  if (input.size !== "printing") return fail(`invalid size ${input.size} for edible_printing`);
  return { ok: true, total: EDIBLE_PRINTING_PRICE };
}

function priceStandaloneCandles(input: PricingInput): PricingResult {
  if (input.candles.length !== 1) return fail("standalone candle line must have exactly one candle entry");
  return priceCandle(input.candles[0]);
}

// ── Workshop ────────────────────────────────────────────────────────────
// Only the session id / type / participant count are trusted from the
// client; the price is looked up here from WORKSHOP_PRICE, the participant
// count is bounded by WORKSHOP_MAX_PARTICIPANTS, and the session must be one
// currently on offer.
function priceWorkshop(input: PricingInput): PricingResult {
  const session = getWorkshopSession(input.workshopSessionId);
  if (!session) return fail(`unknown workshop session ${input.workshopSessionId}`);
  if (input.workshopType !== session.type) {
    return fail(`workshop type ${input.workshopType} does not match session ${session.id} (${session.type})`);
  }
  const participants = input.workshopParticipants;
  if (typeof participants !== "number" || !Number.isInteger(participants) || participants < 1) {
    return fail("invalid workshop participant count");
  }
  const max = WORKSHOP_MAX_PARTICIPANTS[session.type];
  if (participants > max) return fail(`too many participants for ${session.type} (max ${max})`);
  return { ok: true, total: WORKSHOP_PRICE[session.type] * participants };
}

export function priceOrderItem(input: PricingInput): PricingResult {
  switch (input.product) {
    case "bento_cake": return priceCakeFamily(input, "bento_cake");
    case "rectangle_cake": return priceCakeFamily(input, "rectangle_cake");
    case "diy_kit": return priceDiyKit(input);
    case "dot_cakes": return priceDotCakes(input);
    case "edible_printing": return priceEdiblePrinting(input);
    case "candles": return priceStandaloneCandles(input);
    case "workshop": return priceWorkshop(input);
    case "christmas_log": return priceChristmasLog(input);
    default: return fail(`unknown product ${input.product}`);
  }
}
