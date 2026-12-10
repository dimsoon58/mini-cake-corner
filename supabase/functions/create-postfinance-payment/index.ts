import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import {
  getPostFinanceCredentials,
  pfFetch,
  REWARD_ONLY_TRANSACTION_ID,
  type PostFinanceCredentials,
} from "../_shared/postfinance.ts";
import {
  classifyTxState,
  findTransactionByMerchantReference,
  getPaymentPageUrl,
  getTransactionState,
  referenceCandidates,
  reportConflictingTransactions,
} from "../_shared/postfinance-transactions.ts";
import { recordPaymentAttempt } from "../_shared/payment-attempts.ts";
import { alertTime, sendTechnicalAlert } from "../_shared/admin-alert.ts";
import { ORDER_CLIENT_FIELDS, ORDER_ITEM_CLIENT_FIELDS, pickAllowed } from "../_shared/order-whitelist.ts";
import { goldExtrasMismatch, priceOrderItem, colourExtrasMismatch, darkColourMismatch, roundToCents, type CandleInput, type PricingInput } from "../_shared/pricing.ts";
import { resolvePartnerReferral, computePartnerLineAmounts, partnerBasePriceFor, partnerGivesDiscount, type ResolvedPartner } from "../_shared/partner-referral.ts";
import {
  expressSurchargeRate,
  resolveOneFulfillment,
  type FulfillmentInput,
  type ResolvedFulfillment,
} from "../_shared/order-pricing.ts";
import { workshopTitle, formatWorkshopDate, type WorkshopType } from "../_shared/workshops.ts";
import { isCatalogColourId } from "../_shared/catalog-colours.ts";
import { CHRISTMAS_CAKE_PRICES, CHRISTMAS_LAST_DATE, isChristmasCakeDesign, isChristmasItem } from "../_shared/christmas.ts";
import { soldOutNumberDigits } from "../_shared/number-candle-stock.ts";
import { genderRevealFlavourError } from "../_shared/gender-reveal.ts";


import { getSiteBaseUrl } from "../_shared/site-config.ts";
import { corsHeaders } from "../_shared/cors.ts";
const SITE_BASE_URL = getSiteBaseUrl();
const WELCOME_DISCOUNT_RATE = 0.10;

// A "CREATING" pending_payments placeholder younger than this is treated as a
// live lease: a concurrent retry for the same orderId returns in_progress and
// never runs a merchantReference search / creates a transaction. Only once the
// lease has expired do we assume the first request died.
const CREATING_LEASE_MS = 90_000;

// Fixed voucher base price per (product, size) pair — never a single size
// alone, so an inconsistent combination like bento_cake + "rectangle" can
// never resolve to a base (Catalog.tsx never actually produces that
// combination — selections.size === "rectangle" always forces product to
// "rectangle_cake" — but the request body is still client-supplied, so the
// pair is validated as a whole regardless). Intentionally NOT the live
// catalogue price (e.g. retro/large differ from data/customization.ts and
// Catalog.tsx today): this table is dedicated to the voucher and must be
// updated here explicitly if catalogue prices ever change. Dot Cakes packs
// need no separate parsing step: order_items.size is written pack-specific
// ("dot-cakes-6", set in DotCakes.tsx), so each pack is just one more
// literal entry below.
const WELCOME_VOUCHER_BASE: Record<string, Record<string, number>> = {
  bento_cake: { bento: 40, retro: 40, medium: 85, large: 160 },
  rectangle_cake: { rectangle: 450, "rectangle-40": 350 },
  diy_kit: { "kit-bento": 40 },
  edible_printing: { printing: 15 },
  dot_cakes: {
    "dot-cakes-4": 28,
    "dot-cakes-6": 40,
    "dot-cakes-9": 58,
    "dot-cakes-12": 75,
    "dot-cakes-20": 120,
  },
};

// Shape of the `order` object AFTER the strict client whitelist + the
// server-authoritative fields this function adds. There is NO index signature:
// any field the client sent beyond ORDER_CLIENT_FIELDS is dropped before this
// object exists, and nothing else is ever written to public.orders.
interface OrderRow {
  // ── client (ORDER_CLIENT_FIELDS) ──
  order_source?: string;
  lang?: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
  delivery_method?: string | null;
  pickup_delivery_date?: string | null;
  pickup_delivery_slot?: string | null;
  pickup_delivery_datetime?: string | null;
  order_comment?: string | null;
  newsletter_subscription?: boolean;
  // ── server-authoritative (set explicitly by this function) ──
  id?: string;
  customer_id?: string | null;
  delivery_address?: string | null;
  delivery_zone?: string | null;
  delivery_fee?: number;
  delivery_postal_code?: string | null;
  delivery_city?: string | null;
  delivery_latitude?: number | null;
  delivery_longitude?: number | null;
  delivery_distance_km?: number | null;
  welcome_discount_amount?: number;
  reward_amount_used?: number;
  express_surcharge_amount?: number;
  // F38 — gift voucher part of the order (not charged to the card) and its code.
  gift_card_amount?: number;
  gift_card_code?: string | null;
  total_amount?: number;
  fulfillment_type?: "cake_only" | "workshop_only" | "mixed";
  // Partner referral snapshot (2026-09-16) — all null/0 unless
  // resolvePartnerReferral() independently validated an active partner.
  partner_id?: string | null;
  partner_name?: string | null;
  partner_slug?: string | null;
  partner_discount_rate?: number | null;
  partner_discount_base?: number;
  partner_discount_amount?: number;
  partner_commission_rate?: number | null;
  partner_commission_base?: number;
  partner_commission_amount?: number;
  partner_commission_status?: string | null;
  partner_commission_paid_at?: string | null;
}

// Shape of an `orderItems[i]` AFTER the strict client whitelist + the
// server-authoritative fields. No index signature.
interface OrderItemRow {
  // ── client (ORDER_ITEM_CLIENT_FIELDS) ──
  product?: string;
  size?: string | null;
  shape?: string | null;
  flavors?: string[];
  design?: string | null;
  design_image_url?: string | null;
  base_color?: string | null;
  decoration_color?: string | null;
  inside_color?: string | null;
  cake_text?: string | null;
  text_color?: string | null;
  text_style?: string | null;
  extra?: unknown;
  extra_type?: unknown;
  extra_color?: unknown;
  extras_price?: number;
  candle_name?: string | null;
  candle_quantity?: number;
  candles_price?: number;
  candle_colors?: unknown;
  reference_images?: string[];
  item_comment?: string | null;
  ribbon_color?: string | null;
  butterfly_color?: string | null;
  extras?: string[];
  candles?: unknown[];
  workshop_has_minor?: boolean;
  workshop_minor_consent_confirmed?: boolean;
  // ── server-authoritative ──
  order_id?: string;
  order_number?: number | string | null;
  total?: number;
  workshop_type?: string | null;
  workshop_session_id?: string | null;
  workshop_date?: string | null;
  workshop_time?: string | null;
  workshop_participants?: number | null;
  workshop_unit_price?: number | null;
  // Sponge per participant ('vanilla'/'chocolate'), set in the workshop
  // branch below (2026-09-28) — read by Admin > Production.
  workshop_sponge_choices?: string[] | null;
  workshop_base_colors?: string[] | null;
  // Reward/workshop bugfix (Sept 2026): set below, in the reward-allocation
  // loop, alongside (never instead of) the PostFinance line-item discount —
  // `total` above is NEVER touched by this. 0 for every line the loop
  // doesn't reduce.
  reward_amount_used?: number;
  // F38 — voucher share allocated to this line (total itself never reduced).
  gift_card_amount?: number;
  // Partner referral snapshot, per item (2026-09-16) — see
  // computePartnerLineAmounts(). 0 for every non-eligible-product line or
  // whenever no partner referral is active.
  base_cake_price?: number;
  partner_discount_base?: number;
  partner_discount_amount?: number;
  partner_commission_base?: number;
  partner_commission_amount?: number;
}

interface PaymentRequest {
  orderId: string;
  order: OrderRow;
  orderItems: OrderItemRow[];
  // Client only ever expresses intent — the backend independently verifies
  // eligibility and computes the real discount amount below. Never trust
  // this flag alone for anything financial.
  useWelcomeDiscount?: boolean;
  // Raw ids needed to recompute each item's real price server-side. Index-
  // aligned with orderItems. Never used directly as a charge — always
  // passed through priceOrderItem() first.
  pricingItems: PricingInput[];
  // Google place id of the address the customer selected in the delivery
  // autocomplete. The ONLY delivery input trusted here: address, coordinates
  // and driving distance are all re-resolved server-side from it below —
  // the client-sent fee / distance / coordinates are ignored for the charge.
  deliveryPlaceId?: string | null;
  // Intent only — the amount the customer asked to spend from their reward
  // balance. Never trusted directly: it is capped by the reward-eligible
  // subtotal (non-workshop items, UNLESS the order is workshop-only — see
  // hasPhysicalItem below) minus the welcome discount, then passed to
  // reserve_reward() which returns the amount actually reserved.
  rewardAmountToUse?: number;
  // Partner referral (2026-09-16) — the raw token only, exactly as carried
  // by the frontend session (see src/lib/partnerReferral.ts). Never a
  // discount amount, rate, or partner name: those are only ever read from
  // the `partners` table by resolvePartnerReferral() below. Absent/invalid/
  // inactive resolves to no partner and changes nothing else.
  partnerReferralToken?: string | null;
  // F38 — gift voucher code typed in the cart (BCS-XXXX-XXXX). Only the
  // code: the usable amount is always decided here by reserve_gift_card()
  // (balance, validity, capped by what the order still costs).
  giftCardCode?: string | null;
  // ── Multi-date fulfillment (Sept 2026), OPTIONAL and additive ─────────
  // When present and non-empty, this is the AUTHORITATIVE source of every
  // pickup/delivery decision for physical items — the legacy top-level
  // order.pickup_delivery_date / order.delivery_method / deliveryPlaceId are
  // ignored for computation in that case (they may still arrive, e.g. a
  // stale client, but are not read). When absent/empty (every request today,
  // while MULTI_DATE_FULFILLMENT_ENABLED is false on the frontend), behaviour
  // is 100% unchanged from before this field existed — the single top-level
  // deliveryPlaceId / order.pickup_delivery_date / order.delivery_method path
  // below still runs exactly as it always has.
  fulfillments?: FulfillmentInput[];
}


// ── Cart fingerprint (payment-resume safety, 2026-09-13) ───────────────────
//
// Pure, side-effect-free comparison between the cart the customer is
// submitting RIGHT NOW and the snapshot already stored in
// pending_payments.payload for the SAME orderId — used ONLY to decide
// whether it is safe to resume the existing PostFinance transaction
// (handleRetry, unchanged) or whether the cart has materially changed since
// that transaction was created. This NEVER calls reserve_reward(), NEVER
// claims the welcome discount, NEVER writes to pending_payments, NEVER talks
// to PostFinance — it is a normalise-and-compare operation, not a payment
// attempt. Every value it needs is either already in memory (the current
// request's whitelisted order / orderItems / pricingItems / fulfillments) or
// one plain SELECT away (the stored payload; the reward_reservations row for
// its OWN authoritative amount — see buildFingerprintFromCurrentRequest's
// caller, which reads reward_reservations.amount directly, never
// payload.order.reward_amount_used, which is merely what the reservation
// amount WAS at creation time, not what is protecting the balance today).
//
// Compared, per item: product/size/shape/flavors/design/extras/candles
// (canonicalised — arrays sorted, candle entries normalised) and the item's
// OWN price. The price itself is freshly computed via priceOrderItem() (a
// pure function, no DB/network access) for the CURRENT cart, but taken
// directly from the STORED item's already-resolved `total` for the snapshot
// side — never recomputed for the stored side, since it was already
// correctly priced and is exactly what PostFinance was told to charge.
// Order-level: delivery method/date/address selection (per fulfillment when
// multi-date is active, else the legacy single top-level fields — never the
// resolved delivery FEE itself, which is a deterministic function of the
// selection and so needs no separate Google Maps call just to confirm
// equality), the reward amount requested NOW vs the EXISTING reservation's
// authoritative amount, and whether the welcome discount is being claimed
// now vs whether it was applied in the stored snapshot. Deliberately never
// compares free-text/cosmetic fields (item_comment, design_image_url,
// reference_images) — those cannot change what PostFinance charges, so a
// harmless edit there must never force a whole new payment attempt.
//
// If every one of these components matches, the total charged MUST be
// identical by construction (deterministic pricing given identical inputs) —
// a stronger guarantee than comparing one total number, which could mask two
// unrelated changes that happen to cancel out. order.total_amount itself is
// therefore never read from either side for this comparison.
//
// KNOWN LIMITATION: a workshop line's price also depends on
// workshopSessionId, which pending_payments.payload's orderItems does not
// carry (ORDER_ITEM_CLIENT_FIELDS excludes every workshop_* pricing field —
// it is resolved server-side from workshop_sessions instead, not taken from
// the client). For a workshop item this comparison therefore falls back to
// total-price equality alone (freshly computed via priceOrderItem for the
// current request vs the stored item's own total) — it cannot distinguish
// "same price, different session" for a workshop line specifically. Every
// non-workshop product is compared on its full selection, never price alone.

