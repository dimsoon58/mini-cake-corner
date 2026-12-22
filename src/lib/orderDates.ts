// Order-calendar rules for physical products (NOT workshops — public
// workshop sessions keep their own dates, and a private workshop quote
// request uses its own separate, longer, flat lead time with no surcharge —
// see WORKSHOP_MIN_LEAD_DAYS in PrivateWorkshopDialog.tsx. These two systems
// must never be mixed). The server (create-postfinance-payment) is always
// authoritative; these helpers only drive the calendar UI and the checkout
// preview.
//
//   * No daily order cap. Closed on Sundays and on the CLOSED_DATES below
//     (never selectable); every other day is available.
//   * Lead time: the customer can never order for today or tomorrow. First
//     selectable date = today + 2 calendar days (Europe/Zurich).
//   * Express surcharge, tiered (replaces the old flat +10%):
//       J+2 / J+3 -> +20% on the physical-product amount
//       J+4 / J+5 -> +15% on the physical-product amount
//       J+6+      -> no surcharge
//     Delivery fees and workshops are always excluded from the surcharge base.

const LEAD_DAYS = 2;          // first selectable = today + 2
const TIER1_MAX_DAYS = 3;     // J+2 / J+3
const TIER1_RATE = 0.20;
const TIER2_MAX_DAYS = 5;     // J+4 / J+5
const TIER2_RATE = 0.15;

