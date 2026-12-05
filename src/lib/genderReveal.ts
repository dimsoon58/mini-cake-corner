// Gender Reveal (05.12.2026, Mel) : seulement Vanille, Red Velvet, Chocolat,
// en normal ou sans gluten. Même liste côté serveur :
// supabase/functions/_shared/gender-reveal.ts — garder en phase.
// Vaut pour le design « gender-reveal » et pour l'extra admin « gender-reveal ».

export const GENDER_REVEAL_FLAVOR_IDS = [
  "vanilla", "red-velvet", "chocolate",
  "vanilla-gf", "red-velvet-gf", "chocolate-gf",
];

export function isGenderRevealCake(design?: string | null, extras?: readonly string[] | null): boolean {
  return design === "gender-reveal" || (extras ?? []).includes("gender-reveal");
}

/** Le goût est-il permis pour ce gâteau ? (Tout est permis hors Gender Reveal.) */
export function flavourAllowedForDesign(flavourId: string, design?: string | null, extras?: readonly string[] | null): boolean {
  return !isGenderRevealCake(design, extras) || GENDER_REVEAL_FLAVOR_IDS.includes(flavourId);
}
