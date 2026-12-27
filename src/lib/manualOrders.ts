// Admin manual orders — shared frontend types and display names. No price
// and no availability rule lives here: the options come from the server's
// pricing engine (quote-manual-order { catalog: true }) and every amount
// from quote-manual-order itself. Only DISPLAY names are resolved here, from
// the site's existing label sources.
import { missingRosesColour } from "@/lib/rosesColour";
import {
  allBaseColors, baseColors, butterflyColors, candles as candleCatalogue, extraGroups, extras as extrasCatalogue, glitterCherriesColors, glitterColors, ribbonColors,
} from "@/data/customization";
import { designLabel, shapeLabel, sizeLabel } from "@/lib/orderLabels";

export type ProductId = "bento_cake" | "rectangle_cake" | "diy_kit" | "dot_cakes" | "edible_printing" | "candles" | "workshop" | "christmas_log";

export interface CandleEntry {
  id: string;
  quantity: number;
  hasPack: boolean;
  digits?: string[];
}

export interface CustomExtraEntry { label: string; amount: string }
export const MAX_CUSTOM_EXTRAS = 10;

export interface EditorItem {
  key: string;                 // client-side identity only
  product: ProductId;
  size: string | null;
  shape: string | null;
  flavors: string[];           // flavour ids
  design: string | null;
  extras: string[];
  candles: CandleEntry[];
  // Supplément fruits (gâteaux) : null = pas de fruits ; sinon le montant en
  // CHF tapé par l'admin (texte du champ, « 12.50 »).
  fruit_supplement: string | null;
  // F49 — extras libres : texte et prix (CHF, texte du champ) tapés par
  // l'admin. Le prix est recalculé par le serveur.
  custom_extras: CustomExtraEntry[];
  // F46 — options offertes : clés des lignes du détail de prix
  // (« design:mini-heart ») ou « all » = l'article entier. Le montant est
  // toujours calculé par le serveur.
  free_options: string[];
  dateKey: string | null;      // which date group (not for workshops)
  workshop_session_id: string | null;
  workshop_participants: number | null;
  workshop_sponge_choices: string[];
  workshop_base_colors: string[];  // F45 — Pochage : couleur de base (id du catalogue) par participant
  workshop_has_minor: boolean;
  workshop_minor_consent_confirmed: boolean;
  // 15.12.2026 — raison des places de workshop offertes (« seats:N » dans free_options).
  offered_reason?: string | null;
  item_comment: string;
  internal_notes: string;
  reference_images: string[];
  base_color: string;
  decoration_color: string;
  cake_text: string;
  text_color: string;
  text_style: string;
  // Couleurs propres à une option ou à un design, comme sur le site (noms du
  // catalogue : « Baby Pink », « Gold »… ; intérieur Gender Reveal : « Rose » / « Bleu »).
  ribbon_color: string;
  butterfly_color: string;
  glitter_color: string;          // gardée dans order_items.extra (« Glitter: Gold »), comme le site
  glitter_cherries_color: string; // idem (« Glitter Cherries: Pink »)
  inside_color: string;
  // F47 — commande déjà payée : ligne enregistrée (order_items.id), produit
  // gardé tel quel (workshop, Noël…), prix enregistré, statut Production.
  rowId?: string | null;
  locked?: "workshop" | "unsupported" | null;
  rowTotal?: number | null;
  productionStatus?: string | null;
}

export interface DateGroup {
  key: string;
  fulfillmentId?: string | null; // F47 — ligne de date enregistrée (modifiée sur place)
  date: string;
  deliveryMethod: "pickup" | "delivery";
  slot: string;
  placeId: string | null;
  addressLabel: string | null;
}

export type AdjustmentMode = "none" | "amount" | "percent" | "final";

export interface ManualOrderCatalog {
  cake: {
    sizes: { id: string; basePrice: number }[];
    shapes: Record<string, string[]>;
    flavours: Record<string, { id: string; name: string }[]>;
    designs: Record<string, string[]>;
    inspirationDesigns: Record<string, string[]>;
    extras: Record<string, string[]>;
  };
  kit: { size: string; shapes: string[]; flavours: { id: string; name: string }[]; piping: string[] };
  dotCakes: { packs: { id: string; size: number; flavours: number; price: number }[]; flavours: { id: string; name: string }[] };
  // Absent tant que la fonction n'est pas redéployée.
  christmas?: {
    lastDate: string;
    cakes: { id: string; prices: Partial<Record<"bento" | "retro" | "medium" | "large", number>> }[];
    logs: { id: string; price: number }[];
    logSize: string;
    classicFlavours: { id: string; name: string; surcharge: Record<string, number | null> }[];
    editionFlavours: { id: string; name: string; logSurcharge: number; surcharge: Record<string, number | null> }[];
  };
  printing: { size: string };
  candles: { numberCandleId: string; catalogue: { id: string; hasPack: boolean; packSize: number | null }[]; colourFamilies: Record<string, string[]> };
  workshops: { id: string; type: string; date: string; time: string | null; unitPrice: number; maxCapacity: number; isOpen: boolean; remainingSeats: number }[];
}

