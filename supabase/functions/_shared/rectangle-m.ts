// The Rectangle Cake M (02.12.2026, Mel) : 40 parts, 25 × 30 cm, hauteur 13 cm.
// Taille "rectangle-40" du produit rectangle_cake. Le L garde son identifiant
// "rectangle" et, dans les documents (e-mails, factures), son libellé
// « Rectangle » : les anciennes factures restent identiques.
// Prix : _shared/pricing.ts (CAKE_SIZES / CAKE_FLAVORS / CAKE_DESIGNS).
// Libellés site : src/data/sizeInfo.ts + src/lib/orderLabels.ts — garder en phase.

export const RECTANGLE_M_SIZE = "rectangle-40";
export const RECTANGLE_M_LABEL_FR = "Rectangle M · 40 parts";
export const RECTANGLE_M_LABEL_EN = "Rectangle M · 40 servings";

// Noms publics des designs (Catalog.tsx), pour un libellé lisible
// « Retro Cake – Rectangle M · 40 parts » au lieu de l'identifiant brut.
export const CAKE_DESIGN_NAMES: Record<string, string> = {
  "normal-without-border": "Normal Without Border",
  "normal-with-border": "Normal With Border",
  "gender-reveal": "Gender Reveal",
  "printed-picture": "Printed Pictures / Logo",
  "custom-drawing": "Drawing",
  "heart-bomb": "Heart Bomb",
  "retro-vintage": "Retro Cake",
  "butterfly-garden": "Butterfly Garden",
  "roses-please": "Roses Please",
  gems: "Gems",
  "rainbow-cake": "Rainbow Cake",
  "shag-cake": "Shag Cake",
  "golden-cake": "Golden Cake",
  "retro-ribbons-glitter": "Retro × Glitter in the Air",
  "pearl-border-retro": "Pearl Border × Retro Decoration",
  "rectangle-signature": "Signature Rectangle Cake",
  "rectangle-flowers": "Flowers Rectangle Cake",
  "rectangle-raspberries": "Raspberries Rectangle Cake",
};

/** « Retro Cake – » devant le libellé d'un Rectangle M ; "" pour toute autre taille (documents historiques inchangés). */
export function rectangleMDesignPrefix(item: { size?: string | null; design?: string | null }): string {
  if (item.size !== RECTANGLE_M_SIZE || !item.design) return "";
  const name = CAKE_DESIGN_NAMES[item.design];
  return name ? `${name} – ` : "";
}
