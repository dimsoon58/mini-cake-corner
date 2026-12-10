// Règles de couleurs (10.12.2026, Mel) : couleurs incluses selon la taille,
// puis un supplément par couleur en plus (prix selon la taille), avec un
// maximum par taille. Mêmes règles côté serveur :
// supabase/functions/_shared/pricing.ts (COLOUR_RULE_*) — garder les deux en phase.
//
//   • Shag Cake : Retro 3, Medium 4, Large 5 (Rectangles 5) couleurs incluses,
//     une seule en plus (maximum 4 / 5 / 6).
//   • Designs à palette (tous les Retro, Drawing, Rectangles, Gold leaves,
//     Sprinkles, Glitter base, Pearl number) : la couleur de base est toujours
//     incluse ; décor Bento/Retro 1, Medium 2, Large 3 (Rectangles 3) inclus ;
//     5 couleurs au maximum sur le gâteau, base comprise.
//   • Couleur d'écriture : offerte si elle reprend une couleur du gâteau (base
//     ou décor), sinon elle compte comme une couleur en plus. L'or a déjà son
//     propre supplément (option Gold) et ne compte pas ici.
//
// Le supplément est un extra AUTOMATIQUE (comme l'option Or) : un seul
// « extra-colours-N » par gâteau (N = couleurs en plus), jamais coché à la main.

export const SHAG_STYLE = "shag-cake";

/** Prix d'une couleur en plus, selon la taille. */
export const EXTRA_COLOUR_PRICE: Readonly<Record<string, number>> = {
  bento: 2, retro: 2, medium: 3, large: 4, "rectangle-40": 5, rectangle: 6,
};

interface ColourRule { included: Readonly<Record<string, number>>; max: Readonly<Record<string, number>> }

const SHAG_RULE: ColourRule = {
  included: { retro: 3, medium: 4, large: 5, rectangle: 5, "rectangle-40": 5 },
  max: { retro: 4, medium: 5, large: 6, rectangle: 6, "rectangle-40": 6 },
};
// Décor seulement (la base s'ajoute) : 5 couleurs au total base comprise.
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

const ruleOf = (style: string | null | undefined): ColourRule | undefined =>
  style === SHAG_STYLE ? SHAG_RULE : PALETTE_STYLES.includes(String(style ?? "")) ? PALETTE_RULE : undefined;

export interface SizeRule { included: number; max: number; price: number }
/** Règle de ce design dans cette taille (undefined : pas de règle de couleurs). */
export function colourRuleFor(style: string | null | undefined, size: string | null | undefined): SizeRule | undefined {
  const r = ruleOf(style);
  const s = String(size ?? "");
  if (!r || r.included[s] === undefined) return undefined;
  return { included: r.included[s], max: r.max[s], price: EXTRA_COLOUR_PRICE[s] ?? 0 };
}

/** Couleurs en plus au maximum, toutes règles confondues. */
export const MAX_EXTRA_COLOURS = Math.max(
  ...[SHAG_RULE, PALETTE_RULE].flatMap((r) => Object.keys(r.included).map((s) => r.max[s] - r.included[s])),
);
export const extraColoursId = (n: number) => `extra-colours-${n}`;
export const EXTRA_COLOUR_IDS: string[] = Array.from({ length: MAX_EXTRA_COLOURS }, (_, i) => extraColoursId(i + 1));
/** Prix par taille de l'extra « N couleurs en plus ». */
export const extraColoursPrice = (n: number): Record<string, number> =>
  Object.fromEntries(Object.entries(EXTRA_COLOUR_PRICE).map(([s, p]) => [s, n * p]));
export const extraColoursCount = (id: string): number => {
  const m = /^extra-colours-(\d+)$/.exec(id);
  return m ? Number(m[1]) : 0;
};
export const extraColoursName = (n: number, lang: "en" | "fr" = "en") =>
  lang === "fr" ? `Couleurs supplémentaires × ${n}` : `Extra colours × ${n}`;

const tokens = (v: string | string[] | null | undefined): string[] =>
  (Array.isArray(v) ? v : String(v ?? "").split(",")).map((s) => s.trim().toLowerCase()).filter(Boolean);

