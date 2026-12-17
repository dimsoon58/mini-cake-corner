// The Rectangle Cake M (02.12.2026, Mel) : 40 parts, 25 × 30 cm, hauteur 13 cm.
// Taille "rectangle-40" du produit rectangle_cake (le L reste "rectangle").
// Prix serveur (seuls à faire foi) : supabase/functions/_shared/pricing.ts —
// tests/test_rectangle_m.mjs vérifie que ces tables restent en phase.
// En M : forme rectangulaire imposée, aucun extra, ni doré, ni sans gluten
// (tarifs non validés).

export const RECTANGLE_M_SIZE = "rectangle-40";
export const RECTANGLE_L_SIZE = "rectangle";
export const RECTANGLE_M_BASE_PRICE = 350;

/** Les deux tailles du produit rectangle_cake. */
export const isRectangleSize = (size: string | null | undefined): boolean =>
  size === RECTANGLE_L_SIZE || size === RECTANGLE_M_SIZE;

/** Supplément design en Rectangle M (20 designs). */
export const RECTANGLE_M_DESIGN_PRICES: Record<string, number> = {
  "normal-without-border": 0,
  "normal-with-border": 0,
  "gender-reveal": 15,
  "printed-picture": 15,
  "custom-drawing": 20,
  "heart-bomb": 25,
  "retro-vintage": 30,
  "butterfly-garden": 30,
  "roses-please": 35,
  gems: 35,
  "rainbow-cake": 40,
  "shag-cake": 45,
  "golden-cake": 50,
  "retro-ribbons-glitter": 55,
  "pearl-border-retro": 140,
  "rectangle-signature": 30,
  "rectangle-flowers": 45,
  "rectangle-raspberries": 60,
  "raspberry-cloud": 20,
  "ruby-sparkle": 23,
};

/** Supplément parfum en Rectangle M (une fois par gâteau). */
export const RECTANGLE_M_FLAVOR_PRICES: Record<string, number> = {
  vanilla: 0, "red-velvet": 0, chocolate: 0,
  "chocolate-lovers": 15, "dark-berrylicious": 15, "white-berrylicious": 15, "salted-caramel": 15, "lemon-curd": 15,
  "chocolate-lover-berrylicious": 20, tiramisu: 20, praline: 20, "passion-fruit": 20,
};