interface CanonicalItemSnapshot {
  product: string;
  size: string | null;
  shape: string | null;
  flavors: string[];
  design: string | null;
  extras: string[];
  candles: { id: string; quantity: number; colors: string[]; digit: string | null; digits: string[] }[];
  fulfillmentDate: string | null;
  fulfillmentMethod: string | null;
  fulfillmentPlaceId: string | null;
  total: number;
}

function canonicalCandles(candles: CandleInput[] | null | undefined): CanonicalItemSnapshot["candles"] {
  return [...(candles ?? [])]
    .map((c) => ({
      id: String(c.id ?? ""),
      quantity: Number(c.quantity ?? 0),
      colors: [...(c.colors ?? [])].map(String).sort(),
      digit: c.digit != null ? String(c.digit) : null,
      // Number Candle's real shape — several digits in ONE entry. Without
      // this, two genuinely different digit selections with the same
      // quantity (e.g. ["1","8"] vs ["2","3"]) canonicalised identically
      // (digit was always null for both), so a resumed/retried payment
      // could silently keep charging for the OLD digits after the customer
      // changed them.
      digits: Array.isArray(c.digits) ? [...c.digits].map(String).sort() : [],
    }))
    .sort((a, b) =>
      a.id.localeCompare(b.id) ||
      (a.digit ?? "").localeCompare(b.digit ?? "") ||
      a.digits.join(",").localeCompare(b.digits.join(","))
    );
}

// Per-item fulfillment (date/method/placeId) for the CURRENT request — reads
// the multi-date `fulfillments` array when present (authoritative, same rule
// as the rest of this file), else falls back to the legacy single top-level
// order.pickup_delivery_date / order.delivery_method / deliveryPlaceId for
// every physical item, exactly like every other part of this function
// already does when multi-date fulfillment isn't in use.
function resolveItemFulfillmentForFingerprint(
  itemIndex: number,
  fulfillmentInputs: FulfillmentInput[] | undefined,
  order: OrderRow,
  deliveryPlaceId: string | null | undefined,
): { date: string | null; method: string | null; placeId: string | null } {
  if (Array.isArray(fulfillmentInputs) && fulfillmentInputs.length > 0) {
    const f = fulfillmentInputs.find((fi) => Array.isArray(fi.itemIndexes) && fi.itemIndexes.includes(itemIndex));
    if (f) {
      return {
        date: f.date ? String(f.date).slice(0, 10) : null,
        method: f.deliveryMethod ?? null,
        placeId: f.deliveryMethod === "delivery" ? (f.deliveryPlaceId ?? null) : null,
      };
    }
  }
  return {
    date: order.pickup_delivery_date ? String(order.pickup_delivery_date).slice(0, 10) : null,
    method: order.delivery_method ?? null,
    placeId: order.delivery_method === "delivery" ? (deliveryPlaceId ?? null) : null,
  };
}

// Builds the CURRENT cart's canonical snapshot — freshly prices every item
// via priceOrderItem() (pure). Aborts (returns null) on any pricing failure,
// exactly like the real pricing loop further down would — a cart that can't
// even be priced can never be considered "matching" anything.
function buildCurrentCartSnapshot(
  orderItems: OrderItemRow[],
  pricingItems: PricingInput[],
  fulfillmentInputs: FulfillmentInput[] | undefined,
  order: OrderRow,
  deliveryPlaceId: string | null | undefined,
): CanonicalItemSnapshot[] | null {
  const out: CanonicalItemSnapshot[] = [];
  for (let i = 0; i < orderItems.length; i++) {
    const priced = priceOrderItem(pricingItems[i]);
    if (!priced.ok) return null;
    const isWorkshop = orderItems[i].product === "workshop";
    const fulfillment = isWorkshop
      ? { date: null, method: null, placeId: null }
      : resolveItemFulfillmentForFingerprint(i, fulfillmentInputs, order, deliveryPlaceId);
    out.push({
      product: orderItems[i].product ?? "",
      size: orderItems[i].size ?? null,
      shape: orderItems[i].shape ?? null,
      flavors: [...(orderItems[i].flavors ?? [])].map(String).sort(),
      design: orderItems[i].design ?? null,
      extras: [...(orderItems[i].extras ?? [])].map(String).sort(),
      candles: canonicalCandles(orderItems[i].candles as CandleInput[] | undefined),
      fulfillmentDate: fulfillment.date,
      fulfillmentMethod: fulfillment.method,
      fulfillmentPlaceId: fulfillment.placeId,
      total: roundToCents(priced.total),
    });
  }
  return out;
}

// Builds the STORED snapshot from pending_payments.payload — never
// recomputes a price, only reads what was already resolved and charged.
// storedFulfillments is the payload's OWN resolvedFulfillments array
// (ResolvedFulfillment[], already carrying itemIndexes/date/deliveryMethod/
// deliveryPlaceId) when the original attempt used multi-date fulfillment,
// else the legacy single top-level fields on the stored order, exactly
// mirroring buildCurrentCartSnapshot's own fallback.
function buildStoredCartSnapshot(
  storedOrderItems: (OrderItemRow & { total?: number })[],
  storedFulfillments: ResolvedFulfillment[] | undefined,
  storedOrder: OrderRow,
): CanonicalItemSnapshot[] {
  return storedOrderItems.map((item, i) => {
    const isWorkshop = item.product === "workshop";
    let fulfillmentDate: string | null = null;
    let fulfillmentMethod: string | null = null;
    let fulfillmentPlaceId: string | null = null;
    if (!isWorkshop) {
      const f = Array.isArray(storedFulfillments) && storedFulfillments.length > 0
        ? storedFulfillments.find((sf) => Array.isArray(sf.itemIndexes) && sf.itemIndexes.includes(i))
        : null;
      if (f) {
        fulfillmentDate = f.date ?? null;
        fulfillmentMethod = f.deliveryMethod ?? null;
        fulfillmentPlaceId = f.deliveryMethod === "delivery" ? (f.deliveryPlaceId ?? null) : null;
      } else {
        fulfillmentDate = storedOrder.pickup_delivery_date ? String(storedOrder.pickup_delivery_date).slice(0, 10) : null;
        fulfillmentMethod = storedOrder.delivery_method ?? null;
        // storedOrder never carries the raw deliveryPlaceId (not part of
        // ORDER_CLIENT_FIELDS) — the delivery ADDRESS is what's stable and
        // comparable on the legacy single-date path instead.
        fulfillmentPlaceId = null;
      }
    }
    return {
      product: item.product ?? "",
      size: item.size ?? null,
      shape: item.shape ?? null,
      flavors: [...(item.flavors ?? [])].map(String).sort(),
      design: item.design ?? null,
      extras: [...(item.extras ?? [])].map(String).sort(),
      candles: canonicalCandles(item.candles as CandleInput[] | undefined),
      fulfillmentDate,
      fulfillmentMethod,
      fulfillmentPlaceId,
      total: roundToCents(Number(item.total ?? 0)),
    };
  });
}

// True when the two snapshots describe the exact same payable cart. Both
// sides are built through the same deterministic, literal-key-order
// construction above, so a plain JSON comparison is exact and stable.
function cartSnapshotsMatch(a: CanonicalItemSnapshot[], b: CanonicalItemSnapshot[]): boolean {
  if (a.length !== b.length) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

// Fixed voucher base price for a single order_item, resolved from the
// (product, size) pair as a whole — never from item.size alone, and never
// derived from any client-supplied number (item.total is never read here
// in either direction). Returns null whenever the pair isn't a recognised
// combination — including a stale cart still carrying the old, pre-pack
// generic "dot-cakes" size, which simply isn't a key in the dot_cakes
// table above — in which case the item is never selected as the
// discounted one.
function getWelcomeVoucherBase(item: OrderItemRow): number | null {
  // Gâteau de Noël : base = prix de Noël de la taille (sans supplément de
  // goût). Bûche (christmas_log) : absente de WELCOME_VOUCHER_BASE, donc
  // jamais de réduction de bienvenue (Mel, 07.11.2026).
  if (item.product === "bento_cake" && isChristmasCakeDesign(item.design)) {
    return CHRISTMAS_CAKE_PRICES[item.design as string]?.[(item.size ?? "") as "bento"] ?? null;
  }
  return WELCOME_VOUCHER_BASE[item.product]?.[item.size ?? ""] ?? null;
}

// Shared by both places a claimed-but-unusable reservation needs undoing:
// a backend failure before the payment page is reached, and a claim that
// resolved to no eligible item at all (see below). Guarded to this exact
// customer + orderId so a concurrent, unrelated reservation can never be
// released by mistake.
async function releaseWelcomeDiscountReservation(supabase: any, customerId: string, orderId: string): Promise<void> {
  const { error: releaseError } = await supabase
    .from("profiles")
    .update({ welcome_discount_reserved_order_id: null, welcome_discount_reserved_at: null })
    .eq("id", customerId)
    .eq("welcome_discount_reserved_order_id", orderId);
  if (releaseError) {
    console.error("Failed to release welcome discount reservation:", releaseError);
  }
}

// Gives a reward reservation back to the customer's balance when the checkout
// fails before the payment page is reached (or the allocation cannot land on
// exactly 0). Deployed signature: release_reward_reservation(p_order_id uuid)
// RETURNS numeric — it keys off the order alone, no customer id.
async function releaseRewardReservation(supabase: any, orderId: string): Promise<void> {
  const { error: releaseError } = await supabase.rpc("release_reward_reservation", {
    p_order_id: orderId,
  });
  if (releaseError) {
    console.error("Failed to release reward reservation:", releaseError);
  }
}

function jsonResponse(cors: Record<string, string>, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { ...cors, "Content-Type": "application/json" },
    status,
  });
}

// Release BOTH reservations tied to one orderId — used only when a checkout is
// proven dead (transaction confirmed FAILED/DECLINE/VOIDED, or the mandatory
// merchantReference search proved no transaction was ever created).
async function releaseReservationsForOrder(
  supabase: any,
  orderId: string,
  customerId: string | null,
): Promise<void> {
  if (customerId) {
    const { error } = await supabase
      .from("profiles")
      .update({ welcome_discount_reserved_order_id: null, welcome_discount_reserved_at: null })
      .eq("id", customerId)
      .eq("welcome_discount_reserved_order_id", orderId);
    if (error) console.error("releaseReservationsForOrder welcome release error:", error);
  }
  try {
    const { error } = await supabase.rpc("release_reward_reservation", { p_order_id: orderId });
    if (error) console.error("releaseReservationsForOrder reward release error:", error);
  } catch (e) {
    console.error("releaseReservationsForOrder reward release threw:", e);
  }
  await releaseGiftCardReservation(supabase, orderId);
}

// F38 — gives a gift voucher reservation back (idempotent, keyed on the order).
async function releaseGiftCardReservation(supabase: any, orderId: string): Promise<void> {
  try {
    const { error } = await supabase.rpc("release_gift_card_reservation", { p_order_id: orderId });
    if (error) console.error("release_gift_card_reservation error:", error);
  } catch (e) {
    console.error("release_gift_card_reservation threw:", e);
  }
}

// F38 — a voucher the customer can't use (unknown, expired, empty…): the
// checkout stops with a clear message, everything reserved is given back.
class GiftCardError extends Error {
  reason: string;
  constructor(reason: string) {
    super(reason);
    this.reason = reason;
  }
}
const giftCardMessage = (reason: string, en: boolean): string => {
  switch (reason) {
    case "gift_card_expired": return en ? "This gift card has expired." : "Ce bon cadeau a expiré.";
    case "gift_card_empty": return en ? "This gift card has no balance left." : "Ce bon cadeau n'a plus de solde.";
    case "gift_card_disabled": return en ? "This gift card is no longer valid." : "Ce bon cadeau n'est plus valable.";
    case "gift_card_workshop_only": return en ? "This gift card can only be used on a workshop. Add a workshop to your cart to use it." : "Ce bon cadeau est valable uniquement sur un workshop. Ajoutez un workshop à votre panier pour l'utiliser.";
    default: return en ? "Unknown gift card code." : "Code de bon cadeau inconnu.";
  }
};
const normaliseGiftCode = (v: unknown): string => (typeof v === "string" ? v.trim().toUpperCase() : "");

