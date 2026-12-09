// Bougies d'un article, une ligne par variante exacte (09.12.2026).
//
// Une seule source pour le site (src/lib/candleLines.ts la ré-exporte) et
// pour les fonctions (e-mails, facture) : fiche commande admin, Mes
// commandes, étiquettes de production, e-mails et facture affichent
// exactement les mêmes lignes.
//
//   2 × Bougie chiffre 3 · Or
//   1 × Bougie chiffre 5
//   1 × Bougie Spirale Brillante · Rose
//
// Quantité d'abord. Les bougies identiques (même modèle, même chiffre, même
// couleur) sont regroupées ; une nouvelle ligne dès que l'un des trois
// change. Les lignes gardent l'ordre de la première bougie de chaque
// variante. Jamais de tiret long (textes client).
//
// Source : order_items.candles (jsonb), tel qu'enregistré par le site et
// par les commandes manuelles : [{ id, quantity, digits?, digit?, colors? }]
//   - bougie chiffre : `digits`, un chiffre par bougie (quantity = nombre
//     de chiffres) ; ancien format `digit` (un seul chiffre pour toutes) ;
//   - spirales « à la pièce » : `colors`, une couleur par bougie ;
//   - packs et modèles simples : la quantité seule.
// Anciennes commandes sans jsonb : candle_name / candle_quantity à plat,
// montrés tels quels (impossible de les redécouper sans risque d'erreur).
//
// Aucun import : ce fichier tourne tel quel dans Deno et dans Vite.

export type CandleLang = "fr" | "en";

export interface CandleLine {
  /** Nombre de bougies de cette variante ; null pour un ancien texte à plat non chiffrable. */
  quantity: number | null;
  /** « Bougie chiffre 3 · Or », sans la quantité. */
  label: string;
}

export const NUMBER_CANDLE_ID = "number-candle";

// Noms du catalogue (src/data/customization.ts → name, src/pages/KitBentoCake.tsx → nameFr).
// Gardés en phase par supabase/tests/refunds/test_candle_lines.mjs.
export const CANDLE_MODEL_NAMES: Record<string, { en: string; fr: string }> = {
  "silver-spiral": { en: "Silver Spiral", fr: "Spirale Argent" },
  "blue-ombre": { en: "Blue Ombré", fr: "Ombré Bleu" },
  "thick-spiral": { en: "Thick Spiral", fr: "Spirale Épaisse" },
  "pink-gold-spiral": { en: "Pink Gold Spiral", fr: "Spirale Or Rose" },
  "gold-spiral": { en: "Gold Spiral", fr: "Spirale Or" },
  "spiral-champagne": { en: "Spiral Champagne", fr: "Spirale Champagne" },
  "shiny-spiral": { en: "Shiny Spiral", fr: "Spirale Brillante" },
  "spiral-pastel": { en: "Pastel Spiral", fr: "Spirale Pastel" },
  rainbow: { en: "Rainbow", fr: "Arc-en-ciel" },
  "pink-ombre": { en: "Pink Ombré", fr: "Ombré Rose" },
  daisy: { en: "Daisy", fr: "Marguerite" },
  heart: { en: "Red Heart", fr: "Cœur Rouge" },
  puppy: { en: "Puppy", fr: "Chiot" },
  "teddy-bear": { en: "Teddy Bear", fr: "Ours en Peluche" },
  cherry: { en: "Cherry", fr: "Cerise" },
  ribbon: { en: "Ribbon", fr: "Ruban" },
  soccer: { en: "Footy Flame", fr: "Ballon de Foot" },
  "pink-car": { en: "Pink Car", fr: "Voiture Rose" },
  "red-car": { en: "Red Car", fr: "Voiture Rouge" },
  "blue-car": { en: "Blue Car", fr: "Voiture Bleue" },
  "yellow-car": { en: "Yellow Car", fr: "Voiture Jaune" },
};

// Couleurs « à la pièce » (src/components/ColorFamilyCandleCard.tsx → FAMILY_CANDLE_COLORS).
export const CANDLE_COLOUR_NAMES: Record<string, { en: string; fr: string }> = {
  green: { en: "Green", fr: "Vert" },
  blue: { en: "Blue", fr: "Bleu" },
  purple: { en: "Purple", fr: "Violet" },
  pink: { en: "Pink", fr: "Rose" },
  yellow: { en: "Yellow", fr: "Jaune" },
  red: { en: "Red", fr: "Rouge" },
  gold: { en: "Gold", fr: "Or" },
  "dark-pink": { en: "Dark Pink", fr: "Rose foncé" },
  "light-pink": { en: "Light Pink", fr: "Rose clair" },
  turquoise: { en: "Turquoise", fr: "Turquoise" },
  "dark-blue": { en: "Dark Blue", fr: "Bleu foncé" },
  orange: { en: "Orange", fr: "Orange" },
  silver: { en: "Silver", fr: "Argent" },
};

