// Admin manual orders — price calculation. Used by quote-manual-order (live
// price while the admin fills the form) and later by manage-manual-order
// (server-side recomputation on save, never trusting a price from the
// browser). Contains NO price of its own: every amount comes from the same
// engine as the website checkout —
//   - items: priceOrderItem() (_shared/pricing.ts);
//   - workshops: the session's unit_price from public.workshop_sessions ×
//     participants, exactly like create-postfinance-payment;
//   - delivery + express, per date: resolveOneFulfillment()
//     (_shared/order-pricing.ts), with minLeadDays = 0 so an Admin order can
//     be for today or tomorrow (+20% express, Admin only), and a Sunday is
//     allowed as an exception (the website refuses it).
//
// Totals, as validated with the owner (2026-09-28):
//   calculated_amount = Σ items + Σ delivery fees + Σ express surcharges
//                       (an item = engine price + its fruit supplement and
//                        custom extras (F49), if any,
//                        − the options ticked « Offert », F46)
//   adjustment        = amount (CHF, signed) | percent (signed, of
//                       calculated_amount) | final (price typed by hand)
//   final_amount      = calculated_amount + adjustment_amount (never < 0)

import {
  CAKE_DESIGNS,
  CAKE_EXTRAS,
  CAKE_FLAVORS,
  CAKE_SHAPES,
  CAKE_SIZES,
  DIY_KIT_BASE_PRICE,
  DIY_KIT_FLAVORS,
  DIY_KIT_PIPING,
  DIY_KIT_SHAPES,
  DOT_CAKES_FLAVOR_TIER,
  DOT_CAKES_PACKS,
  EDIBLE_PRINTING_PRICE,
  INSPIRATION_DESIGNS,
  goldExtrasMismatch,
  colourExtrasMismatch,
  darkColourMismatch,
  priceCandle,
  priceOrderItem,
  roundToCents,
  type CandleInput,
} from "./pricing.ts";
import { expressSurchargeRate, resolveOneFulfillment } from "./order-pricing.ts";
import {
  CHRISTMAS_CAKE_PRICES,
  CHRISTMAS_CLASSIC_FLAVOURS,
  CHRISTMAS_LAST_DATE,
  CHRISTMAS_LOG_PRICE,
  CHRISTMAS_LOG_SIZE,
  christmasEditionCakeSurcharge,
  isChristmasCakeDesign,
  isChristmasItem,
  LOG_FLAVOUR_SURCHARGES,
  type ChristmasSize,
} from "./christmas.ts";

export interface QuoteItemInput {
  product: string;
  size?: string | null;
  shape?: string | null;
  flavors?: string[];          // flavour IDS (e.g. "white-berrylicious")
  design?: string | null;      // style id / inspiration-N
  extras?: string[];
  candles?: CandleInput[];
  // Option Gold (01.12.2026) : couleurs lues pour vérifier les suppléments dorés.
  text_color?: string | null;
  cake_text?: string | null;
  decoration_color?: string | null;
  // Règles de couleurs (10.12.2026) : l'écriture est offerte si elle reprend la base.
  base_color?: string | null;
  // Supplément fruits (commandes manuelles uniquement, 02.11.2026) : fruits
  // frais en décoration sur un gâteau, montant en CHF choisi par l'admin
  // (pas de tarif fixe). null = pas de fruits.
  fruit_supplement?: number | null;
  // F49 (26.11.2026) — extras libres : l'admin tape ce que c'est et le prix
  // (CHF). Ajoutés au prix de l'article, comme le supplément fruits.
  custom_extras?: { label?: unknown; amount?: unknown }[] | null;
  // F46 (16.11.2026) — options offertes (commandes manuelles) : clés des
  // lignes du détail de prix (« design:mini-heart », « extra:gold-leaves »…)
  // ou « all » = l'article entier. Le montant se calcule ici, jamais côté
  // navigateur.
  free_options?: string[] | null;
  workshop_session_id?: string | null;
  workshop_participants?: number | null;
}

