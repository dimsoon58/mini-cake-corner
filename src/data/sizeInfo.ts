/* Nombre de parts et diametre pour chaque taille de gateau.
   Utilise partout sur le site, dans les infobulles et sous les options. */
export interface SizeInfo {
  en: string;
  fr: string;
}

export const sizeInfo: Record<string, SizeInfo> = {
  bento: { en: "2–4 servings · 10 cm diameter", fr: "2 à 4 personnes · 10 cm de diamètre" },
  retro: { en: "2–4 servings · 10 cm diameter", fr: "2 à 4 personnes · 10 cm de diamètre" },
  medium: { en: "8–10 servings · 15 cm diameter", fr: "8 à 10 personnes · 15 cm de diamètre" },
  large: { en: "18–22 servings · 20 cm diameter", fr: "18 à 22 personnes · 20 cm de diamètre" },
  // Rectangle M (02.12.2026) ; la dimension réelle du L reste à confirmer.
  "rectangle-40": { en: "Approx. 40 servings · 25 × 30 cm · 13 cm high", fr: "Env. 40 parts · 25 × 30 cm · hauteur 13 cm" },
  rectangle: { en: "Approx. 60 servings", fr: "Env. 60 parts" },
};

/* Recapitulatif complet, pour les infobulles */
export const sizeInfoSummary = {
  en: "Small (Bento Box or Retro Box): 2–4 servings, 10 cm · Medium: 8–10 servings, 15 cm · Large: 18–22 servings, 20 cm",
  fr: "Petit (Bento Box ou Retro Box) : 2 à 4 personnes, 10 cm · Moyen : 8 à 10 personnes, 15 cm · Large : 18 à 22 personnes, 20 cm",
};