export interface QuoteBreakdownLine {
  kind: "size" | "shape" | "flavour" | "design" | "extra" | "fruit" | "custom" | "piping" | "pack" | "candle" | "printing" | "workshop";
  id: string;
  amount: number;
  quantity?: number;
  free?: true;
}

export const FREE_ALL = "all";

// ── Places de workshop offertes (15.12.2026) ───────────────────────────
// Clé « seats:N » dans free_options (même règle que le serveur) ; la raison
// est écrite dans le libellé « Offert » de la facture (free_label).
export const OFFERED_SEATS_PREFIX = "seats:";
export const OFFERED_SEAT_REASONS: { id: string; en: string; fr: string }[] = [
  { id: "contest", en: "contest", fr: "concours" },
  { id: "collaboration", en: "collaboration", fr: "collaboration" },
  { id: "invitation", en: "invitation", fr: "invitation" },
  { id: "goodwill", en: "goodwill gesture", fr: "geste commercial" },
];
export function offeredSeatsOf(freeOptions: string[] | null | undefined, participants: number | null | undefined): number {
  if (!Array.isArray(freeOptions) || freeOptions.includes(FREE_ALL)) return 0;
  const k = freeOptions.find((x) => /^seats:\d{1,3}$/.test(x));
  if (!k) return 0;
  return Math.max(0, Math.min(Number(k.slice(OFFERED_SEATS_PREFIX.length)), Math.max(0, Math.floor(Number(participants) || 0))));
}
/** free_options avec N places offertes (0 = aucune) ; les autres options offertes sont retirées. */
export const withOfferedSeats = (n: number): string[] => (n > 0 ? [`${OFFERED_SEATS_PREFIX}${Math.floor(n)}`] : []);
export function offeredSeatsLabel(n: number, reasonId: string | null | undefined, lang: "en" | "fr"): string | null {
  const r = OFFERED_SEAT_REASONS.find((x) => x.id === reasonId);
  if (n <= 0 || !r) return null;
  return lang === "en"
    ? `${n} seat${n > 1 ? "s" : ""} offered (${r.en})`
    : `${n} place${n > 1 ? "s" : ""} offerte${n > 1 ? "s" : ""} (${r.fr})`;
}
/** Raison relue dans un libellé déjà enregistré (« 2 places offertes (concours) »). */
export function offeredReasonFromLabel(label: string | null | undefined): string | null {
  const m = /\(([^)]+)\)\s*$/.exec(String(label ?? ""));
  if (!m) return null;
  const v = m[1].trim().toLowerCase();
  return OFFERED_SEAT_REASONS.find((x) => x.en === v || x.fr === v)?.id ?? null;
}

export const freeKeyOf = (line: { kind: string; id: string }) => `${line.kind}:${line.id}`;

export interface QuoteResult {
  ok: boolean;
  items: { index: number; product: string; total: number | null; error: string | null; breakdown?: QuoteBreakdownLine[] | null;
    freeAmount?: number; freeOptions?: string[];
    workshop?: { remainingSeats: number | null; nearlyFull: boolean; isOpen: boolean; unitPrice: number } }[];
  fulfillments: { index: number; date: string; deliveryMethod: string; deliveryFee: number | null; deliveryZone: string | null;
    expressRate: number | null; expressSurcharge: number | null; error: string | null }[];
  totals: { items: number; delivery: number; express: number; calculated: number | null };
  adjustment: { type: string | null; value: number | null; amount: number };
  final: number | null;
  errors: string[];
}

export const newKey = () =>
  typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