// Resume (or terminate) a checkout that already has a real PostFinance
// transaction id — called from handleRetry once the id is known (either it was
// already on pending_payments, or the merchantReference search just found it).
async function resumeByTransaction(
  cors: Record<string, string>,
  supabase: any,
  credentials: PostFinanceCredentials,
  orderId: string,
  txId: string,
  row: { payload: any },
  en: boolean,
  knownState?: string | null,
): Promise<Response> {
  const lang = row.payload?.order?.lang ?? (en ? "en" : "fr");
  const customerId = row.payload?.order?.customer_id ?? null;
  const state = knownState ?? await getTransactionState(credentials, txId);
  const cls = classifyTxState(state);

  if (cls === "success") {
    // Authorised / captured — the order itself is created by
    // confirm-postfinance-payment. Send the client to the polling screen.
    return jsonResponse(cors, { status: "authorized", transactionId: txId }, 200);
  }

  if (cls === "failure") {
    await releaseReservationsForOrder(supabase, orderId, customerId);
    await supabase.from("pending_payments").delete().eq("order_id", orderId);
    await recordPaymentAttempt(supabase, {
      orderId, transactionId: txId, status: "payment_failed",
      errorType: `tx_${String(state).toLowerCase()}`, lang,
    });
    return jsonResponse(cors, {
      status: "failed",
      retryWithNewOrder: true,
      message: en
        ? "Your previous payment did not go through. Your cart has been saved — please try again."
        : "Votre paiement précédent n'a pas abouti. Votre panier a été conservé, merci de réessayer.",
    }, 200);
  }

  // in_progress / unrecognised state → hand back the SAME transaction's page.
  try {
    const url = await getPaymentPageUrl(credentials, txId);
    await recordPaymentAttempt(supabase, {
      orderId, transactionId: txId, status: "payment_page_created", lang,
    });
    return jsonResponse(cors, { transactionId: Number(txId) || txId, paymentPageUrl: url, resumed: true }, 200);
  } catch (e) {
    console.error("resumeByTransaction: payment-page-url failed:", e);
    return jsonResponse(cors, {
      status: "in_progress",
      message: en
        ? "We're still preparing your payment page. Please wait a moment and try again."
        : "Nous préparons encore votre page de paiement. Merci de patienter un instant puis de réessayer.",
    }, 200);
  }
}

// A second (or later) call for an orderId that already has a pending_payments
// row. NEVER creates a new PostFinance transaction on the strength of "the
// merchantReference wasn't found" — only a CONCLUSIVE search result unlocks a
// restart; anything ambiguous returns in_progress on the SAME orderId.
async function handleRetry(
  cors: Record<string, string>,
  supabase: any,
  credentials: PostFinanceCredentials,
  orderId: string,
  row: { postfinance_transaction_id: string; payload: any; created_at: string; payment_reference: string | null },
  lang: string,
): Promise<Response> {
  const en = lang === "en";
  const txId = String(row.postfinance_transaction_id || "");

  // Already finalised (the webhook or an earlier poll beat this retry).
  const { data: ord } = await supabase
    .from("orders").select("id, order_validation").eq("id", orderId).maybeSingle();
  if (ord) {
    return jsonResponse(cors, { status: "already_confirmed", orderId, orderValidation: ord.order_validation }, 200);
  }

  if (txId === REWARD_ONLY_TRANSACTION_ID) {
    return jsonResponse(cors, { status: "authorized", transactionId: txId }, 200);
  }

  if (txId && txId !== "CREATING") {
    return await resumeByTransaction(cors, supabase, credentials, orderId, txId, row, en);
  }

  // ── Placeholder still "CREATING" ──────────────────────────────────────
  // A CREATING placeholder younger than the lease means the first request may
  // still be between the placeholder INSERT and POST /payment/transactions —
  // a "0 results" merchantReference search here would prove NOTHING. Hold the
  // same orderId, do not search, do not delete, do not create a transaction.
  const creatingAgeMs = Date.now() - Date.parse(row.created_at);
  if (!(creatingAgeMs >= CREATING_LEASE_MS)) {
    // Transient — no payment_attempts write (the first request owns the row).
    return jsonResponse(cors, {
      status: "in_progress",
      message: en
        ? "Your payment is being initialised. Please wait a moment and try again."
        : "Votre paiement est en cours d'initialisation. Merci de patienter un instant puis de réessayer.",
    }, 200);
  }

  // Lease expired → the first request is assumed dead. Mandatory,
  // exhaustive/conclusive merchantReference search before anything else.
  // Searches BOTH the current payment_reference (PAY-...) and the legacy
  // orderId (UUID) — a transaction created before 2026-09-16 permanently
  // carries the UUID as its merchantReference (see referenceCandidates).
  const found = await findTransactionByMerchantReference(
    credentials, referenceCandidates(row.payment_reference, orderId), { pendingCreatedAt: row.created_at },
  );

  if (!found.conclusive) {
    await recordPaymentAttempt(supabase, {
      orderId, status: "technical_error", errorType: "resume_inconclusive", lang,
    });
    return jsonResponse(cors, {
      status: "in_progress",
      message: en
        ? "We're still checking your payment. Please wait a moment and try again."
        : "Nous vérifions encore votre paiement. Merci de patienter un instant puis de réessayer.",
    }, 200);
  }

  if (found.transaction) {
    const foundId = String(found.transaction.id);

    // Adopt the found id ONTO a still-CREATING/empty placeholder only.
    const { data: adopted, error: adoptErr } = await supabase.from("pending_payments")
      .update({ postfinance_transaction_id: foundId })
      .eq("order_id", orderId)
      .in("postfinance_transaction_id", ["CREATING", ""])
      .select("order_id");
    if (adoptErr) throw new Error(`handleRetry: adopt txid failed for ${orderId}: ${adoptErr.message}`);

    if (Array.isArray(adopted) && adopted.length === 1) {
      // We adopted it — resume with this transaction.
      return await resumeByTransaction(cors, 
        supabase, credentials, orderId, foundId, row, en, found.transaction.state,
      );
    }

    // 0 rows updated — re-read to see what actually happened.
    const { data: reread } = await supabase
      .from("pending_payments").select("postfinance_transaction_id").eq("order_id", orderId).maybeSingle();

    if (!reread) {
      // Row vanished — the order may have been finalised. Check orders.
      const { data: ord2 } = await supabase
        .from("orders").select("id, order_validation").eq("id", orderId).maybeSingle();
      if (ord2) {
        return jsonResponse(cors, { status: "already_confirmed", orderId, orderValidation: ord2.order_validation }, 200);
      }
      return jsonResponse(cors, {
        status: "in_progress",
        message: en
          ? "We're still checking your payment. Please wait a moment and try again."
          : "Nous vérifions encore votre paiement. Merci de patienter un instant puis de réessayer.",
      }, 200);
    }

    const currentId = String(reread.postfinance_transaction_id || "");
    if (currentId === foundId || currentId === "" || currentId === "CREATING") {
      // Same id, or still adoptable — resume with the transaction we found.
      return await resumeByTransaction(cors, 
        supabase, credentials, orderId, foundId, row, en, found.transaction.state,
      );
    }

    // currentId is a DIFFERENT real transaction id. Same protection as the
    // webhook: read both states, alert, NEVER overwrite, NEVER a new payment.
    await reportConflictingTransactions(credentials, orderId, currentId, foundId);
    return jsonResponse(cors, {
      status: "in_progress",
      message: en
        ? "We're verifying your payment. Please contact us if you don't hear back shortly."
        : "Nous vérifions votre paiement. Contactez-nous si vous n'avez pas de nouvelle rapidement.",
    }, 200);
  }

  // CONCLUSIVE: no PostFinance transaction was ever created for this orderId.
  await releaseReservationsForOrder(supabase, orderId, row.payload?.order?.customer_id ?? null);
  await supabase.from("pending_payments").delete().eq("order_id", orderId);
  await recordPaymentAttempt(supabase, {
    orderId, status: "payment_failed", errorType: "no_transaction_created", lang,
  });
  return jsonResponse(cors, {
    status: "restart_checkout",
    message: en
      ? "No payment was started. Your cart has been saved — please try again."
      : "Aucun paiement n'a été démarré. Votre panier a été conservé, merci de réessayer.",
  }, 200);
}

// ── Cart changed since this pending payment was created ────────────────────
// Reached only when earlyPending exists AND the cart fingerprint no longer
// matches it (see buildCurrentCartSnapshot / buildStoredCartSnapshot /
// cartSnapshotsMatch above). NEVER creates a new PostFinance transaction
// here, and NEVER resumes the old one silently as if the customer's NEW
// selections applied to it — that would charge for something they never
// agreed to. First proves the OLD attempt's real status, using the exact
// same primitives handleRetry itself trusts (same CREATING-lease rule, same
// merchantReference search) — this function only ever differs from
// handleRetry in what it does with a LIVE old attempt (report it, never
// resume it under the new cart) and with a genuinely dead one (release +
// clean up, then tell the frontend to start over with a fresh orderId —
// never silently reuse this orderId for the different cart).
async function handleCartMismatch(
  cors: Record<string, string>,
  supabase: any,
  credentials: PostFinanceCredentials,
  orderId: string,
  row: { postfinance_transaction_id: string; payload: any; created_at: string; payment_reference: string | null },
  lang: string,
): Promise<Response> {
  const en = lang === "en";
  const txId = String(row.postfinance_transaction_id || "");
  const customerId = row.payload?.order?.customer_id ?? null;
  const previousTotal = row.payload?.order?.total_amount ?? null;

  // Already finalised (webhook or an earlier poll beat this request) — the
  // old attempt succeeded outright, cart differences are moot.
  const { data: ord } = await supabase
    .from("orders").select("id, order_validation").eq("id", orderId).maybeSingle();
  if (ord) {
    return jsonResponse(cors, { status: "already_confirmed", orderId, orderValidation: ord.order_validation }, 200);
  }

  const respondUnresolved = () => jsonResponse(cors, {
    status: "cart_changed_previous_unresolved",
    previousTotal,
    message: en
      ? "We're still checking your previous payment attempt. Please wait a moment and try again."
      : "Nous vérifions encore votre précédente tentative de paiement. Merci de patienter un instant puis de réessayer.",
  }, 200);

  const respondAbandoned = async (reason: string) => {
    await releaseReservationsForOrder(supabase, orderId, customerId);
    await supabase.from("pending_payments").delete().eq("order_id", orderId);
    await recordPaymentAttempt(supabase, {
      orderId, status: "payment_failed", errorType: `cart_changed_${reason}`, lang,
    });
    return jsonResponse(cors, {
      status: "cart_changed_previous_abandoned",
      message: en
        ? "Your previous payment attempt did not complete. You can now start a new checkout with your updated cart."
        : "Votre précédente tentative de paiement n'a pas abouti. Vous pouvez maintenant relancer le paiement avec votre panier mis à jour.",
    }, 200);
  };

  // Never abandons a live/succeeded attempt just because a newer cart
  // differs from it — the customer must explicitly choose (frontend shows
  // "continue previous payment" using previousTotal), never a silent switch.
  const respondInProgress = () => jsonResponse(cors, {
    status: "cart_changed_payment_in_progress",
    previousTotal,
    message: en
      ? "A payment for your previous cart is still in progress. You can continue that payment, or wait for it to resolve before starting a new one."
      : "Un paiement pour votre panier précédent est toujours en cours. Vous pouvez continuer ce paiement, ou attendre qu'il soit résolu avant d'en démarrer un nouveau.",
  }, 200);

  if (txId === REWARD_ONLY_TRANSACTION_ID) {
    // No real external transaction exists to check — the reservation is
    // protecting a reward-only checkout PostFinance has no knowledge of.
    // Never guess: report it as still in progress rather than discarding it.
    return respondInProgress();
  }

  if (txId && txId !== "CREATING") {
    const state = await getTransactionState(credentials, txId);
    const cls = classifyTxState(state);
    if (cls === "failure") return await respondAbandoned(`tx_${String(state).toLowerCase()}`);
    return respondInProgress(); // success or in_progress — never abandon a live/succeeded attempt
  }

  // Still "CREATING" — same lease rule as handleRetry: too young to search.
  const creatingAgeMs = Date.now() - Date.parse(row.created_at);
  if (!(creatingAgeMs >= CREATING_LEASE_MS)) {
    return respondUnresolved();
  }

  const found = await findTransactionByMerchantReference(
    credentials, referenceCandidates(row.payment_reference, orderId), { pendingCreatedAt: row.created_at },
  );
  if (!found.conclusive) return respondUnresolved();
  if (!found.transaction) return await respondAbandoned("no_transaction_found");

  const cls = classifyTxState(found.transaction.state);
  if (cls === "failure") return await respondAbandoned(`tx_${String(found.transaction.state).toLowerCase()}`);
  return respondInProgress(); // success or in_progress
}

