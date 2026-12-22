// Order pricing rules shared by the website checkout (create-postfinance-
// payment) and the Admin manual-order price calculation: near-date express
// surcharge tiers and the per-date fulfillment resolution (lead time, Google
// Maps distance → delivery fee, express surcharge per date).
//
// Moved here verbatim from create-postfinance-payment/index.ts (2026-09-28)
// so both callers run the exact same code — never a second copy of a price
// rule. Behaviour is unchanged for the checkout.

import { roundToCents } from "./pricing.ts";
import { resolveDeliveryFeeByDistance } from "./delivery-pricing.ts";
import { resolveDeliveryForPlaceId } from "./google-maps.ts";

// One physical pickup/delivery date within an order. itemIndexes are
// positions into orderItems/pricingItems (0-based) — every physical item
// must be covered by EXACTLY one fulfillment, no workshop item may ever be
// referenced here (workshops keep their own session date, untouched by any
// of this).
export interface FulfillmentInput {
  date: string; // "YYYY-MM-DD"
  deliveryMethod: "pickup" | "delivery";
  deliveryPlaceId?: string | null;
  slot?: string | null;
  itemIndexes: number[];
}

// Server-resolved fulfillment, persisted into pending_payments.payload for
// confirm-postfinance-payment to turn into an order_fulfillments row. Every
// field here is server-authoritative — resolved exactly like the legacy
// single-date path below (same lead-time rule, same Google Maps distance /
// tariff resolution), just once per date instead of once per order.
export interface ResolvedFulfillment {
  date: string;
  deliveryMethod: "pickup" | "delivery";
  slot: string | null;
  deliveryAddress: string | null;
  deliveryPlaceId: string | null;
  deliveryPostalCode: string | null;
  deliveryCity: string | null;
  deliveryLatitude: number | null;
  deliveryLongitude: number | null;
  deliveryDistanceKm: number | null;
  deliveryZone: string | null;
  deliveryFee: number;
  expressSurcharge: number;
  itemIndexes: number[];
}

// First selectable pickup/delivery date = today + ORDER_LEAD_DAYS calendar
// days. J+0 / J+1 are refused. Tiered near-date surcharge on food orders
// (NOT the private-workshop-quote lead time, which is a separate, longer,
// flat rule with no surcharge — see WORKSHOP_MIN_LEAD_DAYS in
// PrivateWorkshopDialog.tsx; the two must never be mixed):
//   J+2 / J+3 -> TIER1_RATE (20%)
//   J+4 / J+5 -> TIER2_RATE (15%)
//   J+6+      -> no surcharge
// Replaces the old flat EXPRESS_RATE (10%).
export const ORDER_LEAD_DAYS = 2;
export const TIER1_MAX_DAYS = 3;   // J+2 / J+3
export const TIER1_RATE = 0.20;
export const TIER2_MAX_DAYS = 5;   // J+4 / J+5
export const TIER2_RATE = 0.15;
// Admin manual orders only: today / tomorrow (J+0 / J+1), which the website
// never offers, carry the same 20% as J+2 / J+3.
export const SHORT_NOTICE_RATE = 0.20;

// The shop is closed on Sundays: the website can't order for a Sunday
// (the Admin manual-order flow may, as an exception).
export function isClosedDayISO(dateISO: string): boolean {
  const d = new Date(Date.UTC(+dateISO.slice(0, 4), +dateISO.slice(5, 7) - 1, +dateISO.slice(8, 10)));
  return d.getUTCDay() === 0;
}

// Saturday: the website offers a single pick-up slot, 11:00 – 12:00
// (src/lib/orderDates.ts SATURDAY_SLOT — same string, en dash); deliveries
// any slot ending at 13:00 at the latest.
// The Admin manual-order flow keeps every slot.
export const SATURDAY_SLOT = "11:00 – 12:00";
// Livraison le samedi : tout créneau qui finit à 13:00 au plus tard (06.11.2026).
export const SATURDAY_DELIVERY_LAST_HOUR = 13;
export function isSaturdayISO(dateISO: string): boolean {
  const d = new Date(Date.UTC(+dateISO.slice(0, 4), +dateISO.slice(5, 7) - 1, +dateISO.slice(8, 10)));
  return d.getUTCDay() === 6;
}

// Monday: the website offers no slot before 12:00, for pick-up and delivery
// alike (src/lib/orderDates.ts MONDAY_FIRST_HOUR). Admin keeps every slot.
export const MONDAY_FIRST_HOUR = 12;
export function isMondayISO(dateISO: string): boolean {
  const d = new Date(Date.UTC(+dateISO.slice(0, 4), +dateISO.slice(5, 7) - 1, +dateISO.slice(8, 10)));
  return d.getUTCDay() === 1;
}