export const emptyItem = (product: ProductId = "bento_cake"): EditorItem => ({
  key: newKey(),
  product,
  size: product === "rectangle_cake" ? "rectangle" : product === "diy_kit" ? "kit-bento" : product === "edible_printing" ? "printing" : product === "bento_cake" ? "bento" : product === "christmas_log" ? "buche" : null,
  shape: product === "bento_cake" || product === "rectangle_cake" || product === "diy_kit" ? "round" : null,
  flavors: [],
  design: product === "bento_cake" || product === "rectangle_cake" ? "normal-without-border" : product === "christmas_log" ? "buche-grinch" : null,
  extras: product === "diy_kit" ? ["piping-2-bags"] : [],
  candles: [],
  fruit_supplement: null,
  custom_extras: [],
  free_options: [],
  dateKey: null,
  workshop_session_id: null,
  workshop_participants: product === "workshop" ? 1 : null,
  workshop_sponge_choices: product === "workshop" ? ["vanilla"] : [],
  workshop_base_colors: [],
  workshop_has_minor: false,
  workshop_minor_consent_confirmed: false,
  item_comment: "",
  internal_notes: "",
  reference_images: [],
  base_color: "",
  decoration_color: "",
  cake_text: "",
  text_color: "",
  text_style: "normal",
  ribbon_color: "",
  butterfly_color: "",
  glitter_color: "",
  glitter_cherries_color: "",
  inside_color: "",
});

// ── Noël ────────────────────────────────────────────────────────────────
// Gâteau de Noël = gâteau Bento/Retro/Medium/Large avec un design « noel-… »
// (choisi dans le menu Design, comme sur le site). Bûche = produit à part.
export const isChristmasCake = (item: Pick<EditorItem, "product" | "design">) =>
  item.product === "bento_cake" && (item.design ?? "").startsWith("noel-");

// ── Couleurs par option / design : mêmes règles et mêmes listes que le site (Catalog.tsx) ──
export type ColourOption = { id: string; name: string; color: string };
export interface ColourNeeds {
  ribbon: boolean; butterfly: boolean; glitter: boolean; glitterCherries: boolean; inside: boolean;
}
export function colourNeeds(item: Pick<EditorItem, "product" | "extras" | "design">): ColourNeeds {
  const cake = item.product === "bento_cake" || item.product === "rectangle_cake";
  const has = (id: string) => cake && item.extras.includes(id);
  const d = cake ? item.design ?? "" : "";
  return {
    ribbon: has("ribbons") || d === "retro-ribbons" || d === "retro-ribbons-glitter",
    butterfly: has("butterfly") || d === "butterfly-garden",
    glitter: has("glitter") || has("glitter-base") || has("glitter-in-the-air") || d === "retro-glitter-cake" || d === "retro-ribbons-glitter",
    glitterCherries: has("glitter-cherries") || d === "glitter-cherries-retro",
    // Design Gender Reveal, ou extra « Gender Reveal » (admin, 27.11.2026).
    inside: d === "gender-reveal" || has("gender-reveal"),
  };
}
export const RIBBON_COLOURS: ColourOption[] = ribbonColors;
export const BUTTERFLY_COLOURS: ColourOption[] = butterflyColors;
export const GLITTER_COLOURS: ColourOption[] = glitterColors;
export const GLITTER_CHERRIES_COLOURS: ColourOption[] = glitterCherriesColors;
export const INSIDE_COLOURS: ColourOption[] = [{ id: "Rose", name: "Pink", color: "#F9A8D4" }, { id: "Bleu", name: "Blue", color: "#93C5FD" }];
// Glitter in the Air : mêmes couleurs que les paillettes (26.11.2026, avant : rose seulement).
export const glitterChoices = (_needs?: ColourNeeds) => GLITTER_COLOURS;

/** Couleurs obligatoires encore à choisir (le site les exige avec « * » ; cerises pailletées facultatives). */
export function missingColours(item: EditorItem, lang: "en" | "fr"): string[] {
  const n = colourNeeds(item);
  const fr = lang === "fr";
  const out: string[] = [];
  if (n.ribbon && !item.ribbon_color) out.push(fr ? "couleur des rubans" : "ribbon colour");
  if (n.butterfly && !item.butterfly_color) out.push(fr ? "couleur du papillon" : "butterfly colour");
  if (n.glitter && !glitterChoices(n).some((c) => c.name === item.glitter_color)) out.push(fr ? "couleur des paillettes" : "glitter colour");
  if ((item.product === "bento_cake" || item.product === "rectangle_cake") && missingRosesColour(item.design, item.decoration_color)) out.push(fr ? "couleur des roses" : "roses colour");
  if (n.inside && !item.inside_color) out.push(fr ? "couleur intérieure" : "inside colour");
  return out;
}