export const MAX_FRUIT_SUPPLEMENT = 500;
export const MAX_CUSTOM_EXTRA = 500;
export const MAX_CUSTOM_EXTRAS = 10;
export const MAX_CUSTOM_EXTRA_LABEL = 80;

export interface CustomExtra { label: string; amount: number }

// F49 — extras libres (tout article sauf un workshop). Rend la liste
// nettoyée, leur somme, ou une erreur à montrer dans l'éditeur.
export function customExtrasOf(it: QuoteItemInput): { extras: CustomExtra[]; amount: number; error: string | null } {
  const raw = it.custom_extras;
  if (raw === null || raw === undefined || it.product === "workshop") return { extras: [], amount: 0, error: null };
  if (!Array.isArray(raw)) return { extras: [], amount: 0, error: "Invalid custom extras" };
  if (raw.length > MAX_CUSTOM_EXTRAS) return { extras: [], amount: 0, error: `At most ${MAX_CUSTOM_EXTRAS} custom extras per product` };
  const extras: CustomExtra[] = [];
  for (const e of raw) {
    const label = typeof e?.label === "string" ? e.label.trim().replace(/\s+/g, " ") : "";
    if (!label) return { extras: [], amount: 0, error: "Type what the custom extra is" };
    if (label.length > MAX_CUSTOM_EXTRA_LABEL) return { extras: [], amount: 0, error: `A custom extra name can't exceed ${MAX_CUSTOM_EXTRA_LABEL} characters` };
    const n = Number(e?.amount);
    if (!Number.isFinite(n) || n <= 0) return { extras: [], amount: 0, error: `Enter the price of « ${label} »` };
    if (n > MAX_CUSTOM_EXTRA) return { extras: [], amount: 0, error: `A custom extra can't exceed CHF ${MAX_CUSTOM_EXTRA}` };
    extras.push({ label, amount: roundToCents(n) });
  }
  return { extras, amount: roundToCents(extras.reduce((s, e) => s + e.amount, 0)), error: null };
}

export const FREE_ALL = "all";
// 15.12.2026 — places de workshop offertes (concours, collaboration,
// invitation, geste commercial) : clé « seats:N » dans free_options. Les N
// places comptent dans la capacité et la Production, à CHF 0. « all »
// (article entier offert) l'emporte.
export const OFFERED_SEATS_PREFIX = "seats:";
export function offeredSeatsOf(freeOptions: unknown, participants: number): number {
  if (!Array.isArray(freeOptions) || freeOptions.includes(FREE_ALL)) return 0;
  for (const k of freeOptions) {
    const m = typeof k === "string" ? /^seats:(\d{1,3})$/.exec(k) : null;
    if (m) return Math.max(0, Math.min(Number(m[1]), Math.max(0, Math.floor(participants) || 0)));
  }
  return 0;
}
export const freeKeyOf = (line: { kind: string; id: string }) => `${line.kind}:${line.id}`;

// F46 — Options offertes. Retire du prix de l'article le montant des lignes
// cochées « Offert » (ou tout l'article avec « all »). Une clé qui ne
// correspond plus à aucune ligne payante (option changée depuis) est
// simplement ignorée : `keys` rend les clés réellement appliquées, les
// seules enregistrées.
export function applyFreeOptions(
  requested: unknown,
  lines: QuoteBreakdownLine[] | null | undefined,
  fullTotal: number,
): { amount: number; keys: string[]; lines: QuoteBreakdownLine[] | null | undefined; error: string | null } {
  const wanted = Array.isArray(requested)
    ? Array.from(new Set(requested.filter((k): k is string => typeof k === "string" && k.length > 0 && k.length <= 120)))
    : [];
  if (wanted.length === 0 || fullTotal <= 0) return { amount: 0, keys: [], lines, error: null };
  if (wanted.includes(FREE_ALL)) {
    return {
      amount: roundToCents(fullTotal),
      keys: [FREE_ALL],
      lines: lines ? lines.map((l) => (l.amount > 0 ? { ...l, free: true } : l)) : lines,
      error: null,
    };
  }
  if (!lines) return { amount: 0, keys: [], lines, error: "The price detail of this product isn't available: only the whole product can be offered" };
  const keys: string[] = [];
  let amount = 0;
  const marked = lines.map((l) => {
    const k = freeKeyOf(l);
    if (l.amount > 0 && wanted.includes(k)) {
      if (!keys.includes(k)) keys.push(k);
      amount += l.amount;
      return { ...l, free: true };
    }
    return l;
  });
  return { amount: roundToCents(Math.min(amount, fullTotal)), keys, lines: marked, error: null };
}