serve(async (req) => {
  const cors = corsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: cors });
  }

  // Reservation-cleanup state, hoisted above the main try so the global
  // catch can release anything reserved when an error is thrown AFTER a
  // reservation succeeds but BEFORE the PostFinance payment page and the
  // pending_payments row both exist (the inner catch only covers the
  // PostFinance call itself). Each flag is set the moment its reservation
  // succeeds and cleared the moment it is released, so no reservation is
  // ever released twice.
  let cleanupSupabase: any = null;
  let cleanupOrderId: string | null = null;
  let cleanupCustomerId: string | null = null;
  let rewardReservationOutstanding = false;
  let welcomeReservationOutstanding = false;
  let giftReservationOutstanding = false;
  let requestLangEn = false;

  // Set true the instant we attempt POST /payment/transactions. From that
  // point on the outcome is AMBIGUOUS (the request may have reached
  // PostFinance) — the global catch must NOT release reservations or delete
  // the CREATING placeholder; a retry's mandatory merchantReference search is
  // the only thing allowed to conclude "nothing was created".
  let postAttempted = false;
  let placeholderCreated = false;

  const releaseRewardIfOutstanding = async () => {
    if (rewardReservationOutstanding && cleanupSupabase && cleanupOrderId) {
      await releaseRewardReservation(cleanupSupabase, cleanupOrderId);
      rewardReservationOutstanding = false;
    }
  };
  const releaseGiftIfOutstanding = async () => {
    if (giftReservationOutstanding && cleanupSupabase && cleanupOrderId) {
      await releaseGiftCardReservation(cleanupSupabase, cleanupOrderId);
      giftReservationOutstanding = false;
    }
  };
  const releaseWelcomeIfOutstanding = async () => {
    if (welcomeReservationOutstanding && cleanupSupabase && cleanupCustomerId && cleanupOrderId) {
      await releaseWelcomeDiscountReservation(cleanupSupabase, cleanupCustomerId, cleanupOrderId);
      welcomeReservationOutstanding = false;
    }
  };

  try {
    const credentials = getPostFinanceCredentials();

    const body: PaymentRequest = await req.json();
    const {
      orderId,
      order: rawOrder,
      orderItems: rawOrderItems,
      useWelcomeDiscount,
      pricingItems,
      deliveryPlaceId,
      rewardAmountToUse,
      partnerReferralToken,
      giftCardCode: rawGiftCardCode,
      fulfillments: rawFulfillments,
    } = body;
    const giftCardCode = normaliseGiftCode(rawGiftCardCode);

    if (!orderId) throw new Error("orderId is required");
    if (!rawOrder || typeof rawOrder !== "object") throw new Error("order is required");
    if (!Array.isArray(rawOrderItems) || rawOrderItems.length === 0) throw new Error("orderItems is required");
    if (!pricingItems || pricingItems.length !== rawOrderItems.length) {
      throw new Error("pricingItems is required and must match orderItems 1:1");
    }

    // ─── Strict whitelist of client-supplied order / order_items ────────────
    // NOTHING outside ORDER_CLIENT_FIELDS / ORDER_ITEM_CLIENT_FIELDS is ever
    // written to the DB. Every server-authoritative field (customer_id,
    // recomputed amounts, resolved delivery, workshop_* from workshop_sessions,
    // payment / finalisation state) is added explicitly by the code below or
    // by confirm-postfinance-payment. An HTTP client that adds order_validation
    // / payment_status / finalized_at / make_* / invoice_* etc. is ignored.
    const order = pickAllowed(rawOrder as Record<string, unknown>, ORDER_CLIENT_FIELDS) as OrderRow;
    const orderItems = (rawOrderItems as Record<string, unknown>[])
      .map((it) => pickAllowed(it, ORDER_ITEM_CLIENT_FIELDS) as OrderItemRow);

    if (!order.email) throw new Error("Customer email is required");

    // Mixed carts (workshop + physical products) ARE allowed — one checkout,
    // one immediate capture. The workshop part auto-confirms after payment;
    // the physical part waits for the admin. fulfillment_type is set below,
    // once the items are priced.

    // Service-role client — used below for the workshop session catalogue and
    // later for welcome-discount / reward reservations.
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } },
    );

    const orderLang: "fr" | "en" = order.lang === "en" ? "en" : "fr";
    requestLangEn = orderLang === "en";

    // Never trust customer_id from the client payload — always stamp it
    // server-side from the verified Auth session. The anon key is itself a
    // valid JWT, so a guest checkout simply resolves to no user here (not an
    // error). Done FIRST now (it used to run mid-flow) so the CREATING
    // placeholder below already carries customer_id — a retry needs it to
    // release the welcome-discount reservation.
    const authClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } },
    );
    const { data: { user: authenticatedUser } } = await authClient.auth.getUser();
    order.customer_id = authenticatedUser?.id ?? null;

    // Fast path — read-only. If the placeholder for this orderId already
    // exists (the first call got that far), decide whether it's safe to
    // resume it before doing anything else. This is NOT the serialization
    // point: that is still the UNIQUE pending_payments INSERT further down,
    // which also catches two truly-parallel first calls.
    {
      const { data: earlyPending } = await supabase
        .from("pending_payments")
        .select("postfinance_transaction_id, payload, created_at, payment_reference")
        .eq("order_id", orderId)
        .maybeSingle();
      if (earlyPending) {
        // ── Cart-fingerprint check before ANY resume (2026-09-13) ─────────
        // Never assume the cart being submitted now still matches the one
        // that created this pending payment — see buildCurrentCartSnapshot /
        // buildStoredCartSnapshot / cartSnapshotsMatch above. A changed cart
        // must never silently resume a transaction priced for something else
        // (handleCartMismatch below never resumes; it only ever reports or,
        // once the old attempt is PROVEN dead, releases it).
        const storedPayload = earlyPending.payload ?? {};
        const storedOrder = (storedPayload.order ?? {}) as OrderRow;
        const storedOrderItems = (storedPayload.orderItems ?? []) as (OrderItemRow & { total?: number })[];
        const storedFulfillments = storedPayload.fulfillments as ResolvedFulfillment[] | undefined;

        const currentSnapshot = buildCurrentCartSnapshot(orderItems, pricingItems, rawFulfillments, order, deliveryPlaceId);
        const storedSnapshot = storedOrderItems.length
          ? buildStoredCartSnapshot(storedOrderItems, storedFulfillments, storedOrder)
          : null;

        // Reward: compared against the EXISTING reservation's own
        // authoritative amount — never payload.order.reward_amount_used,
        // which is only what it WAS at creation time, per explicit
        // instruction. No reservation row at all reads as 0 on both sides.
        const { data: existingReservation } = await supabase
          .from("reward_reservations")
          .select("amount")
          .eq("order_id", orderId)
          .maybeSingle();
        const reservedRewardAmount = roundToCents(Number(existingReservation?.amount ?? 0));
        const requestedRewardAmount = roundToCents(Number(rewardAmountToUse ?? 0));

        const storedWelcomeDiscountApplied = Number(storedOrder.welcome_discount_amount ?? 0) > 0;
        const requestedWelcomeDiscount = !!useWelcomeDiscount;

        const cartUnchanged = !!currentSnapshot
          && !!storedSnapshot
          && cartSnapshotsMatch(currentSnapshot, storedSnapshot)
          && reservedRewardAmount === requestedRewardAmount
          && storedWelcomeDiscountApplied === requestedWelcomeDiscount
          // F38 — another (or no) gift voucher = another payment.
          && normaliseGiftCode(storedOrder.gift_card_code) === giftCardCode;

        if (cartUnchanged) {
          return await handleRetry(cors, supabase, credentials, orderId, earlyPending, orderLang);
        }
        return await handleCartMismatch(cors, supabase, credentials, orderId, earlyPending, orderLang);
      }
    }

    // ── Partner referral (2026-09-16) ────────────────────────────────────
    // The client sends ONLY the raw token — never a discount amount, rate,
    // or partner identity. Resolved here, independently, from the `partners`
    // table (see _shared/partner-referral.ts for the exact fail-safe
    // behaviour). null for every order without a valid, active referral —
    // the overwhelming majority — in which case nothing below this point
    // changes at all.
    const partner = await resolvePartnerReferral(supabase, partnerReferralToken);

    // Stamps orderItems[i]'s 5 partner-snapshot fields from the shared,
    // single-source calculation — called once per item below (both the
    // workshop branch, always baseCakePrice undefined -> all zero, and the
    // general pricing branch).
    function applyPartnerLineFields(i: number, product: string | undefined, baseCakePrice: number | undefined) {
      const amounts = computePartnerLineAmounts(product, baseCakePrice, partner);
      orderItems[i].base_cake_price = amounts.baseCakePrice;
      orderItems[i].partner_discount_base = amounts.partnerDiscountBase;
      orderItems[i].partner_discount_amount = amounts.partnerDiscountAmount;
      orderItems[i].partner_commission_base = amounts.partnerCommissionBase;
      orderItems[i].partner_commission_amount = amounts.partnerCommissionAmount;
    }

    // Recompute and LOCK every item's real price before anything else below
    // reads item.total — welcome-discount base selection, PostFinance line
    // items, and order.total_amount all consume orderItems[i].total, so
    // overwriting it here is what makes every downstream calculation
    // trustworthy. Any single unresolved item aborts the whole order: no
    // PostFinance transaction is created, nothing is staged.
    for (let i = 0; i < orderItems.length; i++) {
      // The pricing input and the row it prices MUST describe the same
      // product, index for index — otherwise a client could price a cheap
      // product and store an expensive one (or vice-versa).
      if (!pricingItems[i] || pricingItems[i].product !== orderItems[i].product) {
        throw new Error(
          `Item ${i}: pricingItems.product (${pricingItems[i]?.product}) does not match orderItems.product (${orderItems[i].product})`,
        );
      }

      // ── Workshop: the DB (public.workshop_sessions) is the single source
      // of truth for type / date / time / unit_price / capacity / is_open.
      // Nothing about the price, date or type sent by the client is trusted;
      // the server refills orderItems[i] from the session row. The final
      // atomic capacity claim still happens in confirm-postfinance-payment.
      if (orderItems[i].product === "workshop") {
        const p: any = pricingItems[i] ?? {};
        // Canonical field names are snake_case; camelCase is a transition
        // fallback only.
        const sessionId: string | null =
          p.workshop_session_id ?? p.workshopSessionId ?? orderItems[i].workshop_session_id ?? null;
        const participantsRaw =
          p.workshop_participants ?? p.workshopParticipants ?? orderItems[i].workshop_participants ?? null;
        const frontendType: string | null =
          p.workshop_type ?? p.workshopType ?? null;

        if (!sessionId) throw new Error(`Item ${i}: workshop_session_id is required`);
        const participants = Number(participantsRaw);
        if (!Number.isInteger(participants) || participants < 1) {
          throw new Error(`Item ${i}: workshop participants must be an integer >= 1`);
        }

        const { data: sess, error: sessErr } = await supabase
          .from("workshop_sessions")
          .select("id, workshop_type, workshop_date, workshop_time, unit_price, max_capacity, is_open")
          .eq("id", sessionId)
          .maybeSingle();
        if (sessErr) throw new Error(`Item ${i}: failed to load workshop session: ${sessErr.message}`);
        if (!sess) throw new Error(`Item ${i}: unknown workshop session ${sessionId}`);
        if (!sess.is_open) throw new Error(`Item ${i}: workshop session ${sessionId} is closed`);
        if (participants > sess.max_capacity) {
          throw new Error(`Item ${i}: ${participants} participants exceeds session capacity ${sess.max_capacity}`);
        }
        if (frontendType && frontendType !== sess.workshop_type) {
          throw new Error(`Item ${i}: workshop_type ${frontendType} does not match session ${sessionId} (${sess.workshop_type})`);
        }

        const unitPrice = roundToCents(Number(sess.unit_price));
        orderItems[i].workshop_type = sess.workshop_type;
        orderItems[i].workshop_session_id = sess.id;
        orderItems[i].workshop_date = sess.workshop_date;
        orderItems[i].workshop_time = sess.workshop_time;
        orderItems[i].workshop_participants = participants;
        orderItems[i].workshop_unit_price = unitPrice;
        orderItems[i].total = roundToCents(unitPrice * participants);
        // Sponge chosen by each participant (Vanille / Chocolat), for the
        // Admin Production tab. Kept only if it is exactly one valid choice
        // per participant; anything else is stored as NULL — never guessed,
        // and never blocks the payment.
        const rawChoices = p.workshop_sponge_choices ?? p.workshopSpongeChoices ?? null;
        orderItems[i].workshop_sponge_choices =
          Array.isArray(rawChoices) &&
          rawChoices.length === participants &&
          rawChoices.every((c: unknown) => c === "vanilla" || c === "chocolate")
            ? rawChoices
            : null;
        // F45 — Pochage : couleur de base de chaque participant (ids du
        // catalogue), seulement si une par participant ; sinon NULL.
        const rawColours = p.workshop_base_colors ?? p.workshopBaseColors ?? null;
        orderItems[i].workshop_base_colors =
          sess.workshop_type === "piping" &&
          Array.isArray(rawColours) &&
          rawColours.length === participants &&
          rawColours.every((c: unknown) => isCatalogColourId(c))
            ? rawColours
            : null;
        // Workshop: base = seat price × participants; only influencer codes
        // (F35) discount it, partners keep their cakes-only rule.
        applyPartnerLineFields(i, orderItems[i].product, orderItems[i].total);

        // Non-locking pre-check: if the session is already full, don't send
        // the customer to PostFinance at all. NOT a substitute for the atomic
        // claim in confirm-postfinance-payment.
        const { data: avail } = await supabase.rpc("get_workshop_availability");
        const row = (avail ?? []).find((a: any) => a.id === sess.id);
        if (row && participants > row.remaining_seats) {
          throw new Error(
            `WORKSHOP_SESSION_FULL: ${sessionId} has ${row.remaining_seats} seat(s) left, ${participants} requested`,
          );
        }
        continue;
      }

      // Option Gold (01.12.2026) : les suppléments dorés doivent suivre les
      // couleurs réellement enregistrées (texte doré, cœurs dorés du Heart Bomb).
      if (orderItems[i].product === "bento_cake" || orderItems[i].product === "rectangle_cake") {
        const goldErr = goldExtrasMismatch(pricingItems[i].extras, {
          design: pricingItems[i].design, text_color: orderItems[i].text_color,
          cake_text: orderItems[i].cake_text, decoration_color: orderItems[i].decoration_color,
        });
        if (goldErr) throw new Error(`Pricing rejected for item ${i} (${pricingItems[i]?.product}): ${goldErr}`);
        // Règles de couleurs (10.12.2026) : couleurs en plus payantes, maximum par taille.
        const shagErr = colourExtrasMismatch(pricingItems[i].extras, {
          design: pricingItems[i].design, size: pricingItems[i].size, base_color: orderItems[i].base_color,
          decoration_color: orderItems[i].decoration_color, text_color: orderItems[i].text_color, cake_text: orderItems[i].cake_text,
        });
        if (shagErr) throw new Error(`Pricing rejected for item ${i} (${pricingItems[i]?.product}): ${shagErr}`);
        // Supplément couleur foncée (10.12.2026) : noir ou bordeaux en base ou en décor.
        const darkErr = darkColourMismatch(pricingItems[i].extras, {
          size: pricingItems[i].size, base_color: orderItems[i].base_color, decoration_color: orderItems[i].decoration_color,
        });
        if (darkErr) throw new Error(`Pricing rejected for item ${i} (${pricingItems[i]?.product}): ${darkErr}`);
        // Gender Reveal avec un style de déco (10.12.2026) : une seule fois,
        // jamais sur le design Gender Reveal, et la couleur intérieure est obligatoire.
        const grCount = (pricingItems[i].extras ?? []).filter((e) => e === "gender-reveal").length;
        if (grCount > 1 || (grCount === 1 && pricingItems[i].design === "gender-reveal")) {
          throw new Error(`Pricing rejected for item ${i} (${pricingItems[i]?.product}): Gender Reveal can only be added once`);
        }
        if (grCount === 1 && !String(orderItems[i].inside_color ?? "").trim()) {
          throw new Error(`Pricing rejected for item ${i} (${pricingItems[i]?.product}): Gender Reveal inside colour is required`);
        }
        // Gender Reveal (05.12.2026) : Vanille, Red Velvet, Chocolat (normal ou sans gluten) seulement.
        const grErr = genderRevealFlavourError(pricingItems[i]);
        if (grErr) throw new Error(`Pricing rejected for item ${i} (${pricingItems[i]?.product}): ${grErr}`);
      }
      const result = priceOrderItem(pricingItems[i]);
      if (!result.ok) {
        throw new Error(`Pricing rejected for item ${i} (${pricingItems[i]?.product}): ${result.reason}`);
      }
      orderItems[i].total = result.total;
      applyPartnerLineFields(i, orderItems[i].product, partnerBasePriceFor(orderItems[i].product, result.baseCakePrice));
    }

    // Delivery fee is never trusted from the client — recomputed here from
    // scratch, same principle as product pricing above. The customer's
    // selected Google place id is re-resolved server-side to an address +
    // coordinates + real driving distance, then the tariff grid in
    // _shared/delivery-pricing.ts decides the fee. Any client-sent
    // delivery_fee / delivery_distance_km / coordinates are overwritten.
    //
    // A cart with no physical product (workshops only) can never have a
    // delivery: force it off server-side regardless of what the client sent.
    const hasPhysicalItem = orderItems.some((item) => item.product !== "workshop");
    if (!hasPhysicalItem) {
      order.delivery_method = null;
      order.delivery_address = null;
      order.delivery_zone = null;
      order.delivery_postal_code = null;
      order.delivery_city = null;
      order.delivery_latitude = null;
      order.delivery_longitude = null;
      order.delivery_distance_km = null;
      order.delivery_fee = 0;
      order.pickup_delivery_date = null;
      order.pickup_delivery_slot = null;
      order.pickup_delivery_datetime = null;
    }

    // ── Fulfillment resolution — UNIFIED (correction round 2, Sept 2026) ───
    // BLOCKER fix: order_fulfillments must exist for EVERY physical order,
    // not only when the client sends a multi-date payload. The feature flag
    // (MULTI_DATE_FULFILLMENT_ENABLED, frontend-only) controls whether a
    // customer may pick MORE THAN ONE date — it must never control whether
    // the backend uses the new structure at all. So: whatever shape the
    // client sent, it is first normalised into ONE canonical list,
    // `fulfillmentInputs`, and everything downstream (coverage validation,
    // per-date resolution, legacy-column compatibility, order_fulfillments
    // creation in confirm-postfinance-payment) runs identically regardless
    // of where those entries came from. No second, parallel code path.
    //
    //   * client sent `fulfillments[]` (multi-date UI, flag on)
    //       -> used as-is.
    //   * client sent the legacy single-date fields (every order today)
    //       -> synthesised into ONE fulfillment entry covering every
    //          physical item, built from order.pickup_delivery_date /
    //          order.delivery_method / order.pickup_delivery_slot /
    //          deliveryPlaceId — i.e. exactly the inputs the old single-date
    //          code used to resolve directly. Same validation, same Google
    //          Maps resolution, same result.
    //   * workshop-only order (!hasPhysicalItem)
    //       -> stays empty; no order_fulfillments row is ever created for a
    //          workshop, and none of the fields above are read.
    let fulfillmentInputs: FulfillmentInput[] = [];
    if (hasPhysicalItem) {
      if (Array.isArray(rawFulfillments) && rawFulfillments.length > 0) {
        fulfillmentInputs = rawFulfillments;
      } else {
        const allPhysicalIndexes = orderItems
          .map((it, i) => (it.product !== "workshop" ? i : -1))
          .filter((i) => i >= 0);
        fulfillmentInputs = [{
          date: String(order.pickup_delivery_date ?? ""),
          deliveryMethod: order.delivery_method === "delivery" ? "delivery" : "pickup",
          deliveryPlaceId: deliveryPlaceId ?? null,
          slot: order.pickup_delivery_slot ?? null,
          itemIndexes: allPhysicalIndexes,
        }];
      }
    }

    let resolvedFulfillments: ResolvedFulfillment[] | null = null;
    if (fulfillmentInputs.length > 0) {
      // ── Coverage validation: every physical item claimed by EXACTLY one
      // fulfillment; no workshop item ever referenced. A violation aborts
      // the whole order — never silently drops or double-charges an item.
      // For the synthesised single-entry case this trivially holds (it
      // covers exactly the full physical set) — kept as a real check anyway,
      // not special-cased away, so both origins are verified the same way.
      const physicalIndexes = new Set(
        orderItems.map((it, i) => (it.product !== "workshop" ? i : -1)).filter((i) => i >= 0),
      );
      const covered = new Set<number>();
      for (const f of fulfillmentInputs) {
        for (const idx of (Array.isArray(f.itemIndexes) ? f.itemIndexes : [])) {
          if (!physicalIndexes.has(idx)) {
            throw new Error(`Fulfillment for ${f.date} references item index ${idx}, which is not a physical item.`);
          }
          if (covered.has(idx)) {
            throw new Error(`Item index ${idx} is claimed by more than one fulfillment.`);
          }
          covered.add(idx);
        }
      }
      if (covered.size !== physicalIndexes.size) {
        throw new Error(
          `${physicalIndexes.size - covered.size} physical item(s) are not covered by any fulfillment.`,
        );
      }

      // ── Resolve each date (lead-time rule + Google Maps distance/tariff
      // for a real delivery) — one shared function, whatever the origin. ──
      resolvedFulfillments = [];
      for (const f of fulfillmentInputs) {
        // Surcharge base for THIS date only — candles are a decorative
        // add-on, not a food product subject to the near-date surcharge
        // (they're excluded here the same way workshops are excluded
        // globally), even though they're still correctly claimed by this
        // fulfillment for delivery/pickup purposes.
        const groupExpressEligibleTotal = f.itemIndexes.reduce(
          (sum, idx) => (orderItems[idx].product === "candles" ? sum : sum + (orderItems[idx].total ?? 0)),
          0,
        );
        // Articles de Noël : retrait / livraison au plus tard le 24.12.
        if (f.date > CHRISTMAS_LAST_DATE && f.itemIndexes.some((idx) => isChristmasItem(orderItems[idx]))) {
          throw new Error(`CHRISTMAS_DATE: fulfillment ${f.date} — Christmas cakes and logs are available until ${CHRISTMAS_LAST_DATE}.`);
        }
        // Bougies chiffres épuisées (03.12.2026, Mel) pour une commande de ce mois-ci.
        const soldOutDigits = [...new Set(f.itemIndexes.flatMap((idx) => soldOutNumberDigits(orderItems[idx].candles, f.date)))];
        if (soldOutDigits.length > 0) {
          throw new Error(`NUMBER_CANDLE_SOLD_OUT: number candle ${soldOutDigits.join(", ")} sold out for ${f.date}.`);
        }
        resolvedFulfillments.push(await resolveOneFulfillment(f, groupExpressEligibleTotal));
      }

      // ── Legacy single-column compatibility (never remove an old column) ─
      if (resolvedFulfillments.length === 1) {
        // Exactly one physical date — always true today (single-date UI) —
        // fill the legacy singular columns exactly as the pre-fulfillment
        // code did, so every downstream reader (emails, invoice, Make)
        // keeps working completely unchanged. pickup_delivery_datetime is
        // left as whatever the client sent (display-only compat field,
        // never recomputed server-side, exactly as before).
        const only = resolvedFulfillments[0];
        order.pickup_delivery_date = only.date;
        order.pickup_delivery_slot = only.slot;
        order.delivery_method = only.deliveryMethod;
        order.delivery_address = only.deliveryAddress;
        order.delivery_postal_code = only.deliveryPostalCode;
        order.delivery_city = only.deliveryCity;
        order.delivery_latitude = only.deliveryLatitude;
        order.delivery_longitude = only.deliveryLongitude;
        order.delivery_distance_km = only.deliveryDistanceKm;
        order.delivery_zone = only.deliveryZone;
        order.delivery_fee = only.deliveryFee;
      } else {
        // 2+ distinct dates (only reachable once the frontend flag is on
        // AND the client actually sends fulfillments[]) → the legacy
        // single-value columns become genuinely ambiguous. Per explicit
        // instruction: NULL them out rather than pick one arbitrarily —
        // order_fulfillments becomes the reliable source. delivery_fee is
        // the one exception: it stays a single meaningful number, the SUM
        // of every fulfillment's fee.
        order.pickup_delivery_date = null;
        order.pickup_delivery_slot = null;
        order.pickup_delivery_datetime = null;
        order.delivery_method = null;
        order.delivery_address = null;
        order.delivery_postal_code = null;
        order.delivery_city = null;
        order.delivery_latitude = null;
        order.delivery_longitude = null;
        order.delivery_distance_km = null;
        order.delivery_zone = null;
        order.delivery_fee = roundToCents(resolvedFulfillments.reduce((s, f) => s + f.deliveryFee, 0));
      }

      // Tag each covered order_item with which resolved fulfillment it
      // belongs to. `_fulfillmentIndex` is NOT in ORDER_ITEM_PAYLOAD_FIELDS —
      // it can never reach the order_items table; it only routes items to
      // the right order_fulfillments row inside confirm-postfinance-payment,
      // then is discarded. A workshop item is never tagged (it was never in
      // physicalIndexes / any fulfillment's itemIndexes), so its
      // fulfillment_id always resolves to null downstream.
      resolvedFulfillments.forEach((f, fIdx) => {
        f.itemIndexes.forEach((itemIdx) => {
          (orderItems[itemIdx] as Record<string, unknown>)._fulfillmentIndex = fIdx;
        });
      });
    }

    // ─── Idempotency: the "CREATING" pending_payments placeholder ───────────
    // Placed AFTER every slow, side-effect-free step (item repricing, workshop
    // session loads, Google Maps distance, the J+2 date guard) and JUST BEFORE
    // the first stateful step (welcome claim). Two concurrent calls for the
    // same orderId can therefore compute in parallel, but the UNIQUE
    // pending_payments.order_id makes exactly ONE win this INSERT and reach any
    // reservation or PostFinance transaction; the loser is routed through
    // handleRetry(). The 90s CREATING lease is now only a safety net — the
    // window between this INSERT and POST /payment/transactions is a few fast
    // operations, never a slow Google Maps call.
    const { data: existingPending } = await supabase
      .from("pending_payments")
      .select("postfinance_transaction_id, payload, created_at, payment_reference")
      .eq("order_id", orderId)
      .maybeSingle();
    if (existingPending) {
      return await handleRetry(cors, supabase, credentials, orderId, existingPending, orderLang);
    }

    const { error: placeholderError } = await supabase.from("pending_payments").insert({
      order_id: orderId,
      postfinance_transaction_id: "CREATING",
      // Priced items + resolved delivery. The FINAL payload (welcome / reward /
      // express / total) overwrites this a few lines down, before the
      // transaction is created or used. `fulfillments` is undefined on the
      // legacy single-date path (100% of orders today) — confirm-postfinance-
      // payment treats an absent/empty array as "create nothing extra",
      // exactly like before this field existed.
      payload: { order, orderItems, fulfillments: resolvedFulfillments ?? undefined },
    });
    if (placeholderError) {
      if ((placeholderError as { code?: string }).code === "23505") {
        const { data: raced } = await supabase
          .from("pending_payments")
          .select("postfinance_transaction_id, payload, created_at, payment_reference")
          .eq("order_id", orderId)
          .maybeSingle();
        if (raced) return await handleRetry(cors, supabase, credentials, orderId, raced, orderLang);
      }
      throw new Error(`Failed to stage pending payment: ${placeholderError.message}`);
    }
    placeholderCreated = true;
    cleanupSupabase = supabase;
    cleanupOrderId = orderId;

    // Welcome voucher (-10% on products only, never on delivery). Reserved
    // atomically via claim_welcome_discount() so two simultaneous checkouts
    // for the same account can never both win it — see that function for
    // the exact eligibility + concurrency rules (it also accounts for
    // pending_payments, not just orders, when deciding a reservation is
    // truly abandoned). Reserving here does NOT mark the voucher
    // permanently used: that only happens in manage-order once the order is
    // actually captured. If anything below fails before the customer
    // reaches the PostFinance payment page, the reservation is released
    // immediately (see the inner catch below) rather than sitting blocked
    // for the 30-minute abandonment window.
    // Partner discount and welcome discount must never stack (never -20%).
    // A valid, active partner referral takes priority for the whole order:
    // the welcome-discount RPC is never even called, so the voucher is
    // never reserved/consumed by this order and stays fully available for a
    // future one — not merely "not applied on top", genuinely untouched.
    // Exception (2026-10-03): a commission-only partner (0 % discount) gives
    // the customer nothing, so the welcome discount applies as usual — see
    // partnerGivesDiscount.
    let welcomeDiscountClaimed = false;
    if (!partnerGivesDiscount(partner) && useWelcomeDiscount && authenticatedUser?.email_confirmed_at) {
      const { data: claimed, error: claimError } = await supabase.rpc("claim_welcome_discount", {
        p_customer_id: authenticatedUser.id,
        p_order_id: orderId,
      });
      if (claimError) {
        console.error("claim_welcome_discount error (proceeding at full price):", claimError);
      } else if (claimed) {
        welcomeDiscountClaimed = true;
        cleanupSupabase = supabase;
        cleanupOrderId = orderId;
        cleanupCustomerId = authenticatedUser.id;
        welcomeReservationOutstanding = true;
      }
    }

    const productsSubtotal = orderItems.reduce((sum, item) => sum + item.total, 0);

    // ── Partner discount/commission — order-level totals ──────────────────
    // Always the SUM of the already-rounded per-item amounts set above
    // (never an independent rounding of the aggregate base), so order-level
    // and item-level numbers can never disagree. All zero when `partner` is
    // null — every order without a valid, active referral.
    const partnerDiscountAmount = roundToCents(
      orderItems.reduce((sum, item) => sum + (item.partner_discount_amount ?? 0), 0),
    );
    const partnerCommissionAmount = roundToCents(
      orderItems.reduce((sum, item) => sum + (item.partner_commission_amount ?? 0), 0),
    );
    const partnerDiscountBaseTotal = roundToCents(
      orderItems.reduce((sum, item) => sum + (item.partner_discount_base ?? 0), 0),
    );
    // Same as the discount base for a partner with a discount; for a
    // commission-only partner (0 %) the discount base is 0, the commission
    // base is not.
    const partnerCommissionBaseTotal = roundToCents(
      orderItems.reduce((sum, item) => sum + (item.partner_commission_base ?? 0), 0),
    );

    if (partner) {
      order.partner_id = partner.id;
      order.partner_name = partner.name;
      order.partner_slug = partner.slug;
      order.partner_discount_rate = partner.discountRate;
      order.partner_discount_base = partnerDiscountBaseTotal;
      order.partner_discount_amount = partnerDiscountAmount;
      order.partner_commission_rate = partner.commissionRate;
      order.partner_commission_base = partnerCommissionBaseTotal;
      order.partner_commission_amount = partnerCommissionAmount;
      // "pending" = commission owed, not yet paid out. "none" = a partner
      // was resolved but the eligible base was 0 (e.g. workshop-only cart).
      // Paying commission out (and any cancellation/refund adjustment) is
      // explicitly a later step; partner_commission_paid_at is never
      // touched here. The column's CHECK constraint only allows
      // none/pending/paid/cancelled — never null — so every branch below
      // sets an explicit string.
      order.partner_commission_status = partnerCommissionAmount > 0 ? "pending" : "none";
    } else {
      order.partner_id = null;
      order.partner_name = null;
      order.partner_slug = null;
      order.partner_discount_rate = null;
      order.partner_discount_base = 0;
      order.partner_discount_amount = 0;
      order.partner_commission_rate = null;
      order.partner_commission_base = 0;
      order.partner_commission_amount = 0;
      order.partner_commission_status = "none";
    }

    // Selects the single order_item the -10% applies to: candles ("product"
    // === "candles") are entirely excluded from consideration whenever at
    // least one non-candle product is in the cart. Among the remaining pool,
    // the item with the lowest VOUCHER BASE price wins (fixed per product
    // type/size — see WELCOME_VOUCHER_SIZE_BASE / _DOT_CAKES_PACK_BASE
    // above — never the real sale price, which includes decorations/extras/
    // supplements). A candles-only cart is the one exception that keeps
    // using the real line total, exactly as before.
    const nonCandleItems = orderItems.filter((item) => item.product !== "candles");
    const isCandlesOnlyCart = nonCandleItems.length === 0;

    let discountedItem: OrderItemRow | null = null;
    let discountedBase = 0;
    if (welcomeDiscountClaimed) {
      orderItems.forEach((item) => {
        if (item.product === "workshop") return; // workshops never carry the welcome discount
        if (!isCandlesOnlyCart && item.product === "candles") return;
        // item.total is never used to determine or validate the base for a
        // non-candle item — the base comes only from the closed-set
        // product/size lookup in getWelcomeVoucherBase(). The candles-only
        // fallback below is the sole, pre-existing exception.
        const base = isCandlesOnlyCart ? item.total : getWelcomeVoucherBase(item);
        if (base === null) return; // unrecognised product/size — never selected
        if (discountedItem === null || base < discountedBase) {
          discountedItem = item;
          discountedBase = base;
        }
      });
    }

    // The reservation was taken (welcomeDiscountClaimed) but no eligible
    // item resolved a base — most likely a stale cart still carrying a
    // pre-migration value (e.g. the old generic "dot-cakes" size), or every
    // item in the cart being candles-adjacent in some unrecognised way.
    // Continuing here with discountAmount = 0 would silently leave
    // welcome_discount_reserved_order_id pointing at this order forever:
    // once the order exists (which it will, moments from now), the 30-
    // minute abandonment check in claim_welcome_discount can never treat it
    // as abandoned again, so the voucher would never become reclaimable.
    // Release immediately and proceed at full price instead — consistent
    // with how a claim_welcome_discount RPC error above is already handled
    // (log and continue, never block the checkout over the voucher alone).
    if (welcomeDiscountClaimed && discountedItem === null) {
      console.error(`Welcome discount claimed for order ${orderId} but no eligible item resolved a base — releasing and proceeding at full price.`);
      if (authenticatedUser) {
        await releaseWelcomeDiscountReservation(supabase, authenticatedUser.id, orderId);
      }
      welcomeDiscountClaimed = false;
      welcomeReservationOutstanding = false;
    }

    const discountAmount = discountedItem ? roundToCents(discountedBase * WELCOME_DISCOUNT_RATE) : 0;
    order.welcome_discount_amount = discountAmount;

    // ── Reward balance spent on this order (reservation flow) ───────────
    // Deployed signature:
    //   reserve_reward(p_customer_id uuid, p_order_id uuid,
    //                  p_requested_amount numeric, p_max_amount numeric)
    //     RETURNS numeric  -- the amount ACTUALLY reserved
    // reserve_reward() itself caps by requested amount, p_max_amount and the
    // real available balance, so no manual profiles.reward_balance read is
    // needed. finalize_reward_for_order() consumes that reservation on
    // capture; release_reward_reservation(p_order_id) gives it back on any
    // failure before the payment page.
    //
    // Workshops are excluded from the eligible base ONLY when there is a
    // physical item to protect (cake-only / mixed) — reward must never touch
    // a workshop line there, so order_items.total for that workshop line
    // stays the exact, untouched amount mixed-cart refund isolation depends
    // on (see [[pricing-composition]]). A workshop-ONLY order has no
    // physical portion to protect, so the cagnotte rule the customer sees
    // everywhere else (spend it against whatever you're buying) applies to
    // it too — this is the fix for the "cagnotte does nothing on a
    // workshop-only order" bug. Mixed carts are 100% unchanged.
    const requestedReward = Number(rewardAmountToUse ?? 0);
    if (!Number.isFinite(requestedReward) || requestedReward < 0) {
      throw new Error("Invalid rewardAmountToUse");
    }

    const rewardEligibleSubtotal = hasPhysicalItem
      ? orderItems.filter((item) => item.product !== "workshop").reduce((sum, item) => sum + item.total, 0)
      : orderItems.reduce((sum, item) => sum + item.total, 0);
    // discountAmount (welcome) and partnerDiscountAmount are mutually
    // exclusive — at most one is ever non-zero for a given order — but both
    // terms are subtracted unconditionally here so reward can never be
    // reserved against an amount the customer won't actually owe, whichever
    // discount (if any) applies.
    const maxReward = roundToCents(Math.max(0, rewardEligibleSubtotal - discountAmount - partnerDiscountAmount));

    let reservedReward = 0;
    let rewardReserved = false;
    if (authenticatedUser && requestedReward >= 1 && maxReward > 0) {
      const { data, error: reserveError } = await supabase.rpc("reserve_reward", {
        p_customer_id: authenticatedUser.id,
        p_order_id: orderId,
        p_requested_amount: roundToCents(requestedReward),
        p_max_amount: maxReward,
      });
      // Keep the current behaviour: a failed reward reservation rejects the
      // checkout — it is never silently downgraded to "proceed without reward".
      if (reserveError) {
        throw new Error(`Reward reservation failed: ${reserveError.message}`);
      }
      reservedReward = roundToCents(Number(data ?? 0));
      rewardReserved = reservedReward > 0;
      if (rewardReserved) {
        cleanupSupabase = supabase;
        cleanupOrderId = orderId;
        rewardReservationOutstanding = true;
      }
    }
    order.reward_amount_used = reservedReward;

    // ── Near-date surcharge (tiered: +20% J+2/J+3, +15% J+4/J+5) ─────────
    // Server-authoritative: decided ONLY from the Europe/Zurich date vs the
    // relevant pickup/delivery date(s). Base = physical FOOD products only
    // (workshops, candles and delivery fees are all excluded — candles are
    // a decorative add-on, not a food product, even though they're still a
    // physical item that needs a fulfillment). Never trusts a client
    // rate / amount / total.
    //
    // Multi-fulfillment: each date is evaluated against its OWN items' total
    // AND its own rate (already computed per-fulfillment in
    // resolveOneFulfillment above) — a J+2 date and a J+9 date in the same
    // order must never share one rate, so the surcharge is the SUM of each
    // fulfillment's own amount, never derived from a single order-level date.
    const expressSurcharge = resolvedFulfillments
      ? roundToCents(resolvedFulfillments.reduce((sum, f) => sum + f.expressSurcharge, 0))
      : (() => {
          const expressEligibleBase = orderItems
            .filter((item) => item.product !== "workshop" && item.product !== "candles")
            .reduce((sum, item) => sum + item.total, 0);
          return roundToCents(expressEligibleBase * expressSurchargeRate(order.pickup_delivery_date));
        })();
    order.express_surcharge_amount = expressSurcharge;

    const lineItems = orderItems.map((item, i) => {
      const isWorkshop = item.product === "workshop";
      const participants = Number(item.workshop_participants) || 0;
      const name = isWorkshop
        ? `${workshopTitle(item.workshop_type as WorkshopType, orderLang)} — ${formatWorkshopDate(item.workshop_date)} · ${item.workshop_time ?? ""}`.trim()
        : ([item.size, item.shape].filter(Boolean).join(" ") || `Item ${i + 1}`);
      const description = isWorkshop
        ? `${participants} ${orderLang === "fr" ? "participant(s)" : "participant(s)"} × CHF ${item.workshop_unit_price}`
        : [
            item.flavors?.length ? item.flavors.join(", ") : null,
            item.design,
            item.extras?.length ? `Extras: ${item.extras.join(", ")}` : null,
          ].filter(Boolean).join(" • ");

      // 2026-09-14 CRITICAL FIX: PostFinance/Wallee's LineItemCreate.
      // amountIncludingTax is the line's ALREADY-COMPUTED TOTAL charge, not
      // a per-unit price — the API never multiplies it by `quantity` itself
      // (quantity is purely informational, shown on the receipt; the only
      // per-unit figure PostFinance exposes is unitPriceIncludingTax, a
      // CALCULATED, read-only field on its side — see
      // https://app-wallee.com/en/doc/api/model/line-item and the
      // LineItemCreate model, which has no settable unit-price field at
      // all). The previous code sent quantity: participants with
      // amountIncludingTax: workshop_unit_price (e.g. quantity 2,
      // amountIncludingTax 85) believing PostFinance would charge 2 × 85 —
      // it instead charged exactly 85, silently under-billing every
      // multi-participant workshop booking. quantity stays = participants
      // (correct, informational, matches the "2 participant(s) × CHF 85"
      // description below) but amountIncludingTax must be the full line
      // total. Non-workshop line: quantity 1, so amountIncludingTax was
      // already correct (a line total with quantity 1 is trivially its own
      // total) — the welcome discount is subtracted directly from the one
      // discounted line (no invented discount line type — none is
      // confirmed in PostFinance/Wallee docs). The partner discount is
      // subtracted the same way, per eligible line (item.partner_discount_
      // amount, 0 for every ineligible line) — welcome and a partner
      // DISCOUNT are mutually exclusive for the whole order (see
      // welcomeDiscountClaimed above; a commission-only partner has
      // partner_discount_amount 0 everywhere), so at most one of the two
      // subtractions is ever non-zero for any given item; adding both terms
      // unconditionally is safe.
      const quantity = isWorkshop ? participants : 1;
      // F35: a workshop line can carry an influencer-code discount too.
      const lineAmount = isWorkshop
        ? roundToCents(Number(item.workshop_unit_price) * participants - (item.partner_discount_amount ?? 0))
        : roundToCents(
            item.total
            - (item === discountedItem ? discountAmount : 0)
            - (item.partner_discount_amount ?? 0),
          );

      return {
        uniqueId: `item-${i}`,
        name,
        quantity,
        amountIncludingTax: lineAmount,
        type: "PRODUCT",
        attributes: description ? { description: { label: "Details", value: description } } : undefined,
      };
    });

    // Reward can only reduce a workshop line when there is NO physical item
    // in the order (workshop-only) — a mixed order keeps the exact previous
    // rule (workshop lines always skipped) so order_items.total for its
    // workshop line(s) is never touched, preserving refund isolation.
    // Allocate reservedReward across the eligible lines in order; the
    // running remainder must land exactly on 0 or the whole transaction is
    // rejected (and the reservation released) — never let the PostFinance
    // total and orders.total_amount diverge. order_items.total itself is
    // NEVER modified here (unchanged from before) — only the ephemeral
    // PostFinance line (`line.amountIncludingTax`) and the new, purely
    // informational orderItems[i].reward_amount_used (persisted later for
    // workshop-cancellation refund math, read by claim_workshop_
    // reservations_batch — see the companion migrations).
    if (reservedReward > 0) {
      let rewardRemaining = reservedReward;
      for (let i = 0; i < lineItems.length && rewardRemaining > 0; i++) {
        if (hasPhysicalItem && orderItems[i].product === "workshop") continue;
        const line = lineItems[i];
        // amountIncludingTax is ALWAYS the line's own full total already
        // (see the 2026-09-14 fix above) — never re-multiply or re-divide
        // by quantity here, that was the exact same under-charge bug for
        // a multi-participant workshop line's reward deduction.
        const lineTotal = line.amountIncludingTax;
        const deduct = roundToCents(Math.min(rewardRemaining, lineTotal));
        line.amountIncludingTax = roundToCents(line.amountIncludingTax - deduct);
        orderItems[i].reward_amount_used = deduct;
        rewardRemaining = roundToCents(rewardRemaining - deduct);
      }
      if (roundToCents(rewardRemaining) !== 0) {
        await releaseRewardIfOutstanding();
        await releaseWelcomeIfOutstanding();
        await releaseGiftIfOutstanding();
        throw new Error(
          `Reward allocation left ${rewardRemaining} unallocated — refusing to create a PostFinance transaction that would diverge from orders.total_amount.`,
        );
      }
    }

    // Express surcharge is its own readable line — reward is already
    // allocated (loop above) and can never touch it, and it is added BEFORE
    // the delivery line so the delivery fee never receives it. No percentage
    // in the label: a multi-date order can legitimately blend the 20% and
    // 15% tiers into one aggregate amount, so stating a single rate here
    // would be wrong for that case (the exact CHF amount is always shown).
    if (expressSurcharge > 0) {
      lineItems.push({
        uniqueId: "express-surcharge",
        name: orderLang === "fr" ? "Supplément express" : "Express surcharge",
        quantity: 1,
        amountIncludingTax: expressSurcharge,
        type: "FEE",
      });
    }

    // The single authoritative "how much delivery to charge" number.
    // Deliberately NOT re-derived from order.delivery_method /
    // order.delivery_fee here: for a 2+-fulfillment order those legacy
    // columns are NULLed above (ambiguous — see the compatibility block),
    // which would otherwise make this condition always false and silently
    // drop the delivery charge entirely. resolvedFulfillments (server-
    // computed, never the legacy columns) stays authoritative regardless of
    // how many fulfillments there are or whether the legacy columns were
    // collapsed/NULLed.
    const deliveryFeeTotal = resolvedFulfillments
      ? roundToCents(resolvedFulfillments.reduce((sum, f) => sum + f.deliveryFee, 0))
      : (order.delivery_method === "delivery" ? (order.delivery_fee ?? 0) : 0);

    if (deliveryFeeTotal > 0) {
      lineItems.push({
        uniqueId: "delivery-fee",
        name: "Delivery Fee",
        quantity: 1,
        amountIncludingTax: deliveryFeeTotal,
        type: "SHIPPING",
      });
    }

    // ── F38 — gift voucher, applied LAST ──────────────────────────────────
    // After the welcome / partner discount and the cagnotte, express
    // surcharge and delivery included: the voucher pays whatever the order
    // still costs, up to its balance. reserve_gift_card() locks the voucher,
    // checks it and takes the amount off its balance at once. Allocated over
    // the PostFinance lines with workshop lines LAST (their cash share stays
    // exact for seat-cancellation refunds); order_items.total is never touched.
    let giftAmount = 0;
    order.gift_card_amount = 0;
    order.gift_card_code = null;
    for (const it of orderItems) it.gift_card_amount = 0;
    if (giftCardCode) {
      const beforeGift = roundToCents(
        productsSubtotal - discountAmount - partnerDiscountAmount - reservedReward + expressSurcharge + deliveryFeeTotal,
      );
      // F40 — a workshop voucher only pays the workshop lines: what they
      // still cost on the PostFinance lines (after cagnotte / promo code).
      const workshopMax = roundToCents(lineItems.reduce(
        (sum, line, i) => sum + (orderItems[i]?.product === "workshop" ? line.amountIncludingTax : 0), 0));
      const { data: giftData, error: giftError } = await supabase.rpc("reserve_gift_card", {
        p_code: giftCardCode,
        p_order_id: orderId,
        p_max_amount: Math.max(0, beforeGift),
        p_workshop_max: Math.max(0, workshopMax),
      });
      if (giftError) {
        const reason = String(giftError.message ?? "");
        throw new GiftCardError(reason.startsWith("gift_card_") ? reason : "gift_card_unknown");
      }
      giftAmount = roundToCents(Number((giftData as { amount?: number })?.amount ?? 0));
      if (giftAmount > 0) {
        cleanupSupabase = supabase;
        cleanupOrderId = orderId;
        giftReservationOutstanding = true;
        order.gift_card_amount = giftAmount;
        order.gift_card_code = String((giftData as { code?: string })?.code ?? giftCardCode);
        const workshopVoucher = (giftData as { kind?: string })?.kind === "workshop";
        const byWorkshopLast = lineItems.map((line, i) => ({ line, i }))
          .filter(({ i }) => !workshopVoucher || orderItems[i]?.product === "workshop")
          .sort((a, b) => Number(orderItems[a.i]?.product === "workshop") - Number(orderItems[b.i]?.product === "workshop"));
        let giftRemaining = giftAmount;
        for (const { line, i } of byWorkshopLast) {
          if (giftRemaining <= 0) break;
          const deduct = roundToCents(Math.min(giftRemaining, line.amountIncludingTax));
          if (deduct <= 0) continue;
          line.amountIncludingTax = roundToCents(line.amountIncludingTax - deduct);
          if (orderItems[i]) orderItems[i].gift_card_amount = deduct;
          giftRemaining = roundToCents(giftRemaining - deduct);
        }
        if (roundToCents(giftRemaining) !== 0) {
          await releaseGiftIfOutstanding();
          await releaseRewardIfOutstanding();
          await releaseWelcomeIfOutstanding();
          throw new Error(`Gift card allocation left ${giftRemaining} unallocated — refusing to create a PostFinance transaction.`);
        }
        // A line brought to 0 is dropped (PostFinance needs no empty line).
        for (let k = lineItems.length - 1; k >= 0; k--) {
          if (lineItems[k].amountIncludingTax === 0 && lineItems.length > 1) lineItems.splice(k, 1);
        }
      }
    }

    // The frontend-sent total_amount is never trusted either — recomputed
    // here from the same real numbers PostFinance is actually charging.
    // orderItems[].total, deliveryFeeTotal and expressSurcharge are all
    // server-computed above, not client values.
    order.total_amount = roundToCents(
      productsSubtotal - discountAmount - partnerDiscountAmount - reservedReward + expressSurcharge + deliveryFeeTotal - giftAmount,
    );

    // The welcome discount + reward are both capped so this can never go
    // negative; a negative total means a bug upstream — refuse rather than
    // create a broken transaction.
    if (order.total_amount < 0) {
      throw new Error(
        `Computed total is negative (CHF ${order.total_amount}) — refusing to create a payment.`,
      );
    }

    // 2026-09-14: guard added after a production under-charge (a
    // multi-participant workshop line was sent to PostFinance at its unit
    // price instead of its total — see the lineItems fix above). This is
    // the last line of defense: independently of WHY lineItems and
    // order.total_amount might ever diverge again, NEVER create a
    // transaction that would charge the customer anything other than the
    // server's own authoritative total. amountIncludingTax is always a
    // line's full total (never multiplied by quantity — see above), so a
    // plain sum is the true amount PostFinance would actually charge.
    const lineItemsTotal = roundToCents(
      lineItems.reduce((sum, line) => sum + line.amountIncludingTax, 0),
    );
    if (lineItemsTotal !== order.total_amount) {
      await releaseRewardIfOutstanding();
      await releaseWelcomeIfOutstanding();
      await releaseGiftIfOutstanding();
      throw new Error(
        `Line items total (CHF ${lineItemsTotal}) does not match the server total (CHF ${order.total_amount}) — refusing to create a PostFinance transaction that could under- or over-charge the customer.`,
      );
    }

    // Fulfilment type — derived from the (already priced) items, carried on the
    // payload so confirm-postfinance-payment / the webhook persist it verbatim.
    //   cake_only     : no workshop line
    //   workshop_only : only workshop lines  -> auto-confirmed, no admin step
    //   mixed         : workshop + physical  -> workshop auto-confirms, physical
    //                   part waits for the admin
    {
      const anyWorkshop = orderItems.some((it) => it.product === "workshop");
      const anyPhysical = orderItems.some((it) => it.product !== "workshop");
      order.fulfillment_type = anyWorkshop
        ? (anyPhysical ? "mixed" : "workshop_only")
        : "cake_only";
    }

    // ─── Persist the FINAL authoritative payload BEFORE using the transaction
    // confirm-postfinance-payment and the webhook read THIS payload to create
    // the order, so it must already carry the final welcome discount, reward,
    // express surcharge, delivery fee and total_amount. Done for BOTH the
    // reward-only and the normal path.
    const { data: payloadRows, error: payloadError } = await supabase
      .from("pending_payments")
      .update({ payload: { order, orderItems, fulfillments: resolvedFulfillments ?? undefined } })
      .eq("order_id", orderId)
      .select("order_id");
    if (payloadError) {
      throw new Error(`Failed to persist final payment payload: ${payloadError.message}`);
    }
    if (!Array.isArray(payloadRows) || payloadRows.length !== 1) {
      // The placeholder vanished (or was never inserted) — never proceed to a
      // PostFinance transaction whose payload confirm-postfinance-payment
      // cannot read.
      throw new Error(`Final payload UPDATE touched ${payloadRows?.length ?? 0} pending_payments rows for ${orderId} — aborting.`);
    }

    // ─── Reward-only checkout — total fully covered by the cagnotte ───────
    // No real PostFinance transaction. Stage the sentinel id on
    // pending_payments and hand the customer straight to /payment-success;
    // confirm-postfinance-payment treats REWARD_ONLY as "authorised" (via the
    // _shared/postfinance.ts shim) and finalises the order as usual. The
    // welcome + reward reservations MUST survive — they are consumed at
    // capture, exactly like a paid order.
    if (order.total_amount === 0) {
      const { data: roRows, error: rewardOnlyError } = await supabase
        .from("pending_payments")
        .update({ postfinance_transaction_id: REWARD_ONLY_TRANSACTION_ID })
        .eq("order_id", orderId)
        .select("order_id");
      if (rewardOnlyError) {
        throw new Error(`Failed to stage reward-only payment: ${rewardOnlyError.message}`);
      }
      if (!Array.isArray(roRows) || roRows.length !== 1) {
        throw new Error(`Reward-only UPDATE touched ${roRows?.length ?? 0} pending_payments rows for ${orderId} — aborting.`);
      }

      // Nothing to POST — but flip postAttempted so the global catch never
      // releases the reservations or deletes the (now REWARD_ONLY) placeholder.
      postAttempted = true;

      await recordPaymentAttempt(supabase, {
        orderId, transactionId: REWARD_ONLY_TRANSACTION_ID, status: "payment_page_created",
        amount: 0, lang: order.lang,
      });

      return jsonResponse(cors, {
        transactionId: REWARD_ONLY_TRANSACTION_ID,
        paymentPageUrl: `${SITE_BASE_URL}/payment-success?order_id=${orderId}`,
        rewardAmountUsed: reservedReward,
        rewardOnly: true,
      }, 200);
    }

    // ─── Human-readable payment reference (PAY-YYMMDDNN) ──────────────────
    // 2026-09-15: reserved ONLY here — past the reward-only early-return
    // above — so a $0 cagnotte-only checkout (no real PostFinance
    // transaction, ever) never consumes one. reserve_payment_reference() is
    // idempotent (row-locks the pending_payments row, reuses
    // payment_reference if already set) so it can never mint a second
    // reference for this orderId, even under a race — see the migration for
    // the full guarantee. Never mints/uses/touches order_number (ORD-...)
    // in any way. Non-fatal by design (same posture as the welcome-discount
    // claim above): a real payment must never be blocked by a
    // tracking-reference failure.
    //
    // 2026-09-16: this IS now sent as merchantReference below (previously
    // always orderId, a raw UUID — unreadable in the PostFinance Checkout
    // back office for accounting/reconciliation). Falls back to orderId only
    // if the RPC above failed — merchantReference must never be empty/null.
    // The fallback is exactly why every resume/search path (handleRetry,
    // handleCartMismatch, reconcile-stale-reward-reservations, the webhook's
    // orphan-transaction lookup) searches by BOTH candidates
    // ([payment_reference, orderId], see referenceCandidates in
    // _shared/postfinance-transactions.ts) — never assume which one a given
    // transaction actually got. merchantReference itself can NEVER be
    // changed again once set here (PostFinance locks it as soon as the
    // transaction leaves the "Pending" state, which happens automatically,
    // before the customer even reaches the payment page) — so every
    // transaction created before this change permanently keeps the UUID,
    // forever, and the dual-candidate search exists specifically so that
    // never breaks.
    let paymentReference: string | null = null;
    try {
      const { data: refData, error: refError } = await supabase.rpc(
        "reserve_payment_reference", { p_order_id: orderId },
      );
      if (refError) {
        console.error("reserve_payment_reference RPC error (proceeding without a payment reference):", refError);
      } else {
        paymentReference = (refData as string) ?? null;
      }
    } catch (refErr) {
      console.error("reserve_payment_reference threw (proceeding without a payment reference):", refErr);
    }

    const transactionCreate = {
      currency: "CHF",
      language: order.lang === "en" ? "en-US" : "fr-CH",
      customerEmailAddress: order.email,
      merchantReference: paymentReference ?? orderId,
      successUrl: `${SITE_BASE_URL}/payment-success?order_id=${orderId}`,
      // order_id lets Checkout reconcile a failed PostFinance attempt and
      // release the reservations tied to it.
      failedUrl: `${SITE_BASE_URL}/checkout?payment=failed&order_id=${encodeURIComponent(orderId)}`,
      // 2026-09-15: deferred capture restored (pre-04a6199 model). The
      // transaction is only AUTHORIZED here — the funds are blocked/reserved
      // on the customer's payment method, never captured. confirm-postfinance-
      // payment creates the order as soon as the authorization succeeds
      // (payment_status stays 'pending'); manage-order's Accept action is what
      // actually captures the money (POST .../complete-online), Refuse voids
      // the authorization instead (POST .../void-online) — see manage-order/
      // index.ts. Applies uniformly to cake_only, workshop_only and mixed
      // orders alike (Accept/Refuse is a single whole-order decision).
      completionBehavior: "COMPLETE_DEFERRED",
      lineItems,
      // Same PAY-YYMMDDNN reference as merchantReference above, also set here
      // (invoiceMerchantReference identifies the INVOICE, a distinct
      // PostFinance concept, separate from the transaction's own
      // merchantReference) — NOT a substitute for ORD-YYMMDDNN (the final
      // order number, assigned later, never sent to PostFinance at all).
      // Omitted entirely if reservation failed above, rather than sending an
      // empty/null reference.
      ...(paymentReference ? { invoiceMerchantReference: paymentReference } : {}),
      metaData: {
        order_id: orderId,
        customer_name: `${order.first_name} ${order.last_name}`,
        customer_phone: order.phone,
        delivery_option: order.delivery_method || "none",
        delivery_address: order.delivery_address || "",
        ...(paymentReference ? { payment_reference: paymentReference } : {}),
      },
    };

    // ─── Create the PostFinance transaction ──────────────────────────────
    let transaction: { id: number };
    try {
      postAttempted = true;
      transaction = await pfFetch(
        credentials, "/payment/transactions", "POST", transactionCreate,
      ) as { id: number };
    } catch (createErr) {
      // AMBIGUOUS: the POST may still have reached PostFinance. Do NOT release
      // the reservations and do NOT delete the CREATING placeholder — a retry
      // on the same orderId runs the mandatory merchantReference search.
      await recordPaymentAttempt(supabase, {
        orderId, status: "technical_error", errorType: "transaction_create_failed",
        amount: order.total_amount, lang: order.lang,
      });
      EdgeRuntime.waitUntil(sendTechnicalAlert({
        subject: `Échec création transaction PostFinance — commande ${orderId}`,
        lines: [
          `Order ID : ${orderId}`,
          `Email : ${order.email}`,
          `Montant : CHF ${order.total_amount}`,
          `Heure : ${alertTime()}`,
          `Type : transaction_create_failed`,
          `Erreur : ${createErr instanceof Error ? createErr.message : String(createErr)}`,
        ],
      }));
      return jsonResponse(cors, {
        error: orderLang === "en"
          ? "We couldn't start the payment. Your cart has been saved — please try again."
          : "Nous n'avons pas pu démarrer le paiement. Votre panier a été conservé, merci de réessayer.",
        code: "PAYMENT_INIT_FAILED",
        retryable: true,
      }, 502);
    }

    // Persist the REAL transaction id immediately — BEFORE the payment-page
    // URL step — so a retry can always resume this exact transaction. A
    // transaction now exists at PostFinance; if we cannot record its id, alert
    // (the retry path's merchantReference search / the webhook will still
    // reconcile it, but a human should know).
    const { data: txIdRows, error: txIdError } = await supabase.from("pending_payments")
      .update({ postfinance_transaction_id: String(transaction.id) })
      .eq("order_id", orderId)
      .select("order_id");
    if (txIdError || !Array.isArray(txIdRows) || txIdRows.length !== 1) {
      console.error(
        `create-postfinance-payment: failed to persist transaction id ${transaction.id} for ${orderId} ` +
        `(err=${txIdError?.message ?? "none"}, rows=${txIdRows?.length ?? 0})`,
      );
      EdgeRuntime.waitUntil(sendTechnicalAlert({
        subject: `Transaction PostFinance non enregistrée localement — commande ${orderId}`,
        lines: [
          `Order ID : ${orderId}`,
          `Transaction : ${transaction.id}`,
          `Heure : ${alertTime()}`,
          `La transaction existe chez PostFinance mais son ID n'a pas pu être écrit dans pending_payments.`,
          `Réconciliation : recherche merchantReference (retry) ou webhook.`,
        ],
      }));
    }

    // ─── Payment page URL ───────────────────────────────────────────────
    let paymentPageUrl: string;
    try {
      paymentPageUrl = await getPaymentPageUrl(credentials, transaction.id);
    } catch (urlErr) {
      // The transaction EXISTS and its id is saved. Keep EVERYTHING (the
      // reservations included) — a retry on the same orderId re-fetches the
      // URL for this same transaction. Reservations are released only on a
      // confirmed FAILED / DECLINE / VOIDED state.
      await recordPaymentAttempt(supabase, {
        orderId, transactionId: transaction.id, status: "technical_error",
        errorType: "payment_page_url_unavailable", amount: order.total_amount, lang: order.lang,
      });
      EdgeRuntime.waitUntil(sendTechnicalAlert({
        subject: `Page de paiement PostFinance indisponible — commande ${orderId}`,
        lines: [
          `Order ID : ${orderId}`,
          `Transaction : ${transaction.id}`,
          `Email : ${order.email}`,
          `Montant : CHF ${order.total_amount}`,
          `Heure : ${alertTime()}`,
          `Type : payment_page_url_unavailable`,
          `Erreur : ${urlErr instanceof Error ? urlErr.message : String(urlErr)}`,
        ],
      }));
      return jsonResponse(cors, {
        error: orderLang === "en"
          ? "Your payment was started but the payment page could not open. Your cart has been saved — please try again."
          : "Le paiement a été initié mais la page de paiement n'a pas pu s'ouvrir. Votre panier a été conservé, merci de réessayer.",
        code: "PAYMENT_PAGE_UNAVAILABLE",
        retryable: true,
      }, 502);
    }

    await recordPaymentAttempt(supabase, {
      orderId, transactionId: transaction.id, status: "payment_page_created",
      amount: order.total_amount, lang: order.lang,
    });

    return jsonResponse(cors, { transactionId: transaction.id, paymentPageUrl }, 200);
  } catch (error) {
    console.error("Error creating PostFinance transaction:", error);

    // Reservations + the CREATING placeholder are only cleaned up for a
    // failure STRICTLY BEFORE the transaction POST was attempted. Once
    // postAttempted is true the outcome is ambiguous, and only a retry's
    // merchantReference search (or a confirmed FAILED/DECLINE/VOIDED) may
    // release anything.
    if (!postAttempted) {
      await releaseRewardIfOutstanding();
      await releaseWelcomeIfOutstanding();
      await releaseGiftIfOutstanding();
      if (placeholderCreated && cleanupSupabase && cleanupOrderId) {
        await cleanupSupabase.from("pending_payments").delete()
          .eq("order_id", cleanupOrderId)
          .eq("postfinance_transaction_id", "CREATING");
      }
    }

    if (error instanceof GiftCardError) {
      return jsonResponse(cors, { error: giftCardMessage(error.reason, requestLangEn), code: "GIFT_CARD_INVALID", reason: error.reason }, 400);
    }
    return jsonResponse(cors, {
      error: error instanceof Error ? error.message : "Unknown error",
    }, 500);
  }
});