/** Relit les couleurs de paillettes gardées dans order_items.extra (« …, Glitter: Gold, Glitter Cherries: Pink »). */
export function coloursFromExtra(extra: string | null | undefined): { glitter_color: string; glitter_cherries_color: string } {
  const parts = String(extra ?? "").split(",").map((p) => p.trim());
  const pick = (prefix: string) => parts.find((p) => p.startsWith(prefix))?.slice(prefix.length).trim() ?? "";
  return { glitter_color: pick("Glitter: "), glitter_cherries_color: pick("Glitter Cherries: ") };
}

export const PRODUCT_OPTIONS: { id: ProductId; en: string; fr: string }[] = [
  { id: "bento_cake", en: "Bento / Retro / Medium / Large cake", fr: "Gâteau Bento / Retro / Medium / Large" },
  { id: "christmas_log", en: "Christmas log", fr: "Bûche de Noël" },
  { id: "rectangle_cake", en: "Rectangle cake", fr: "Gâteau Rectangle" },
  { id: "diy_kit", en: "Bento Kit", fr: "Bento Kit" },
  { id: "dot_cakes", en: "Dot Cakes", fr: "Dot Cakes" },
  { id: "edible_printing", en: "Edible printing", fr: "Impression comestible" },
  { id: "candles", en: "Candle only", fr: "Bougie seule" },
  { id: "workshop", en: "Workshop", fr: "Workshop" },
];

export const ADJUSTMENT_REASONS: { id: string; en: string; fr: string }[] = [
  { id: "goodwill", en: "Goodwill gesture", fr: "Geste commercial" },
  { id: "loyal_customer", en: "Loyal customer", fr: "Cliente fidèle" },
  { id: "agreed_price", en: "Price agreed by message", fr: "Prix convenu par message" },
  { id: "b2b", en: "B2B", fr: "B2B" },
  { id: "partner", en: "Partner", fr: "Partenaire" },
  { id: "custom_supplement", en: "Custom supplement", fr: "Supplément personnalisé" },
  { id: "other", en: "Other", fr: "Autre" },
];

// ── Display names (existing site labels) ─────────────────────────────────
export const labelSize = (id: string, lang: "en" | "fr") => sizeLabel(id, lang);
export const labelShape = (id: string, lang: "en" | "fr", size?: string | null) => shapeLabel(id, lang, size);
export const labelDesign = (id: string, lang: "en" | "fr" = "fr") => designLabel(id, lang);
export const labelExtra = (id: string) => extrasCatalogue.find((e) => e.id === id)?.name ?? id;
export const labelCandle = (id: string, lang: "en" | "fr") =>
  id === "number-candle" ? (lang === "fr" ? "Bougie chiffre" : "Number candle") : (candleCatalogue.find((c) => c.id === id)?.name ?? id);
export const labelPiping = (id: string, lang: "en" | "fr") =>
  id === "piping-3-bags" ? (lang === "fr" ? "3 poches à douille" : "3 piping bags") : (lang === "fr" ? "2 poches à douille" : "2 piping bags");
// Extras that can be taken several times (stored by repeating the id in
// `extras`; the price engine charges each one).
export const QUANTITY_EXTRAS = ["scattered-pearl"];
export const MAX_EXTRA_QUANTITY = 10;

// Readable extras for order_items.extra / extra_type, like the checkout's
// buildExtraFields (English catalogue names, no ids):
// "Gold Leaves, Scattered Pearls × 3" / "Toppings, Pearls".
// Les couleurs d'options sont ajoutées comme au checkout (« Ribbon: Pink »,
// « Glitter: Gold »…) ; extra_color = les couleurs seules ; ribbon_color /
// butterfly_color / inside_color dans leurs colonnes. Une couleur dont
// l'option n'est plus choisie n'est jamais envoyée.
type ExtraFields = {
  extra: string | null; extra_type: string | null; extra_color: string | null;
  ribbon_color: string | null; butterfly_color: string | null; inside_color: string | null;
};
// F49 — texte des extras libres remplis (nom seul), ajouté à order_items.extra
// pour les e-mails, Production et l'admin.
export const customExtraLabels = (item: Pick<EditorItem, "custom_extras">): string[] =>
  (item.custom_extras ?? []).map((e) => e.label.trim().replace(/\s+/g, " ")).filter(Boolean);

export function extraFields(item: EditorItem): ExtraFields {
  const base = catalogueExtraFields(item);
  const custom = item.product === "workshop" ? [] : customExtraLabels(item);
  if (custom.length === 0) return base;
  return { ...base, extra: [base.extra, ...custom].filter(Boolean).join(", ") };
}