export interface ColourContext {
  style?: string | null;
  size?: string | null;
  baseColor?: string | null;
  /** Couleurs du décor, tableau ou texte séparé par des virgules. */
  decorationColor?: string | string[] | null;
  textColor?: string | null;
  cakeText?: string | null;
}

/** La couleur d'écriture est-elle une couleur de plus (ni la base, ni le décor, ni l'or) ? */
export function textColourIsNew(c: ColourContext, textColor: string | null | undefined = c.textColor): boolean {
  const t = String(textColor ?? "").trim().toLowerCase();
  if (!t || t === "gold" || !String(c.cakeText ?? "").trim()) return false;
  return t !== String(c.baseColor ?? "").trim().toLowerCase() && !tokens(c.decorationColor).includes(t);
}

export interface ColourUsage { rule: SizeRule; deco: number; textNew: boolean; used: number; extra: number; over: boolean }
/** Couleurs utilisées, en plus, et dépassement du maximum (undefined : pas de règle). */
export function colourUsage(c: ColourContext): ColourUsage | undefined {
  const rule = colourRuleFor(c.style, c.size);
  if (!rule) return undefined;
  const deco = tokens(c.decorationColor).length;
  const textNew = textColourIsNew(c);
  const used = deco + (textNew ? 1 : 0);
  return { rule, deco, textNew, used, extra: Math.max(0, Math.min(used, rule.max) - rule.included), over: used > rule.max };
}

/** Supplément dû : [] ou ["extra-colours-N"]. */
export function colourExtrasFor(c: ColourContext): string[] {
  const u = colourUsage(c);
  return u && u.extra > 0 ? [extraColoursId(u.extra)] : [];
}

/** Cette couleur d'écriture est-elle permise (reprend le gâteau, ou il reste de la place) ? */
export function textColourAllowed(c: ColourContext, textColor: string): boolean {
  const u = colourUsage({ ...c, textColor: "" });
  if (!u || !textColourIsNew({ ...c, cakeText: c.cakeText || "x" }, textColor)) return true;
  return u.deco + 1 <= u.rule.max;
}

/** Prix d'une couleur en plus dans cette taille pour ce design (0 sans règle). */
export const extraColourPriceFor = (style: string | null | undefined, size: string | null | undefined) => colourRuleFor(style, size)?.price ?? 0;

// ── Supplément couleur foncée (10.12.2026, Mel) ─────────────────────────
// Noir et Bordeaux sont longs à préparer : un supplément par gâteau dès que
// la base ou une couleur du décor (bordure, roses comprises) est noire ou
// bordeaux. L'écriture et les rubans ne comptent pas. Pas de supplément en
// Rectangle L. Même règle côté serveur : _shared/pricing.ts (DARK_COLOUR_*).
export const DARK_COLOUR_IDS: readonly string[] = ["black", "burgundy"];
export const DARK_COLOUR_EXTRA = "dark-colour";
export const DARK_COLOUR_PRICE: Readonly<Record<string, number>> = {
  bento: 1.5, retro: 1.5, medium: 2.5, large: 3.5, "rectangle-40": 4.5,
};
export const darkColourName = (lang: "en" | "fr" = "en") =>
  lang === "fr" ? "Supplément couleur foncée (noir / bordeaux)" : "Dark colour supplement (black / burgundy)";

export interface DarkContext { size?: string | null; baseColor?: string | null; decorationColor?: string | string[] | null }
/** Le gâteau a-t-il du noir ou du bordeaux en base ou en décor ? */
export function hasDarkColour(c: DarkContext): boolean {
  const cols = [String(c.baseColor ?? "").trim().toLowerCase(), ...tokens(c.decorationColor).map((t) => t.replace(/^(roses|border)-/, ""))];
  return cols.some((x) => DARK_COLOUR_IDS.includes(x));
}
/** Supplément dû : [] ou ["dark-colour"] (jamais en Rectangle L). */
export function darkColourExtrasFor(c: DarkContext): string[] {
  return DARK_COLOUR_PRICE[String(c.size ?? "")] !== undefined && hasDarkColour(c) ? [DARK_COLOUR_EXTRA] : [];
}
export const darkColourPrice = (size: string | null | undefined) => DARK_COLOUR_PRICE[String(size ?? "")] ?? 0;
