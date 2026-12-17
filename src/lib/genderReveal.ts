// Gender Reveal (09.12.2026, Mel) : seulement Vanille et Chocolat (normal ou
// sans gluten ; Red Velvet retiré). Les commandes déjà enregistrées gardent
// leur goût. Même liste côté serveur :
// supabase/functions/_shared/gender-reveal.ts — garder en phase.
// Vaut pour le design « gender-reveal » et pour l'extra admin « gender-reveal ».

export const GENDER_REVEAL_FLAVOR_IDS = [
  "vanilla", "chocolate",
  "vanilla-gf", "chocolate-gf",
];

export function isGenderRevealCake(design?: string | null, extras?: readonly string[] | null): boolean {
  return design === "gender-reveal" || (extras ?? []).includes("gender-reveal");
}

/** Le goût est-il permis pour ce gâteau ? (Tout est permis hors Gender Reveal.) */
export function flavourAllowedForDesign(flavourId: string, design?: string | null, extras?: readonly string[] | null): boolean {
  return !isGenderRevealCake(design, extras) || GENDER_REVEAL_FLAVOR_IDS.includes(flavourId);
}