function catalogueExtraFields(item: EditorItem): ExtraFields {
  const none = { extra_color: null, ribbon_color: null, butterfly_color: null, inside_color: null };
  if (item.product === "diy_kit") {
    return { extra: item.extras[0] ? labelPiping(item.extras[0], "en") : null, extra_type: null, ...none };
  }
  if (item.product !== "bento_cake" && item.product !== "rectangle_cake") return { extra: null, extra_type: null, ...none };
  const n = colourNeeds(item);
  const ribbon = n.ribbon ? item.ribbon_color || "" : "";
  const butterfly = n.butterfly ? item.butterfly_color || "" : "";
  const glitter = n.glitter && glitterChoices(n).some((c) => c.name === item.glitter_color) ? item.glitter_color : "";
  const cherries = n.glitterCherries ? item.glitter_cherries_color || "" : "";
  const ids = Array.from(new Set(item.extras));
  const parts = ids.map((id) => {
    const n = item.extras.filter((x) => x === id).length;
    return n > 1 ? `${labelExtra(id)} × ${n}` : labelExtra(id);
  });
  if (ribbon) parts.push(`Ribbon: ${ribbon}`);
  if (butterfly) parts.push(`Butterfly: ${butterfly}`);
  if (glitter) parts.push(`Glitter: ${glitter}`);
  if (cherries) parts.push(`Glitter Cherries: ${cherries}`);
  // Lu par les étiquettes de production et affiché dans les e-mails (« Suppléments »).
  if (item.fruit_supplement !== null) parts.push("Fruits");
  const groups = Array.from(new Set(ids.map((id) => extraGroups.find((g) => g.ids.includes(id))?.label).filter(Boolean)));
  const colours = [ribbon, butterfly, glitter, cherries].filter(Boolean);
  return {
    extra: parts.join(", ") || null, extra_type: groups.join(", ") || null, extra_color: colours.join(", ") || null,
    ribbon_color: ribbon || null, butterfly_color: butterfly || null, inside_color: n.inside ? item.inside_color || null : null,
  };
}

export const COLOURS = baseColors.map((c) => ({ id: c.id, name: c.name, color: c.color }));
// Couleurs retirées (10.12.2026) : plus proposées, mais encore affichées (et
// retirables) sur une commande qui les a déjà.
const ALL_COLOURS = allBaseColors.map((c) => ({ id: c.id, name: c.name, color: c.color }));
/** Les couleurs proposées + les couleurs retirées encore présentes dans `picked`. */
export const coloursWithPicked = (picked: string[]) => [
  ...COLOURS,
  ...ALL_COLOURS.filter((c) => !COLOURS.some((k) => k.id === c.id) && picked.includes(c.id)),
];

// Several decoration colours are kept in the single order_items.decoration_color
// text column as "pink, gold" (a lone id, as the checkout stores it, reads
// back as a one-colour list).
export const parseColours = (value: string): string[] => value.split(",").map((c) => c.trim()).filter(Boolean);
export const joinColours = (ids: string[]): string => ids.join(", ");

// Same time slots as the website checkout (Checkout.tsx).
export const PICKUP_TIME_SLOTS = [
  "10:00 – 11:00", "11:00 – 12:00", "12:00 – 13:00", "13:00 – 14:00",
  "14:00 – 15:00", "15:00 – 16:00", "16:00 – 17:00", "17:00 – 18:00",
];
export const DELIVERY_TIME_SLOTS = [
  "08:00 – 09:00", "09:00 – 10:00", "10:00 – 11:00", "11:00 – 12:00",
  "12:00 – 13:00", "13:00 – 14:00", "14:00 – 15:00", "15:00 – 16:00",
  "16:00 – 17:00", "17:00 – 18:00", "18:00 – 19:00", "19:00 – 20:00",
];
export const slotsFor = (method: "pickup" | "delivery") => (method === "delivery" ? DELIVERY_TIME_SLOTS : PICKUP_TIME_SLOTS);

