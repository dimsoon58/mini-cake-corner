// Option Gold (peinture dorée), 01.12.2026 (Mel).
//   • Couleur du texte « Gold » sur tous les designs du catalogue : supplément
//     « Texte doré » selon la taille (seulement s'il y a un texte).
//   • Heart Bomb, couleur des cœurs « Gold » : supplément « Cœurs dorés »
//     selon la taille.
//   • Les deux s'additionnent.
// Les deux suppléments sont des extras automatiques (« gold-text »,
// « gold-hearts ») : ils suivent la couleur choisie, ne se cochent jamais à
// la main, et apparaissent comme les autres suppléments (panier,
// récapitulatif, e-mails, facture). Mêmes prix côté serveur :
// supabase/functions/_shared/pricing.ts (GOLD_*) — garder les deux en phase.

export const GOLD_COLOUR_ID = "gold";
export const GOLD_COLOUR = { id: GOLD_COLOUR_ID, name: "Gold", color: "#D4AF37" };

export const GOLD_TEXT_EXTRA = "gold-text";
export const GOLD_HEARTS_EXTRA = "gold-hearts";
export const GOLD_EXTRA_IDS = [GOLD_TEXT_EXTRA, GOLD_HEARTS_EXTRA];

export const GOLD_TEXT_PRICE: Record<string, number> = { bento: 2, retro: 2, medium: 3, large: 4, rectangle: 5 };
export const GOLD_HEARTS_PRICE: Record<string, number> = { bento: 2, retro: 3, medium: 6, large: 8, rectangle: 20 };

export const HEART_BOMB_STYLE = "heart-bomb";

/** Libellé de l'option dans les sélecteurs. */
export const goldOptionLabel = (lang: "en" | "fr") => (lang === "fr" ? "Or (peinture dorée)" : "Gold (gold paint)");

const tokens = (v: string | string[] | null | undefined): string[] =>
  (Array.isArray(v) ? v : String(v ?? "").split(",")).map((s) => s.trim().toLowerCase()).filter(Boolean);

export interface GoldContext {
  style?: string | null;
  textColor?: string | null;
  cakeText?: string | null;
  /** Ids des couleurs du design (« gold », « border-pink »…), tableau ou texte séparé par des virgules. */
  decorationColor?: string | string[] | null;
}

/** Suppléments dorés dus pour ces choix (ordre fixe : texte, puis cœurs). */
export function goldExtrasFor(c: GoldContext): string[] {
  const out: string[] = [];
  if (String(c.textColor ?? "").trim().toLowerCase() === GOLD_COLOUR_ID && String(c.cakeText ?? "").trim()) out.push(GOLD_TEXT_EXTRA);
  if (c.style === HEART_BOMB_STYLE && tokens(c.decorationColor).includes(GOLD_COLOUR_ID)) out.push(GOLD_HEARTS_EXTRA);
  return out;
}

/** Les extras choisis, avec les suppléments dorés remis à jour selon les couleurs. */
export function withGoldExtras(extras: string[] | null | undefined, c: GoldContext): string[] {
  return [...(extras ?? []).filter((id) => !GOLD_EXTRA_IDS.includes(id)), ...goldExtrasFor(c)];
}

export const goldExtraPrice = (extraId: string, size: string | null | undefined): number =>
  (extraId === GOLD_TEXT_EXTRA ? GOLD_TEXT_PRICE : extraId === GOLD_HEARTS_EXTRA ? GOLD_HEARTS_PRICE : {})[String(size ?? "")] ?? 0;

/** Le doré existe-t-il dans cette taille ? (Rectangle M : pas de tarif validé → non proposé.) */
export const goldAvailableFor = (extraId: string, size: string | null | undefined): boolean =>
  (extraId === GOLD_TEXT_EXTRA ? GOLD_TEXT_PRICE : extraId === GOLD_HEARTS_EXTRA ? GOLD_HEARTS_PRICE : {})[String(size ?? "")] !== undefined;