// The fruit supplement only exists on a cake (bento / retro / medium /
// large / rectangle). Returns the amount to charge (0 when there is none) or
// an error to show in the editor.
export function fruitSupplementOf(it: QuoteItemInput): { amount: number; error: string | null } {
  const v = it.fruit_supplement;
  if (v === null || v === undefined) return { amount: 0, error: null };
  if (it.product !== "bento_cake" && it.product !== "rectangle_cake") return { amount: 0, error: null };
  // Gâteau de Noël : décor fixe, ni extras ni fruits (comme le site).
  if (isChristmasCakeDesign(it.design)) return { amount: 0, error: "Christmas cakes take no fruit supplement" };
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return { amount: 0, error: "Enter the amount of the fruit supplement" };
  if (n > MAX_FRUIT_SUPPLEMENT) return { amount: 0, error: `The fruit supplement can't exceed CHF ${MAX_FRUIT_SUPPLEMENT}` };
  return { amount: roundToCents(n), error: null };
}

export interface QuoteFulfillmentInput {
  date: string;                          // YYYY-MM-DD
  deliveryMethod: "pickup" | "delivery";
  deliveryPlaceId?: string | null;       // Google place id (same autocomplete as the checkout)
  slot?: string | null;
  itemIndexes: number[];                 // physical items only
}

export type AdjustmentType = "amount" | "percent" | "final";

export interface QuoteInput {
  items: QuoteItemInput[];
  fulfillments: QuoteFulfillmentInput[];
  adjustment?: { type: AdjustmentType; value: number } | null;
  // F30 (13.10.2026) — « Commande historique — sans email » : commande déjà
  // réalisée avant le site, saisie pour la compta. La date peut être passée,
  // jamais de supplément express (le prix réel se saisit avec l'ajustement
  // « prix final »), pas de workshop (aucune place ne peut être réservée).
  historical?: boolean;
}

// One line of an item's price detail. `id` is the option id (size, flavour,
// extra, candle…); the Admin screen turns it into a display name.
export interface QuoteBreakdownLine {
  kind: "size" | "shape" | "flavour" | "design" | "extra" | "fruit" | "custom" | "piping" | "pack" | "candle" | "printing" | "workshop";
  id: string;
  amount: number;
  quantity?: number;
  free?: true;                   // F46 — ligne offerte (déduite du total)
}

export interface QuoteItemResult {
  index: number;
  product: string;
  total: number | null;          // null when this item is incomplete/invalid
  error: string | null;
  // Price detail for the Admin screen only — read from the same tables
  // priceOrderItem() uses, and dropped (null) unless it adds up exactly to
  // `total`, so it can never show a figure the engine didn't charge.
  breakdown?: QuoteBreakdownLine[] | null;
  // F46 — montant offert (déjà déduit de `total`) et clés appliquées.
  freeAmount?: number;
  freeOptions?: string[];
  workshop?: {
    sessionId: string;
    type: string;
    date: string;
    time: string | null;
    unitPrice: number;
    participants: number;
    remainingSeats: number | null; // live availability (nothing is reserved)
    nearlyFull: boolean;           // 2 seats or fewer would remain
    isOpen: boolean;
  };
}

export interface QuoteFulfillmentResult {
  index: number;
  date: string;
  deliveryMethod: "pickup" | "delivery";
  slot: string | null;
  itemIndexes: number[];
  deliveryFee: number | null;
  deliveryZone: string | null;
  deliveryAddress: string | null;
  deliveryDistanceKm: number | null;
  // Full resolution, stored on save exactly like the checkout does.
  deliveryPlaceId: string | null;
  deliveryPostalCode: string | null;
  deliveryCity: string | null;
  deliveryLatitude: number | null;
  deliveryLongitude: number | null;
  expressRate: number | null;
  expressSurcharge: number | null;
  error: string | null;
}