// Display name of one line of the server's price detail.
export function labelBreakdownLine(line: QuoteBreakdownLine, catalog: ManualOrderCatalog | null, lang: "en" | "fr", size?: string | null, customExtras?: CustomExtraEntry[]): string {
  const fr = lang === "fr";
  const qty = line.quantity && line.quantity > 1 ? ` × ${line.quantity}` : "";
  switch (line.kind) {
    case "size": return `${fr ? "Taille" : "Size"} ${labelSize(line.id, lang)}`;
    case "shape": return `${fr ? "Forme" : "Shape"} ${labelShape(line.id, lang, size)}`;
    case "flavour": {
      const all = catalog ? [...(catalog.christmas?.editionFlavours ?? []), ...Object.values(catalog.cake.flavours).flat(), ...catalog.kit.flavours, ...catalog.dotCakes.flavours] : [];
      const name = all.find((f) => f.id === line.id)?.name ?? line.id;
      return `${fr ? "Parfum" : "Flavour"} ${name}${qty ? ` (${line.quantity} dots)` : ""}`;
    }
    case "design": return `Design ${labelDesign(line.id, lang)}`;
    case "extra": return `${labelExtra(line.id)}${qty}`;
    case "fruit": return fr ? "Supplément fruits" : "Fruit supplement";
    case "custom": return `Extra : ${customExtras?.[Number(line.id)]?.label.trim() || "?"}`;
    case "piping": return labelPiping(line.id, lang);
    case "pack": return `Pack ${labelSize(line.id, lang)}`;
    case "candle": return `${labelCandle(line.id, lang)}${qty}`;
    case "printing": return fr ? "Impression comestible" : "Edible printing";
    case "workshop": return `Workshop ${line.id === "paint" ? (fr ? "Peinture" : "Paint") : "Signature"}${qty}`;
    default: return line.id;
  }
}

// ── Statuses, channels, amounts (list + editor) ──────────────────────────
export type ManualStatus = "draft" | "awaiting_payment" | "paid" | "cancelled";

export const MANUAL_STATUS_LABELS: Record<ManualStatus, { en: string; fr: string; className: string }> = {
  draft: { en: "Draft", fr: "Brouillon", className: "bg-muted text-muted-foreground" },
  awaiting_payment: { en: "Awaiting payment", fr: "En attente de paiement", className: "bg-amber-100 text-amber-900" },
  paid: { en: "Paid", fr: "Payée", className: "bg-emerald-100 text-emerald-800" },
  cancelled: { en: "Cancelled", fr: "Annulée", className: "bg-red-100 text-red-800" },
};

// Commande offerte (09.12.2026) : commande manuelle confirmée à CHF 0.
export const OFFERED_STATUS_LABEL = { en: "Offered", fr: "Offerte", className: "bg-pink-100 text-pink-800" };

