// Shag Cake : couleurs incluses selon la taille, puis CHF 2 par couleur en
// plus (10.12.2026, Mel). Retro 3, Medium 4, Large 5 (Rectangle M et L : 5),
// 8 couleurs au maximum. La couleur d'écriture ne compte pas.
//
// Le supplément est un extra AUTOMATIQUE (comme l'option Or) : il suit le
// nombre de couleurs choisies, ne se coche jamais à la main, et apparaît comme
// les autres suppléments (panier, récapitulatif, e-mails, facture, admin).
// Un seul extra « extra-colours-N » par gâteau, N = couleurs en plus.
// Mêmes règles côté serveur : supabase/functions/_shared/pricing.ts
// (SHAG_*) — garder les deux en phase.

export const SHAG_STYLE = "shag-cake";
export const SHAG_MAX_COLOURS = 8;
export const EXTRA_COLOUR_PRICE = 2;
export const SHAG_INCLUDED_COLOURS: Readonly<Record<string, number>> = {
  retro: 3, medium: 4, large: 5, rectangle: 5, "rectangle-40": 5,
};

/** Couleurs en plus au maximum (8 moins le plus petit nombre inclus). */
export const SHAG_MAX_EXTRA = SHAG_MAX_COLOURS - Math.min(...Object.values(SHAG_INCLUDED_COLOURS));
export const extraColoursId = (n: number) => `extra-colours-${n}`;
export const SHAG_EXTRA_IDS: string[] = Array.from({ length: SHAG_MAX_EXTRA }, (_, i) => extraColoursId(i + 1));

/** Prix par taille de l'extra « N couleurs en plus » (même prix pour toutes les tailles). */
export const extraColoursPrice = (n: number): Record<string, number> =>
  Object.fromEntries(Object.keys(SHAG_INCLUDED_COLOURS).map((s) => [s, n * EXTRA_COLOUR_PRICE]));

/** Nombre de couleurs en plus porté par un id « extra-colours-N » (0 sinon). */
export const extraColoursCount = (id: string): number => {
  const m = /^extra-colours-(\d+)$/.exec(id);
  return m ? Number(m[1]) : 0;
};

export const extraColoursName = (n: number, lang: "en" | "fr" = "en") =>
  lang === "fr" ? `Couleurs supplémentaires × ${n}` : `Extra colours × ${n}`;

/** Couleurs incluses pour cette taille (undefined : pas de Shag dans cette taille). */
export const shagIncluded = (size: string | null | undefined): number | undefined => SHAG_INCLUDED_COLOURS[String(size ?? "")];

const tokens = (v: string | string[] | null | undefined): string[] =>
  (Array.isArray(v) ? v : String(v ?? "").split(",")).map((s) => s.trim().toLowerCase()).filter(Boolean);

export interface ShagContext {
  style?: string | null;
  size?: string | null;
  /** Couleurs du Shag, tableau ou texte séparé par des virgules. */
  decorationColor?: string | string[] | null;
}

/** Couleurs choisies au-delà des couleurs incluses (0 hors Shag). */
export function shagExtraColourCount(c: ShagContext): number {
  if (c.style !== SHAG_STYLE) return 0;
  const included = shagIncluded(c.size);
  if (included === undefined) return 0;
  return Math.min(SHAG_MAX_EXTRA, Math.max(0, tokens(c.decorationColor).length - included));
}

/** Supplément dû pour ces couleurs : [] ou ["extra-colours-N"]. */
export function shagExtrasFor(c: ShagContext): string[] {
  const n = shagExtraColourCount(c);
  return n > 0 ? [extraColoursId(n)] : [];
}