const prettyId = (id: string) =>
  id.split(/[-_]/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");

/** « Bougie Spirale Brillante » / « Shiny Spiral candle » ; chiffre : « Bougie chiffre 3 » / « Number candle 3 ». */
export function candleModelLabel(id: string, lang: CandleLang, digit?: string | null): string {
  if (id === NUMBER_CANDLE_ID) {
    const d = digit ? ` ${digit}` : "";
    return lang === "fr" ? `Bougie chiffre${d}` : `Number candle${d}`;
  }
  const name = CANDLE_MODEL_NAMES[id]?.[lang] ?? prettyId(id);
  return lang === "fr" ? `Bougie ${name}` : `${name} candle`;
}

export function candleColourLabel(id: string, lang: CandleLang): string {
  return CANDLE_COLOUR_NAMES[id]?.[lang] ?? prettyId(id);
}

/** Une entrée du jsonb → ses bougies une par une : [chiffre, couleur] (null si sans objet). */
function piecesOf(entry: Record<string, unknown>): { digit: string | null; colour: string | null; count: number }[] {
  const qty = Math.max(0, Math.floor(Number(entry.quantity) || 0));
  const digits = Array.isArray(entry.digits) ? entry.digits.map(str).filter(Boolean) : [];
  const single = str(entry.digit);
  const colours = Array.isArray(entry.colors) ? entry.colors.map(str).filter(Boolean) : [];
  // Nombre de bougies : la quantité enregistrée ; à défaut, ce que disent les chiffres ou les couleurs.
  const n = qty || digits.length || colours.length;
  if (n <= 0) return [];
  const digitAt = (i: number): string | null =>
    digits.length === n ? digits[i] : digits.length === 1 ? digits[0] : digits.length === 0 ? (single || null) : null;
  const colourAt = (i: number): string | null =>
    colours.length === n ? colours[i] : colours.length === 1 ? colours[0] : null;
  // Chiffres ou couleurs qui ne correspondent pas un à un à la quantité
  // (jamais créé par le site) : une seule ligne, rien d'inventé.
  if ((digits.length > 1 && digits.length !== n) || (colours.length > 1 && colours.length !== n)) {
    return [{ digit: digits.length ? digits.join(", ") : single || null, colour: colours.length ? colours.join(", ") : null, count: n }];
  }
  return Array.from({ length: n }, (_, i) => ({ digit: digitAt(i), colour: colourAt(i), count: 1 }));
}

type CandleSource = { candles?: unknown; candle_name?: string | null; candle_quantity?: number | null };

/** Lignes de bougies d'un article (vide s'il n'en a pas). */
export function candleLines(item: CandleSource | null | undefined, lang: CandleLang = "fr"): CandleLine[] {
  const list = Array.isArray(item?.candles) ? (item!.candles as unknown[]) : [];
  const groups = new Map<string, CandleLine>();
  for (const raw of list) {
    if (!raw || typeof raw !== "object") continue;
    const entry = raw as Record<string, unknown>;
    const id = str(entry.id);
    if (!id) continue;
    for (const p of piecesOf(entry)) {
      const key = JSON.stringify([id, p.digit, p.colour]);
      const g = groups.get(key);
      if (g) { g.quantity = (g.quantity ?? 0) + p.count; continue; }
      const colour = p.colour ? p.colour.split(", ").map((c) => candleColourLabel(c, lang)).join(", ") : "";
      groups.set(key, { quantity: p.count, label: `${candleModelLabel(id, lang, p.digit)}${colour ? ` · ${colour}` : ""}` });
    }
  }
  if (groups.size) return [...groups.values()];
  // Ancienne commande : texte à plat.
  const flat = str(item?.candle_name);
  if (!flat) return [];
  const q = Math.floor(Number(item?.candle_quantity) || 0);
  if (/×\s*\d/.test(flat)) return [{ quantity: null, label: flat }];
  // Plusieurs modèles dans un même texte : la quantité est un total, pas celle de chacun.
  if (flat.includes(",")) {
    return [{ quantity: null, label: q > 0 ? `${flat} (${q} ${lang === "fr" ? "au total" : "in total"})` : flat }];
  }
  return [{ quantity: q > 0 ? q : null, label: flat }];
}

/** « 2 × Bougie chiffre 3 · Or » */
export function candleLineText(line: CandleLine): string {
  return line.quantity != null ? `${line.quantity} × ${line.label}` : line.label;
}

/** Toutes les lignes, une par ligne de texte (séparateur au choix). */
export function candleLinesText(item: CandleSource | null | undefined, lang: CandleLang = "fr", sep = "\n"): string {
  return candleLines(item, lang).map(candleLineText).join(sep);
}

/** Sur une seule ligne (récapitulatifs) : « Bougies : 2 × Bougie chiffre 3 · Or ; 1 × Bougie Chiot ». Vide sans bougie. */
export function candleSummaryText(item: CandleSource | null | undefined, lang: CandleLang = "fr"): string {
  const lines = candleLines(item, lang);
  if (!lines.length) return "";
  return `${lang === "fr" ? "Bougies : " : "Candles: "}${lines.map(candleLineText).join(lang === "fr" ? " ; " : "; ")}`;
}

const escHtml = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** E-mails : une ligne par variante, la quantité en gras (« <strong>2 ×</strong> Bougie chiffre 3 · Or »), séparées par <br>. */
export function candleLinesHtml(item: CandleSource | null | undefined, lang: CandleLang = "fr"): string {
  return candleLines(item, lang)
    .map((l) => (l.quantity != null ? `<strong>${l.quantity}&nbsp;×</strong> ${escHtml(l.label)}` : escHtml(l.label)))
    .join("<br>");
}