/** Libellé du statut, « Offerte » pour une commande confirmée à CHF 0. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function manualStatusLabel(o: Record<string, any>, status: ManualStatus = manualStatusOf(o)) {
  return status === "paid" && o.total_amount != null && Number(o.total_amount) === 0 ? OFFERED_STATUS_LABEL : MANUAL_STATUS_LABELS[status];
}

export const CHANNEL_LABELS: Record<string, { en: string; fr: string }> = {
  phone: { en: "Phone", fr: "Téléphone" },
  instagram: { en: "Instagram", fr: "Instagram" },
  whatsapp: { en: "WhatsApp", fr: "WhatsApp" },
  email: { en: "Email", fr: "Email" },
  in_person: { en: "In person", fr: "Sur place" },
  other: { en: "Other", fr: "Autre" },
};

export const formatChf = (n: number | null | undefined) =>
  n == null ? "—" : `CHF ${n.toLocaleString("fr-CH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// ── Engine messages → clear wording ──────────────────────────────────────
// The price engine and the save function answer in technical English (the
// same messages the checkout logs). Known ones are reworded for the admin;
// anything unknown is shown as-is rather than hidden.
const MESSAGE_RULES: { re: RegExp; en: string | ((m: RegExpMatchArray) => string); fr: string | ((m: RegExpMatchArray) => string) }[] = [
  { re: /Christmas cakes and logs: last pickup or delivery date is (\S+)/i, en: (m) => `Christmas cakes and logs: last date ${m[1].split("-").reverse().join(".")}`, fr: (m) => `Gâteaux et bûches de Noël : dernière date le ${m[1].split("-").reverse().join(".")}` },
  { re: /christmas design (\S+) unavailable for size/i, en: "This size doesn't exist for this Christmas cake", fr: "Cette taille n'existe pas pour ce gâteau de Noël" },
  { re: /unavailable for christmas/i, en: "Choose a flavour from the Christmas lists", fr: "Choisissez un goût des listes de Noël" },
  { re: /Christmas cakes take no fruit/i, en: "No fruit supplement on a Christmas cake", fr: "Pas de supplément fruits sur un gâteau de Noël" },
  { re: /exactly one flavou?r expected/i, en: "Choose a flavour", fr: "Choisissez un parfum" },
  { re: /^invalid size/i, en: "Choose a size", fr: "Choisissez une taille" },
  { re: /design is required/i, en: "Choose a design", fr: "Choisissez un design" },
  { re: /(flavor|flavour) (\S+) unavailable/i, en: "This flavour isn't available for this size", fr: "Ce parfum n'existe pas pour cette taille" },
  { re: /design (\S+) unavailable/i, en: "This design isn't available for this size", fr: "Ce design n'existe pas pour cette taille" },
  { re: /extra (\S+) unavailable/i, en: "An extra isn't available for this size", fr: "Un extra n'existe pas pour cette taille" },
  { re: /shape (\S+) unavailable/i, en: "This shape isn't available for this size", fr: "Cette forme n'existe pas pour cette taille" },
  { re: /number candle entry has no digit/i, en: "Enter the digits of the number candle", fr: "Indiquez les chiffres de la bougie chiffre" },
  { re: /exactly one piping option/i, en: "Choose the piping bags", fr: "Choisissez les poches à douille" },
  { re: /invalid dot cakes pack/i, en: "Choose a Dot Cakes pack", fr: "Choisissez un pack de Dot Cakes" },
  { re: /Choose (\d+) different flavours for this pack/i, en: (m) => `Choose ${m[1]} different flavours for this pack`, fr: (m) => `Choisissez ${m[1]} parfums différents pour ce pack` },
  { re: /duplicate flavours/i, en: "The same flavour is chosen twice", fr: "Le même parfum est choisi deux fois" },
  { re: /standalone candle line must have exactly one/i, en: "Choose the candle", fr: "Choisissez la bougie" },
  { re: /Choose a workshop session/i, en: "Choose a workshop session", fr: "Choisissez une session de workshop" },
  { re: /Number of seats must be at least 1/i, en: "At least 1 seat", fr: "Au moins 1 place" },
  { re: /At most (\d+) seats/i, en: (m) => `At most ${m[1]} seats for this session`, fr: (m) => `${m[1]} places maximum pour cette session` },
  { re: /^Item (\d+) has no date/i, en: (m) => `Product ${m[1]} has no date`, fr: (m) => `Produit ${m[1]} : aucune date choisie` },
  { re: /^Item (\d+) is in more than one date/i, en: (m) => `Product ${m[1]} is in two dates`, fr: (m) => `Produit ${m[1]} : dans deux dates` },
  { re: /The date (\S+) is used twice/i, en: (m) => `The date ${m[1]} is used twice — use one date group`, fr: (m) => `La date ${m[1]} est utilisée deux fois — regroupez ces produits` },
  { re: /is not a valid YYYY-MM-DD date|Every date group needs a date/i, en: "Choose a date", fr: "Choisissez une date" },
  { re: /requested date is in the past/i, en: "The cake date is in the past", fr: "La date du gâteau est passée" },
  { re: /select a delivery address from the suggestions/i, en: "Pick the delivery address from the suggestions", fr: "Choisissez l'adresse de livraison dans la liste" },
  { re: /couldn't calculate the delivery distance/i, en: "The delivery distance couldn't be calculated — try again", fr: "La distance de livraison n'a pas pu être calculée — réessayez" },
  { re: /Delivery is not available for the address/i, en: "Delivery isn't available at this address", fr: "Pas de livraison possible à cette adresse" },
  { re: /final price cannot be negative/i, en: "The final price can't be negative", fr: "Le prix final ne peut pas être négatif" },
  { re: /Percentage out of range/i, en: "Percentage out of range", fr: "Pourcentage invalide" },
  { re: /First name is required/i, en: "First name is required", fr: "Le prénom est obligatoire" },
  { re: /Last name is required/i, en: "Last name is required", fr: "Le nom est obligatoire" },
  { re: /Phone is required/i, en: "Phone is required", fr: "Le téléphone est obligatoire" },
  { re: /A valid email is required/i, en: "A valid email is required", fr: "Un email valide est obligatoire" },
  { re: /Choose a reason for the price adjustment/i, en: "Choose a reason for the adjustment", fr: "Choisissez une raison pour l'ajustement" },
  { re: /choose the sponge of each participant/i, en: "Choose the sponge of each participant", fr: "Choisissez la génoise de chaque participant" },
  { re: /confirm the legal representative/i, en: "Confirm the legal representative's consent", fr: "Confirmez l'accord du représentant légal" },
  { re: /amount of the fruit supplement/i, en: "Enter the amount of the fruit supplement", fr: "Indiquez le montant du supplément fruits" },
  { re: /fruit supplement can't exceed/i, en: "The fruit supplement can't exceed CHF 500", fr: "Le supplément fruits ne peut pas dépasser CHF 500" },
  { re: /Type what the custom extra is/i, en: "Type what each custom extra is", fr: "Écrivez ce qu'est chaque extra libre" },
  { re: /Enter the price of « (.+) »/i, en: "Enter the price of each custom extra", fr: "Indiquez le prix de chaque extra libre" },
  { re: /custom extra can't exceed CHF/i, en: "A custom extra can't exceed CHF 500", fr: "Un extra libre ne peut pas dépasser CHF 500" },
  { re: /custom extra name can't exceed/i, en: "A custom extra name can't exceed 80 characters", fr: "Le nom d'un extra libre ne peut pas dépasser 80 caractères" },
  { re: /custom extras per product/i, en: "At most 10 custom extras per product", fr: "10 extras libres au maximum par produit" },
  { re: /Add at least one product/i, en: "Add at least one product", fr: "Ajoutez au moins un produit" },
  { re: /removed product already has a Production history/i,
    en: "A product you removed is already started in Production (done, stock used or label) — keep it, or cancel it from the order page (« Cancel this cake »)",
    fr: "Un produit retiré est déjà commencé en Production (fait, stock utilisé ou étiquette) — gardez-le, ou annulez-le depuis la fiche commande (« Annuler ce gâteau »)" },
];

export function friendlyMessage(msg: string, lang: "en" | "fr"): string {
  // "Item 2: <engine message>" / "Date 1: <message>" prefixes are kept, translated.
  const prefix = msg.match(/^(Item|Date) (\d+):\s*(.*)$/);
  if (prefix) {
    const inner = friendlyMessage(prefix[3], lang);
    const head = prefix[1] === "Item" ? (lang === "fr" ? "Produit" : "Product") : "Date";
    return `${head} ${prefix[2]} : ${inner}`;
  }
  for (const r of MESSAGE_RULES) {
    const m = msg.match(r.re);
    if (m) {
      const out = lang === "fr" ? r.fr : r.en;
      return typeof out === "function" ? out(m) : out;
    }
  }
  return msg;
}

// Same rule as list-manual-orders (server) — for an order row as returned by
// get-order-detail.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function manualStatusOf(o: Record<string, any>): ManualStatus {
  if (o.order_validation === "cancelled" || o.order_validation === "rejected" || o.order_failure_reason) return "cancelled";
  if (o.payment_status === "refunded" || o.payment_status === "cancelled" || o.payment_status === "failed") return "cancelled";
  if (o.is_draft) return "draft";
  if (o.payment_status === "paid") return "paid";
  return "awaiting_payment";
}

export const PAYMENT_METHODS: { id: string; en: string; fr: string }[] = [
  { id: "cash", en: "Cash", fr: "Cash" },
  { id: "twint", en: "TWINT", fr: "TWINT" },
  { id: "bank_transfer", en: "Bank transfer", fr: "Virement bancaire" },
  { id: "card", en: "Card", fr: "Carte" },
  { id: "other", en: "Other", fr: "Autre" },
];

// ── F47 — modifier une commande déjà payée (site ou manuelle) ──────────────
export interface PlacedSummary {
  site: boolean;
  awaiting: boolean;
  /** 09.12.2026 — un supplément proposé au client attend sa réponse. */
  proposalOpen?: boolean;
  total: number;
  kept: number;
  paid: number;
  supplementDue: number;
  refundRoom: number;
  today: string;
  refundDeadlineDays: number;
  hasEmail: boolean;
  discounts: boolean;
  giftCard: number;
}