// Europe/Zurich "today" as a browser-local Date at 00:00 whose calendar day
// equals the current Zurich calendar day. Avoids the UTC off-by-one.
export function zurichToday(): Date {
  const iso = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Zurich",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

// Calendar-day difference between Zurich "today" and a target date (both
// reduced to their calendar day). 0 = today, 1 = tomorrow, ...
export function calendarDaysUntil(date: Date): number {
  const a = zurichToday();
  const b = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

// Earliest date the customer may pick (local Date at 00:00).
export function minSelectableOrderDate(): Date {
  const t = zurichToday();
  t.setDate(t.getDate() + LEAD_DAYS);
  return t;
}

// The shop is closed on Sundays (server: isClosedDayISO in order-pricing.ts).
export function isClosedDay(date: Date): boolean {
  return date.getDay() === 0;
}

// Closed dates (whole day, pick-up and delivery), "YYYY-MM-DD" — greyed out
// in every calendar of the site (server: CLOSED_DATES in order-pricing.ts,
// keep both lists identical). Admin manual orders may still use them.
export const CLOSED_DATES: readonly string[] = [
  "2026-11-12", "2026-11-13", "2026-11-14", // 12.11 ajouté le 09.11.2026 (Mel) : plus de nouvelles commandes en ligne
  // Fêtes : du 24 décembre 2026 au 7 janvier 2027 inclus (24.12 ajouté le 22.12.2026, Mel : complet)
  "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27", "2026-12-28",
  "2026-12-29", "2026-12-30", "2026-12-31",
  "2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07",
];
const localISO = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
export function isClosedDate(date: Date): boolean {
  return CLOSED_DATES.includes(localISO(date));
}

// Saturday (website checkout only; Admin manual orders keep every slot):
//   pick-up  → a single slot, 11:00 – 12:00;
//   delivery → every slot ending at 13:00 at the latest (06.11.2026).
export const SATURDAY_SLOT = "11:00 – 12:00";
export const SATURDAY_DELIVERY_LAST_HOUR = 13;
const slotEndHour = (slot: string) => Number(slot.slice(-5, -3));
// Monday: no slot before 12:00, for pick-up and delivery alike (same scope).
export const MONDAY_FIRST_HOUR = 12;
const asDate = (date: Date | string) => (typeof date === "string" ? new Date(`${date}T00:00:00`) : date);
const slotStartHour = (slot: string) => Number(slot.slice(0, 2));

// Retrait ET livraison écourtés certains jours (site seulement ; l'admin garde tous les
// créneaux) : date "YYYY-MM-DD" → dernière heure de fin d'un créneau de
// retrait ou de livraison (livraison ajoutée le 22.12.2026, Mel). Même liste
// côté serveur (order-pricing.ts EARLY_PICKUP_END).
export const EARLY_PICKUP_END: Readonly<Record<string, number>> = {
  "2026-12-24": 13, // 24 décembre : retraits et livraisons jusqu'à 13:00 (Mel)
};
// Ces jours-là, le retrait peut aussi commencer plus tôt que d'habitude
// (créneaux d'une heure ajoutés avant 10:00). Le serveur ne contrôle que
// l'heure de fin.
export const EARLY_PICKUP_START: Readonly<Record<string, number>> = {
  "2026-12-24": 9, // 24 décembre : retraits de 9:00 à 13:00 (10.12.2026, Mel)
};
const hh = (h: number) => String(h).padStart(2, "0");
const hourSlot = (h: number) => `${hh(h)}:00 – ${hh(h + 1)}:00`;
const isoOf = (date: Date | string) => (typeof date === "string" ? date.slice(0, 10) : localISO(date));

/** Slots offered for a date: all of them, except Saturday (pick-up 11:00 – 12:00 only, delivery until 13:00), Monday (from 12:00) and EARLY_PICKUP_END days (pick-up and delivery). */
export function slotsForDate(slots: readonly string[], date: Date | string | null | undefined, kind: "pickup" | "delivery" = "pickup"): string[] {
  if (!date) return [...slots];
  const day = asDate(date).getDay();
  let out: string[];
  if (day === 6) out = kind === "delivery" ? slots.filter((s) => slotEndHour(s) <= SATURDAY_DELIVERY_LAST_HOUR) : slots.filter((s) => s === SATURDAY_SLOT);
  else if (day === 1) out = slots.filter((s) => slotStartHour(s) >= MONDAY_FIRST_HOUR);
  else out = [...slots];
  const early = EARLY_PICKUP_END[isoOf(date)];
  if (!early) return out;
  if (kind === "delivery") return out.filter((s) => slotEndHour(s) <= early);
  const start = EARLY_PICKUP_START[isoOf(date)];
  const before = start ? Array.from({ length: Math.max(0, slotStartHour(out[0] ?? hourSlot(early)) - start) }, (_, i) => hourSlot(start + i)) : [];
  return [...before, ...out].filter((s) => slotEndHour(s) <= early);
}

export const SATURDAY_SLOT_COPY = {
  en: "On Saturdays, one slot only: 11:00 – 12:00.",
  fr: "Le samedi, un seul créneau : 11:00 – 12:00.",
} as const;

export const SATURDAY_DELIVERY_COPY = {
  en: "On Saturdays, delivery until 13:00.",
  fr: "Le samedi, livraison jusqu'à 13:00.",
} as const;

export const MONDAY_SLOT_COPY = {
  en: "On Mondays, slots from 12:00 only.",
  fr: "Le lundi, créneaux à partir de 12:00 seulement.",
} as const;

/** Note shown under the time-slot select when the date has a reduced choice (Saturday, Monday, early pick-up days). */
export function slotRuleCopy(date: Date | string | null | undefined, kind: "pickup" | "delivery" = "pickup"): { en: string; fr: string } | null {
  if (!date) return null;
  const early = EARLY_PICKUP_END[isoOf(date)];
  if (early && kind === "delivery") {
    return { en: `On this day, delivery until ${early}:00.`, fr: `Ce jour-là, livraison jusqu'à ${early}:00.` };
  }
  if (early) {
    const start = EARLY_PICKUP_START[isoOf(date)];
    return start
      ? { en: `On this day, pick-up from ${hh(start)}:00 to ${early}:00.`, fr: `Ce jour-là, retrait de ${hh(start)}:00 à ${early}:00.` }
      : { en: `On this day, pick-up until ${early}:00.`, fr: `Ce jour-là, retrait jusqu'à ${early}:00.` };
  }
  const day = asDate(date).getDay();
  return day === 6 ? (kind === "delivery" ? SATURDAY_DELIVERY_COPY : SATURDAY_SLOT_COPY) : day === 1 ? MONDAY_SLOT_COPY : null;
}

export const CLOSED_DAY_COPY = {
  en: "We are closed on Sundays. You can order for Saturday.",
  fr: "Nous sommes fermés le dimanche. Vous pouvez commander pour le samedi.",
} as const;

// Shown when a customer taps a greyed-out date in an order calendar (too
// close, closed date…) — customers didn't understand why nothing happened.
// Sundays keep CLOSED_DAY_COPY instead.
export const FULLY_BOOKED_COPY = {
  en: "We're fully booked on this date. Please choose another date.",
  fr: "Nous sommes complets à cette date. Merci de choisir une autre date.",
} as const;

// Holidays (text by Mel, 22.12.2026): shown under every order calendar until
// the reopening, and when one of these greyed days is tapped. Starts on 22.12:
// that day and the 23rd were already too close to order for.
const HOLIDAY_FROM = "2026-12-22";
const HOLIDAY_TO = "2027-01-07";
export function isHolidayClosure(date: Date): boolean {
  const iso = localISO(date);
  return iso >= HOLIDAY_FROM && iso <= HOLIDAY_TO;
}
export const HOLIDAY_CLOSURE_COPY = {
  en: "We're fully booked for the holidays. See you on 6 January. Happy holidays!",
  fr: "Nous sommes complets pour les fêtes. On se retrouve le 6 janvier. Passez de bonnes fêtes\u00a0!",
} as const;
// Day the team is back: the note under the calendars disappears by itself.
const HOLIDAY_BACK = "2027-01-06";
export function showHolidayNote(today: Date = zurichToday()): boolean {
  const iso = localISO(today);
  return iso >= HOLIDAY_FROM && iso < HOLIDAY_BACK;
}

export const CLOSED_DATE_COPY = {
  en: "We are closed on this date.",
  fr: "Nous sommes fermés à cette date.",
} as const;

// Calendar `disabled` predicate: everything before J+2 is off, Sundays and
// the closed dates.
export function isOrderDateDisabled(date: Date): boolean {
  return calendarDaysUntil(date) < LEAD_DAYS || isClosedDay(date) || isClosedDate(date);
}

// The express surcharge RATE for a given date: 0.20 (J+2/J+3), 0.15
// (J+4/J+5), or 0 (J+6+, an unselectable date, or no date at all). Never a
// flat rate — this is the single place both the rate tiers live, so
// expressSurcharge() and every display helper below stay in sync with it.
export function expressSurchargeRate(date: Date | null | undefined): number {
  if (!date) return 0;
  const d = calendarDaysUntil(date);
  if (d < LEAD_DAYS) return 0;
  if (d <= TIER1_MAX_DAYS) return TIER1_RATE;
  if (d <= TIER2_MAX_DAYS) return TIER2_RATE;
  return 0;
}

// True for a selectable date that carries ANY express surcharge tier
// (J+2..J+5) — used by the calendar's dot marker, which doesn't need to know
// which of the two rates applies.
export function isExpressDate(date: Date | null | undefined): boolean {
  return expressSurchargeRate(date) > 0;
}

// Tiered surcharge of the physical-product amount (caller passes the
// pre-delivery, pre-discount products total; workshops must already be
// excluded). Returns 0 for a J+6+ date, exactly like the old function did
// for a non-express date.
export function expressSurcharge(physicalProductsTotal: number, date: Date | null | undefined): number {
  const rate = expressSurchargeRate(date);
  if (rate === 0) return 0;
  return Math.round(physicalProductsTotal * rate * 100) / 100;
}

function ratePercentLabel(rate: number): string {
  return String(Math.round(rate * 100));
}

// Compact two-line tooltip shown on the calendar day cell itself (hover on
// desktop, tap on mobile — see ExpressDayContent in ExpressDateNotice.tsx),
// so the customer learns about the surcharge while still picking a date,
// not only after in the cart/checkout. Same rate/day-count source as every
// other express-copy helper here (expressSurchargeRate + calendarDaysUntil)
// — a shorter two-part format suited to a small tooltip, distinct from
// expressSelectedCopy's longer paragraph shown once a date is selected.
// Returns null for a date with no express surcharge (caller shows nothing).
export function expressTooltipCopy(date: Date | null | undefined, lang: "en" | "fr"): { title: string; detail: string } | null {
  if (!date) return null;
  const rate = expressSurchargeRate(date);
  if (rate === 0) return null;
  const x = calendarDaysUntil(date) + 1;
  const y = ratePercentLabel(rate);
  return lang === "fr"
    ? { title: `Supplément express +${y} %`, detail: `Cette date se situe à moins de ${x} jours.` }
    : { title: `Express surcharge +${y}%`, detail: `This date is less than ${x} days away.` };
}

// Explanatory notice shown when the current order date carries an express
// surcharge (ExpressDateNotice, rendered in Cart/Checkout/Printing). States
// the exact lead-time window in "less than X days" phrasing — X = calendar
// days until the date (from the same calendarDaysUntil() used everywhere
// else in this file) + 1, so J+2 -> "less than 3 days", J+3 -> "less than 4
// days", J+4 -> "less than 5 days", J+5 -> "less than 6 days" — together
// with Y, the exact rate THIS date's own tier carries (from
// expressSurchargeRate — never a hardcoded number, so a future tier change
// is picked up here automatically). Returns "" for a J+6+ date (or no
// date), same convention as every other express-copy helper: nothing to
// show once there is no surcharge to explain.
export function expressSelectedCopy(date: Date | null | undefined, lang: "en" | "fr"): string {
  if (!date) return "";
  const rate = expressSurchargeRate(date);
  if (rate === 0) return "";
  const x = calendarDaysUntil(date) + 1;
  const y = ratePercentLabel(rate);
  return lang === "fr"
    ? `Cette date se situe à moins de ${x} jours. Un supplément express de ${y} % s'applique à votre commande, hors frais de livraison. Sous réserve de disponibilité.`
    : `This date is less than ${x} days away. A ${y}% express surcharge applies to your order, excluding delivery fees. Subject to availability.`;
}

// Short inline notice shown directly below the calendar when an express date
// is selected — compact italic line (ⓘ Express order — A X% surcharge applies).
export function expressCalendarNotice(date: Date | null | undefined, lang: "en" | "fr"): string {
  const rate = expressSurchargeRate(date);
  if (rate === 0) return "";
  const p = ratePercentLabel(rate);
  return lang === "fr"
    ? `Commande express — Un supplément de ${p} % s'applique à cette date.`
    : `Express order — A ${p}% surcharge applies to this date.`;
}

// Legend stays rate-agnostic (no single percentage stated) on purpose — it
// already spells out both tiers by name, so there is nothing ambiguous
// about it either way.
export const EXPRESS_COPY = {
  legend: {
    en: "Orders placed 4–5 days in advance include a 15% express surcharge. Orders placed 2–3 days in advance include a 20% express surcharge. Standard pricing applies from 6 days in advance.",
    fr: "Les commandes passées 4 à 5 jours à l'avance incluent un supplément express de 15 %. Les commandes passées 2 à 3 jours à l'avance incluent un supplément express de 20 %. Le tarif standard s'applique à partir de 6 jours à l'avance.",
  },
  summaryLabel: {
    en: "Express surcharge",
    fr: "Supplément express",
  },
} as const;

// One express-eligible group: a single pickup/delivery date together with
// the CHF total of ITS OWN physical/food items only (workshops, candles and
// delivery already excluded by the caller — same convention as
// expressSurcharge's own base). Cart.tsx/Checkout.tsx each build this list
// by grouping their items by item.orderDate, so a cart spanning a J+2 date
// (20%) and a J+4 date (15%) charges 20% only on the J+2 date's own
// products and 15% only on the J+4 date's — never one blended rate applied
// to the whole cart.
export interface ExpressGroup {
  date: Date | null | undefined;
  eligibleTotal: number;
}

// One express-surcharge amount, broken down by the exact rate that produced
// it — the customer-facing counterpart of expressSurcharge's per-group math
// above. Every group is priced against its OWN date and OWN total via
// expressSurchargeRate/expressSurcharge (the same tiered rules, the same
// rounding), then amounts sharing the same rate are summed together, so
// `total` always equals the sum of every group's own surcharge — exactly
// what create-postfinance-payment independently re-derives and charges,
// never a re-estimate from a blended percentage. `byRate` lists only the
// rates actually present (20%, 15%, both, or neither), sorted highest
// first, so the caller can render one "Express surcharge (20%)" / "(15%)"
// line per rate instead of one line that can only ever state a single
// truthful percentage.
export interface ExpressSurchargeBreakdown {
  total: number;
  byRate: Array<{ rate: number; amount: number }>;
}

export function expressSurchargeBreakdown(groups: ExpressGroup[]): ExpressSurchargeBreakdown {
  const amountByRate = new Map<number, number>();
  for (const group of groups) {
    const rate = expressSurchargeRate(group.date);
    if (rate === 0) continue;
    const amount = expressSurcharge(group.eligibleTotal, group.date);
    amountByRate.set(rate, Math.round(((amountByRate.get(rate) ?? 0) + amount) * 100) / 100);
  }
  const byRate = Array.from(amountByRate.entries())
    .map(([rate, amount]) => ({ rate, amount }))
    .sort((a, b) => b.rate - a.rate);
  const total = Math.round(byRate.reduce((sum, r) => sum + r.amount, 0) * 100) / 100;
  return { total, byRate };
}

// Cart/checkout summary label for one express-surcharge line. Appends the
// exact rate ("(15%)" / "(15 %)") this line's amount was charged at — every
// caller now renders one line per entry of expressSurchargeBreakdown's
// byRate (always a concrete rate, e.g. both a "(20%)" and a "(15%)" line
// side by side for a cart spanning both tiers), so `rate` is null only for
// a caller with no date/surcharge context at all (falls back to the bare
// label; the exact CHF amount is always shown next to it regardless).
export function expressSummaryLabel(lang: "en" | "fr", rate: number | null): string {
  const base = EXPRESS_COPY.summaryLabel[lang];
  if (rate === null) return base;
  const p = ratePercentLabel(rate);
  return lang === "fr" ? `${base} (${p} %)` : `${base} (${p}%)`;
}