export interface QuoteResult {
  ok: boolean;                     // true only when everything priced cleanly
  items: QuoteItemResult[];
  fulfillments: QuoteFulfillmentResult[];
  totals: {
    items: number;
    delivery: number;
    express: number;
    calculated: number | null;     // null while any item/date is invalid
  };
  adjustment: { type: AdjustmentType | null; value: number | null; amount: number };
  final: number | null;
  errors: string[];                // order-level problems (coverage, adjustment…)
}

// Pure — also used on save, so the stored adjustment is always recomputed
// the same way. Returns the signed adjustment amount, or an error.
export function applyPriceAdjustment(
  calculated: number,
  adjustment: { type: AdjustmentType; value: number } | null | undefined,
): { amount: number; final: number; error: string | null } {
  if (!adjustment) return { amount: 0, final: roundToCents(calculated), error: null };
  const value = Number(adjustment.value);
  if (!Number.isFinite(value)) return { amount: 0, final: roundToCents(calculated), error: "Invalid adjustment value" };
  let amount: number;
  switch (adjustment.type) {
    case "amount":
      amount = roundToCents(value);
      break;
    case "percent":
      if (value < -100 || value > 1000) return { amount: 0, final: roundToCents(calculated), error: "Percentage out of range" };
      amount = roundToCents(calculated * value / 100);
      break;
    case "final":
      if (value < 0) return { amount: 0, final: roundToCents(calculated), error: "The final price cannot be negative" };
      amount = roundToCents(value - calculated);
      break;
    default:
      return { amount: 0, final: roundToCents(calculated), error: "Unknown adjustment type" };
  }
  const final = roundToCents(calculated + amount);
  if (final < 0) return { amount, final, error: "The final price cannot be negative" };
  return { amount, final, error: null };
}