// Retrait et livraison écourtés (site seulement ; l'admin garde tous les créneaux) : date →
// dernière heure de fin d'un créneau. Même liste que
// src/lib/orderDates.ts EARLY_PICKUP_END.
export const EARLY_PICKUP_END: Readonly<Record<string, number>> = {
  "2026-12-24": 13, // 24 décembre : retraits et livraisons jusqu'à 13:00 (Mel)
};

// Closed dates (whole day) — same list as src/lib/orderDates.ts CLOSED_DATES.
// The Admin manual-order flow may still use them (allowClosedDays).
export const CLOSED_DATES: readonly string[] = [
  "2026-11-12", "2026-11-13", "2026-11-14", // 12.11 ajouté le 09.11.2026 (Mel) : plus de nouvelles commandes en ligne
  // Fêtes : du 24 décembre 2026 au 7 janvier 2027 inclus (24.12 ajouté le 22.12.2026, Mel : complet)
  "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27", "2026-12-28",
  "2026-12-29", "2026-12-30", "2026-12-31",
  "2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07",
];

// Today's calendar date in Europe/Zurich as "YYYY-MM-DD" — avoids the UTC
// off-by-one when deciding whether an order is "express" / too soon.
export function zurichTodayISO(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Zurich",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

// Calendar-day difference between two "YYYY-MM-DD" strings.
export function calendarDaysBetween(fromISO: string, toISO: string): number {
  const a = Date.UTC(+fromISO.slice(0, 4), +fromISO.slice(5, 7) - 1, +fromISO.slice(8, 10));
  const b = Date.UTC(+toISO.slice(0, 4), +toISO.slice(5, 7) - 1, +toISO.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

// Calendar days (Europe/Zurich) between "today" and a pickup/delivery date.
// null when no date is given.
export function daysUntilPickup(pickupDeliveryDate: string | null | undefined): number | null {
  if (!pickupDeliveryDate) return null;
  return calendarDaysBetween(zurichTodayISO(), String(pickupDeliveryDate).slice(0, 10));
}

// The near-date surcharge RATE for a pickup/delivery date — 0.20 (J+2/J+3),
// 0.15 (J+4/J+5), or 0 (J+6+, a too-soon/invalid date, or none given).
// Server-authoritative: never trusts any client flag/rate/amount. The
// ORDER_LEAD_DAYS floor itself is still enforced separately wherever a date
// is first accepted (resolveOneFulfillment / the legacy single-date check
// below) — this only picks the rate once a date is already known valid.
// options.shortNotice (Admin manual orders only): J+0 / J+1 -> SHORT_NOTICE_RATE.
export function expressSurchargeRate(
  pickupDeliveryDate: string | null | undefined,
  options: { shortNotice?: boolean } = {},
): number {
  const d = daysUntilPickup(pickupDeliveryDate);
  if (d === null || d < 0) return 0;
  if (d < ORDER_LEAD_DAYS) return options.shortNotice ? SHORT_NOTICE_RATE : 0;
  if (d <= TIER1_MAX_DAYS) return TIER1_RATE;
  if (d <= TIER2_MAX_DAYS) return TIER2_RATE;
  return 0;
}

// ── Multi-date fulfillment — resolve ONE fulfillment entry ────────────────
// Exactly the same rules as the legacy single-date path below (lead time,
// Google Maps distance + tariff for a real delivery), just parameterised so
// it can run once per distinct pickup/delivery date instead of once per
// order. Throws on any violation — same defensive posture as everywhere
// else in this function; one bad fulfillment aborts the whole order (never
// silently drops or downgrades one date while charging for the others).
// Options — only the Admin manual-order flow passes them; the website
// checkout never does and keeps every default:
//   minLeadDays: 0 so an order taken by phone can be for today or tomorrow
//                (default ORDER_LEAD_DAYS);
//   allowClosedDays: a Sunday or a CLOSED_DATES day is accepted as an
//                    exception (default: refused);
//   allowAnySlot: any slot on a Saturday or a Monday morning (default:
//                 SATURDAY_SLOT only / from MONDAY_FIRST_HOUR);
//   shortNoticeExpress: J+0 / J+1 carry SHORT_NOTICE_RATE (default: 0).
export async function resolveOneFulfillment(
  input: FulfillmentInput,
  expressEligibleTotal: number,
  options: { minLeadDays?: number; allowClosedDays?: boolean; allowAnySlot?: boolean; shortNoticeExpress?: boolean } = {},
): Promise<ResolvedFulfillment> {
  const minLeadDays = options.minLeadDays ?? ORDER_LEAD_DAYS;
  const date = String(input.date ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error(`Fulfillment date "${input.date}" is not a valid YYYY-MM-DD date.`);
  }
  if (input.deliveryMethod !== "pickup" && input.deliveryMethod !== "delivery") {
    throw new Error(`Fulfillment for ${date}: deliveryMethod must be "pickup" or "delivery".`);
  }
  if (!Array.isArray(input.itemIndexes) || input.itemIndexes.length === 0) {
    throw new Error(`Fulfillment for ${date} has no items.`);
  }

  const daysOut = daysUntilPickup(date);
  if (daysOut === null || daysOut < minLeadDays) {
    throw new Error(
      `PICKUP_DATE_TOO_SOON: fulfillment ${date} — the earliest available pickup/delivery date is ` +
      `${minLeadDays} calendar days from today (Europe/Zurich). ` +
      (daysOut === null ? "No valid date given." :
        daysOut < 0 ? "The requested date is in the past." : `The requested date is only ${daysOut} day(s) away.`),
    );
  }

  if (!options.allowClosedDays && isClosedDayISO(date)) {
    throw new Error(`CLOSED_DAY: fulfillment ${date} — we are closed on Sundays. Please choose another date (for example the Saturday before).`);
  }
  if (!options.allowClosedDays && CLOSED_DATES.includes(date)) {
    throw new Error(`CLOSED_DATE: fulfillment ${date} — we are closed on this date. Please choose another date.`);
  }
  if (!options.allowAnySlot && isSaturdayISO(date) && input.slot) {
    const end = Number(String(input.slot).slice(-5, -3));
    if (input.deliveryMethod === "delivery" ? !(end <= SATURDAY_DELIVERY_LAST_HOUR) : input.slot !== SATURDAY_SLOT) {
      throw new Error(input.deliveryMethod === "delivery"
        ? `SATURDAY_SLOT: fulfillment ${date} — on Saturdays deliveries end at ${SATURDAY_DELIVERY_LAST_HOUR}:00 at the latest.`
        : `SATURDAY_SLOT: fulfillment ${date} — on Saturdays only the ${SATURDAY_SLOT} pick-up slot is available.`);
    }
  }
  if (!options.allowAnySlot && EARLY_PICKUP_END[date] && input.slot
      && !(Number(String(input.slot).slice(-5, -3)) <= EARLY_PICKUP_END[date])) {
    throw new Error(`EARLY_PICKUP: fulfillment ${date} — ${input.deliveryMethod === "delivery" ? "delivery" : "pick-up"} until ${EARLY_PICKUP_END[date]}:00 on this day. Please choose an earlier slot.`);
  }
  if (!options.allowAnySlot && isMondayISO(date) && input.slot && !(Number(input.slot.slice(0, 2)) >= MONDAY_FIRST_HOUR)) {
    throw new Error(`MONDAY_SLOT: fulfillment ${date} — on Mondays slots start at ${MONDAY_FIRST_HOUR}:00.`);
  }

  const resolved: ResolvedFulfillment = {
    date,
    deliveryMethod: input.deliveryMethod,
    slot: input.slot ?? null,
    deliveryAddress: null,
    deliveryPlaceId: null,
    deliveryPostalCode: null,
    deliveryCity: null,
    deliveryLatitude: null,
    deliveryLongitude: null,
    deliveryDistanceKm: null,
    deliveryZone: null,
    deliveryFee: 0,
    expressSurcharge: roundToCents(expressEligibleTotal * expressSurchargeRate(date, { shortNotice: options.shortNoticeExpress })),
    itemIndexes: input.itemIndexes,
  };

  if (input.deliveryMethod === "delivery") {
    if (!input.deliveryPlaceId || typeof input.deliveryPlaceId !== "string") {
      throw new Error(`Fulfillment for ${date}: please select a delivery address from the suggestions.`);
    }
    let resolution;
    try {
      resolution = await resolveDeliveryForPlaceId(input.deliveryPlaceId);
    } catch (geoError) {
      console.error(`Delivery distance resolution failed for fulfillment ${date}:`, geoError);
      throw new Error(
        `We couldn't calculate the delivery distance for ${date} right now. Please try again in a moment, or choose pick-up for that date.`,
      );
    }
    const tier = resolveDeliveryFeeByDistance(resolution.distanceKm);
    if (!tier.deliverable) {
      throw new Error(`Delivery is not available for the address given for ${date}.`);
    }
    resolved.deliveryAddress = resolution.formattedAddress || null;
    resolved.deliveryPlaceId = input.deliveryPlaceId;
    resolved.deliveryPostalCode = resolution.postalCode || null;
    resolved.deliveryCity = resolution.city || null;
    resolved.deliveryLatitude = resolution.lat;
    resolved.deliveryLongitude = resolution.lng;
    resolved.deliveryDistanceKm = Math.round(resolution.distanceKm * 100) / 100;
    resolved.deliveryFee = tier.fee;
    resolved.deliveryZone = tier.label;
  }

  return resolved;
}
