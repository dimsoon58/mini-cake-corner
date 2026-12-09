// Gender Reveal (09.12.2026, Mel) : seulement Vanille et Chocolat (normal ou
// sans gluten ; Red Velvet retiré). Vérifié à la validation (create-postfinance-payment) ;
// les commandes déjà enregistrées gardent leur goût. Même liste côté site : src/lib/genderReveal.ts.
// Vaut pour le design « gender-reveal » et pour l'extra admin « gender-reveal ».

export const GENDER_REVEAL_FLAVOR_IDS = [
  "vanilla", "chocolate",
  "vanilla-gf", "chocolate-gf",
];

export function isGenderRevealCake(item: { design?: string | null; extras?: string[] | null }): boolean {
  return item.design === "gender-reveal" || (item.extras ?? []).includes("gender-reveal");
}

/** Message d'erreur si un Gender Reveal a un goût non permis ; null sinon. */
export function genderRevealFlavourError(item: { design?: string | null; extras?: string[] | null; flavors?: string[] | null }): string | null {
  if (!isGenderRevealCake(item)) return null;
  const bad = (item.flavors ?? []).filter((f) => !GENDER_REVEAL_FLAVOR_IDS.includes(f));
  return bad.length ? `GENDER_REVEAL_FLAVOR: flavour ${bad.join(", ")} not available for Gender Reveal` : null;
}
