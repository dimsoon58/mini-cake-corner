// Gender Reveal (05.12.2026, Mel) : seulement Vanille, Red Velvet, Chocolat,
// en normal ou sans gluten. Même liste côté site : src/lib/genderReveal.ts.
// Vaut pour le design « gender-reveal » et pour l'extra admin « gender-reveal ».

export const GENDER_REVEAL_FLAVOR_IDS = [
  "vanilla", "red-velvet", "chocolate",
  "vanilla-gf", "red-velvet-gf", "chocolate-gf",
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