// Price detail of an item already priced by priceOrderItem(). Display only:
// returns null when a line can't be resolved or the lines don't add up to
// the engine's total.
function breakdownItem(it: QuoteItemInput, product: string, total: number): QuoteBreakdownLine[] | null {
  const lines: QuoteBreakdownLine[] = [];
  const flavors = Array.isArray(it.flavors) ? it.flavors : [];
  const extras = Array.isArray(it.extras) ? it.extras : [];
  const candles = Array.isArray(it.candles) ? it.candles : [];

  if (product === "bento_cake" && isChristmasCakeDesign(it.design)) {
    // Gâteau de Noël : prix de Noël de la taille + supplément du goût.
    const size = String(it.size) as ChristmasSize;
    const f = flavors[0];
    lines.push({ kind: "size", id: size, amount: CHRISTMAS_CAKE_PRICES[String(it.design)]?.[size] ?? NaN });
    lines.push({ kind: "flavour", id: f, amount: (CHRISTMAS_CLASSIC_FLAVOURS.includes(f) ? CAKE_FLAVORS[f]?.[size] : christmasEditionCakeSurcharge(f, size)) ?? NaN });
  } else if (product === "christmas_log") {
    lines.push({ kind: "size", id: CHRISTMAS_LOG_SIZE, amount: CHRISTMAS_LOG_PRICE });
    lines.push({ kind: "flavour", id: flavors[0], amount: LOG_FLAVOUR_SURCHARGES[flavors[0]] ?? NaN });
  } else if (product === "bento_cake" || product === "rectangle_cake") {
    const size = String(it.size) as keyof typeof CAKE_SIZES;
    const shape = it.shape || "round";
    const design = String(it.design ?? "");
    lines.push({ kind: "size", id: size, amount: CAKE_SIZES[size] });
    lines.push({ kind: "shape", id: shape, amount: CAKE_SHAPES[shape]?.[size] ?? NaN });
    lines.push({ kind: "flavour", id: flavors[0], amount: CAKE_FLAVORS[flavors[0]]?.[size] ?? NaN });
    lines.push({ kind: "design", id: design, amount: (CAKE_DESIGNS[design] ?? INSPIRATION_DESIGNS[design])?.[size] ?? NaN });
    // A repeated extra (Scattered Pearls × 3) is one line with its quantity.
    for (const e of Array.from(new Set(extras))) {
      const n = extras.filter((x) => x === e).length;
      const unit = CAKE_EXTRAS[e]?.[size];
      lines.push({ kind: "extra", id: e, amount: unit === undefined ? NaN : roundToCents(unit * n), ...(n > 1 ? { quantity: n } : {}) });
    }
  } else if (product === "diy_kit") {
    const shape = it.shape || "round";
    lines.push({ kind: "size", id: "kit-bento", amount: DIY_KIT_BASE_PRICE });
    lines.push({ kind: "shape", id: shape, amount: DIY_KIT_SHAPES[shape] ?? NaN });
    lines.push({ kind: "flavour", id: flavors[0], amount: DIY_KIT_FLAVORS[flavors[0]] ?? NaN });
    for (const e of extras) lines.push({ kind: "piping", id: e, amount: DIY_KIT_PIPING[e] ?? NaN });
  } else if (product === "dot_cakes") {
    const pack = it.size ? DOT_CAKES_PACKS[it.size] : undefined;
    if (!pack || flavors.length === 0) return null;
    lines.push({ kind: "pack", id: String(it.size), amount: pack.price });
    const dotsPerFlavour = pack.size / flavors.length;
    for (const f of flavors) {
      const tier = DOT_CAKES_FLAVOR_TIER[f];
      lines.push({ kind: "flavour", id: f, amount: tier === undefined ? NaN : roundToCents(dotsPerFlavour * tier), quantity: dotsPerFlavour });
    }
  } else if (product === "edible_printing") {
    lines.push({ kind: "printing", id: "printing", amount: EDIBLE_PRINTING_PRICE });
  } else if (product !== "candles") {
    return null;
  }

  for (const c of candles) {
    const r = priceCandle(c);
    if (!r.ok) return null;
    lines.push({ kind: "candle", id: c.id, amount: r.total, quantity: c.quantity });
  }

  const sum = lines.reduce((s, l) => s + l.amount, 0);
  if (!lines.every((l) => Number.isFinite(l.amount)) || roundToCents(sum) !== roundToCents(total)) return null;
  return lines;
}