export interface PlacedPreview {
  problems: string[];
  warnings: string[];
  lines: { index: number; rowId: string | null; label: string; oldPrice: number | null; newPrice: number | null; repriced: boolean; locked: string | null }[];
  removed: { rowId: string; label: string; oldPrice: number }[];
  totals: {
    oldItems: number; newItems: number; oldDelivery: number; newDelivery: number; oldExpress: number; newExpress: number;
    oldAdjustment: number; newAdjustment: number; priceChange: number;
  };
  settle: { newTotal: number; keptNew: number; absorbed: number; dueNew: number; supplementAdded: number; refund: number; keptAdded: number; needsChoice: boolean };
  choice: "refund" | "kept" | null;
  daysBefore: number | null;
  refundSuggested: boolean;
  summary: string[];
  quote: { items: QuoteResult["items"]; fulfillments: QuoteResult["fulfillments"] };
}

export const LOCK_LABELS: Record<string, { en: string; fr: string }> = {
  workshop: { en: "Some seats of this workshop were already cancelled: change them with « Cancel seats ».", fr: "Des places de ce workshop ont déjà été annulées : à changer avec « Annuler des places »." },
  unsupported: { en: "This product can't be changed in this editor.", fr: "Ce produit ne se modifie pas dans cet éditeur." },
};