// deno-lint-ignore no-explicit-any
export async function quoteManualOrder(supabase: any, input: QuoteInput): Promise<QuoteResult> {
  const items = Array.isArray(input.items) ? input.items : [];
  const fulfillmentsIn = Array.isArray(input.fulfillments) ? input.fulfillments : [];
  const errors: string[] = [];

  // ── Workshop sessions + live availability (read-only, nothing reserved) ──
  const sessionIds = Array.from(new Set(
    items.filter((it) => it.product === "workshop" && it.workshop_session_id).map((it) => String(it.workshop_session_id)),
  ));
  const sessionsById = new Map<string, { id: string; workshop_type: string; workshop_date: string; workshop_time: string | null; unit_price: number; max_capacity: number; is_open: boolean }>();
  const remainingById = new Map<string, number>();
  if (sessionIds.length > 0) {
    const { data: sessions, error } = await supabase
      .from("workshop_sessions")
      .select("id, workshop_type, workshop_date, workshop_time, unit_price, max_capacity, is_open")
      .in("id", sessionIds);
    if (error) throw new Error(`Failed to load workshop sessions: ${error.message}`);
    for (const s of sessions ?? []) sessionsById.set(s.id, s);
    const { data: avail, error: availErr } = await supabase.rpc("get_workshop_availability");
    if (availErr) console.error("get_workshop_availability failed (availability not shown):", availErr);
    for (const row of avail ?? []) {
      if (row?.id && typeof row.remaining_seats === "number") remainingById.set(String(row.id), row.remaining_seats);
    }
  }

  // ── Items ─────────────────────────────────────────────────────────────
  const itemResults: QuoteItemResult[] = items.map((it, index) => {
    const product = String(it?.product ?? "");
    if (product === "workshop") {
      if (input.historical) return { index, product, total: null, error: "A historical order can't contain a workshop (no seat can be booked for a past session)" };
      const sid = it.workshop_session_id ? String(it.workshop_session_id) : "";
      const sess = sid ? sessionsById.get(sid) : undefined;
      const participants = Number(it.workshop_participants);
      if (!sess) return { index, product, total: null, error: "Choose a workshop session" };
      if (!Number.isInteger(participants) || participants < 1) return { index, product, total: null, error: "Number of seats must be at least 1" };
      if (participants > sess.max_capacity) return { index, product, total: null, error: `At most ${sess.max_capacity} seats for this session` };
      const unitPrice = roundToCents(Number(sess.unit_price));
      const remaining = remainingById.has(sid) ? remainingById.get(sid)! : null;
      const full = roundToCents(unitPrice * participants);
      const seats = offeredSeatsOf(it.free_options, participants);
      const free = seats > 0
        ? { amount: roundToCents(unitPrice * seats), keys: [`${OFFERED_SEATS_PREFIX}${seats}`], lines: [{ kind: "workshop" as const, id: sess.workshop_type, amount: full, quantity: participants }], error: null }
        : applyFreeOptions(it.free_options, [{ kind: "workshop", id: sess.workshop_type, amount: full, quantity: participants }], full);
      return {
        index,
        product,
        total: roundToCents(full - free.amount),
        error: null,
        breakdown: free.lines,
        freeAmount: free.amount,
        freeOptions: free.keys,
        workshop: {
          sessionId: sess.id,
          type: sess.workshop_type,
          date: sess.workshop_date,
          time: sess.workshop_time,
          unitPrice,
          participants,
          remainingSeats: remaining,
          nearlyFull: remaining !== null && remaining - participants <= 2,
          isOpen: !!sess.is_open,
        },
      };
    }

    // Dot Cakes: the Admin requires every flavour of the pack, like the
    // website, so the price split (pack ÷ flavours chosen) and the
    // Production split (pack ÷ flavours of the pack) always agree.
    if (product === "dot_cakes") {
      const expected = it.size ? DOT_CAKES_PACKS[it.size]?.flavours : undefined;
      const count = (it.flavors ?? []).length;
      if (expected !== undefined && count !== expected) {
        return { index, product, total: null, error: `Choose ${expected} different flavours for this pack` };
      }
    }

    // Extra « Gender Reveal » (admin) : une fois, et pas sur le design Gender Reveal.
    const grCount = (Array.isArray(it.extras) ? it.extras : []).filter((e) => e === "gender-reveal").length;
    if (grCount > 1) return { index, product, total: null, error: "Gender Reveal can only be added once" };
    if (grCount === 1 && it.design === "gender-reveal") {
      return { index, product, total: null, error: "The Gender Reveal design already includes the inside colour" };
    }

    // Option Gold (01.12.2026) : suppléments dorés = couleurs dorées choisies.
    if (product === "bento_cake" || product === "rectangle_cake") {
      const goldErr = goldExtrasMismatch(Array.isArray(it.extras) ? it.extras : [], {
        design: it.design ?? null, text_color: it.text_color ?? null, cake_text: it.cake_text ?? null, decoration_color: it.decoration_color ?? null,
      });
      if (goldErr) return { index, product, total: null, error: goldErr };
      // Règles de couleurs (10.12.2026) : couleurs en plus payantes, maximum par taille.
      const shagErr = colourExtrasMismatch(Array.isArray(it.extras) ? it.extras : [], {
        design: it.design ?? null, size: it.size ?? null, base_color: it.base_color ?? null,
        decoration_color: it.decoration_color ?? null, text_color: it.text_color ?? null, cake_text: it.cake_text ?? null,
      });
      if (shagErr) return { index, product, total: null, error: shagErr };
      // Supplément couleur foncée (10.12.2026) : noir ou bordeaux en base ou en décor.
      const darkErr = darkColourMismatch(Array.isArray(it.extras) ? it.extras : [], {
        size: it.size ?? null, base_color: it.base_color ?? null, decoration_color: it.decoration_color ?? null,
      });
      if (darkErr) return { index, product, total: null, error: darkErr };
    }
    const priced = priceOrderItem({
      product,
      size: it.size ?? null,
      shape: it.shape ?? null,
      flavors: Array.isArray(it.flavors) ? it.flavors : [],
      design: it.design ?? null,
      extras: Array.isArray(it.extras) ? it.extras : [],
      candles: Array.isArray(it.candles) ? it.candles : [],
    });
    if (!priced.ok) return { index, product, total: null, error: priced.reason };
    // Fruit supplement: on top of the engine's price, never inside it.
    const fruit = fruitSupplementOf(it);
    if (fruit.error) return { index, product, total: null, error: fruit.error };
    // F49 — extras libres : eux aussi en plus du prix du moteur.
    const custom = customExtrasOf(it);
    if (custom.error) return { index, product, total: null, error: custom.error };
    const breakdown = breakdownItem(it, product, priced.total);
    const full = roundToCents(priced.total + fruit.amount + custom.amount);
    const lines = breakdown
      ? [
        ...breakdown,
        ...(fruit.amount > 0 ? [{ kind: "fruit" as const, id: "fruit", amount: fruit.amount }] : []),
        ...custom.extras.map((e, ci) => ({ kind: "custom" as const, id: String(ci), amount: e.amount })),
      ]
      : breakdown;
    // F46 — options offertes : déduites du prix de l'article, après le moteur.
    const free = applyFreeOptions(it.free_options, lines, full);
    if (free.error) return { index, product, total: null, error: free.error };
    return {
      index,
      product,
      total: roundToCents(full - free.amount),
      error: null,
      breakdown: free.lines,
      freeAmount: free.amount,
      freeOptions: free.keys,
    };
  });

  // ── Dates: every physical item in exactly one date ────────────────────
  const physicalIndexes = new Set(itemResults.filter((r) => r.product !== "workshop").map((r) => r.index));
  const covered = new Map<number, number>();
  fulfillmentsIn.forEach((f, fIdx) => {
    for (const idx of Array.isArray(f?.itemIndexes) ? f.itemIndexes : []) {
      if (!physicalIndexes.has(idx)) errors.push(`Date ${fIdx + 1} refers to item ${idx + 1}, which is not a cake/product item`);
      else if (covered.has(idx)) errors.push(`Item ${idx + 1} is in more than one date`);
      else covered.set(idx, fIdx);
    }
  });
  for (const idx of physicalIndexes) {
    if (!covered.has(idx)) errors.push(`Item ${idx + 1} has no date`);
  }
  // One group per day (order_fulfillments allows a single row per date).
  const seenDates = new Set<string>();
  for (const f of fulfillmentsIn) {
    const d = String(f?.date ?? "").slice(0, 10);
    if (seenDates.has(d)) errors.push(`The date ${d} is used twice — put those items in the same date group`);
    seenDates.add(d);
  }
  // Noël : dernier jour de retrait / livraison = 24.12, comme sur le site
  // (pas pour une commande historique, déjà réalisée).
  if (!input.historical) {
    fulfillmentsIn.forEach((f) => {
      const d = String(f?.date ?? "").slice(0, 10);
      const idxs = Array.isArray(f?.itemIndexes) ? f.itemIndexes : [];
      if (d > CHRISTMAS_LAST_DATE && idxs.some((i) => items[i] && isChristmasItem(items[i]))) {
        errors.push(`Christmas cakes and logs: last pickup or delivery date is ${CHRISTMAS_LAST_DATE}`);
      }
    });
  }

  // ── Delivery + express per date (shared checkout engine) ──────────────
  const fulfillmentResults: QuoteFulfillmentResult[] = [];
  for (let fIdx = 0; fIdx < fulfillmentsIn.length; fIdx++) {
    const f = fulfillmentsIn[fIdx];
    const idxs = (Array.isArray(f?.itemIndexes) ? f.itemIndexes : []).filter((i) => physicalIndexes.has(i));
    const base = {
      index: fIdx,
      date: String(f?.date ?? ""),
      deliveryMethod: f?.deliveryMethod === "delivery" ? "delivery" as const : "pickup" as const,
      slot: f?.slot ?? null,
      itemIndexes: idxs,
    };
    // Same express base as the checkout: this date's items, candles excluded.
    const itemsPriced = idxs.every((i) => itemResults[i]?.total !== null);
    const expressEligibleTotal = idxs.reduce(
      (sum, i) => (itemResults[i].product === "candles" ? sum : sum + (itemResults[i].total ?? 0)),
      0,
    );
    try {
      const resolved = await resolveOneFulfillment(
        {
          date: base.date,
          deliveryMethod: base.deliveryMethod,
          deliveryPlaceId: f?.deliveryPlaceId ?? null,
          slot: base.slot,
          itemIndexes: idxs,
        },
        expressEligibleTotal,
        input.historical
          ? { minLeadDays: -36500, allowClosedDays: true, allowAnySlot: true, shortNoticeExpress: false }
          : { minLeadDays: 0, allowClosedDays: true, allowAnySlot: true, shortNoticeExpress: true },
      );
      fulfillmentResults.push({
        ...base,
        deliveryFee: resolved.deliveryFee,
        deliveryZone: resolved.deliveryZone,
        deliveryAddress: resolved.deliveryAddress,
        deliveryDistanceKm: resolved.deliveryDistanceKm,
        deliveryPlaceId: resolved.deliveryPlaceId,
        deliveryPostalCode: resolved.deliveryPostalCode,
        deliveryCity: resolved.deliveryCity,
        deliveryLatitude: resolved.deliveryLatitude,
        deliveryLongitude: resolved.deliveryLongitude,
        expressRate: input.historical ? 0 : expressSurchargeRate(resolved.date, { shortNotice: true }),
        // Only meaningful once every item of this date is priced.
        expressSurcharge: itemsPriced ? resolved.expressSurcharge : null,
        error: null,
      });
    } catch (e) {
      fulfillmentResults.push({
        ...base,
        deliveryFee: null,
        deliveryZone: null,
        deliveryAddress: null,
        deliveryDistanceKm: null,
        deliveryPlaceId: null,
        deliveryPostalCode: null,
        deliveryCity: null,
        deliveryLatitude: null,
        deliveryLongitude: null,
        expressRate: null,
        expressSurcharge: null,
        error: e instanceof Error ? e.message.replace(/^PICKUP_DATE_TOO_SOON:\s*/, "") : "Invalid date",
      });
    }
  }

  // ── Totals ────────────────────────────────────────────────────────────
  const itemsTotal = roundToCents(itemResults.reduce((s, r) => s + (r.total ?? 0), 0));
  const deliveryTotal = roundToCents(fulfillmentResults.reduce((s, f) => s + (f.deliveryFee ?? 0), 0));
  const expressTotal = roundToCents(fulfillmentResults.reduce((s, f) => s + (f.expressSurcharge ?? 0), 0));

  const complete =
    items.length > 0 &&
    errors.length === 0 &&
    itemResults.every((r) => r.error === null) &&
    fulfillmentResults.every((f) => f.error === null && f.expressSurcharge !== null);

  const calculated = complete ? roundToCents(itemsTotal + deliveryTotal + expressTotal) : null;

  let adjustmentAmount = 0;
  let final: number | null = null;
  if (calculated !== null) {
    const adj = applyPriceAdjustment(calculated, input.adjustment ?? null);
    if (adj.error) errors.push(adj.error);
    adjustmentAmount = adj.amount;
    final = adj.error ? null : adj.final;
  }

  return {
    ok: calculated !== null && final !== null && errors.length === 0,
    items: itemResults,
    fulfillments: fulfillmentResults,
    totals: { items: itemsTotal, delivery: deliveryTotal, express: expressTotal, calculated },
    adjustment: {
      type: input.adjustment?.type ?? null,
      value: input.adjustment ? Number(input.adjustment.value) : null,
      amount: adjustmentAmount,
    },
    final,
    errors,
  };
}
