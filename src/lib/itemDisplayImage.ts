// Shared "what photo represents this order item" resolution — extracted
// from MyOrders.tsx's local itemDisplayImage() (kept there unchanged, this
// is a parallel copy for the admin calendar/order list, which only ever
// have the lean summary fields below, not the full CustomerOrderItem shape
// MyOrders.tsx works with). Same priority order, same fallback images:
//   1. design_image_url — the exact photo the customer picked/was assigned,
//      set at checkout time for every physical product type.
//   2. reference_images[0] — edible_printing's own uploaded artwork.
//   3. A real, representative static photo for that product line — never
//      an emoji standing in for a missing image.
import dotCakesFallback from "@/assets/dot-gallery-1.jpg";
import diyKitFallback from "@/assets/diy-kit-box.jpg";
// 06.11.2026 : plus de photo « par défaut » pour un gâteau sans photo
// enregistrée (c'était bento-gallery-1.jpg, un cœur rétro hors catalogue,
// affiché pour toutes les commandes manuelles). On montre la photo du design
// commandé (catalogue / inspiration), sinon rien (case « Pas de photo »).
import { styles } from "@/data/customization";
import { INSPIRATIONS } from "@/data/inspirations";
import { CHRISTMAS_CAKES, CHRISTMAS_LOGS } from "@/data/christmas";
import heartBombBorderPhoto from "@/assets/design-heart-bomb-border.jpg";
import workshopSignatureFallback from "@/assets/workshop-signature.jpg";
import workshopPaintFallback from "@/assets/workshop-paint.png";
import printingFallback from "@/assets/printing-gallery-1.jpg";

// Every candle model's own photo — same assets as the catalogue picker
// (KitBentoCake.tsx's `candles` array / Candles.tsx's Number Candle picker)
// — so an order line shows the ACTUAL candle the customer chose instead of
// one hardcoded heart image for every "candles" product line regardless of
// what was picked.
import candlePuppy from "@/assets/candle-puppy-new.png";
import candleTeddyBear from "@/assets/candle-teddy-bear-new.png";
import candleCherry from "@/assets/candle-cherry-new.png";
import candleHeart from "@/assets/candle-heart-new.png";
import candleSoccer from "@/assets/candle-soccer-new.png";
import candleBlueCar from "@/assets/candle-blue-car-new.png";
import candleRedCar from "@/assets/candle-red-car-new.png";
import candleYellowCar from "@/assets/candle-yellow-car-new.png";
import candleBlueOmbre from "@/assets/candle-blue-ombre-new.png";
import candlePinkOmbre from "@/assets/candle-pink-ombre-new.png";
import candleSpiralPastel from "@/assets/candle-spiral-pastel-new.png";
import candleShinySpiral from "@/assets/candle-shiny-spiral-new.png";
import candlePinkGoldSpiral from "@/assets/candle-pink-gold-spiral.png";
import candleSilverSpiral from "@/assets/candle-silver-spiral.png";
import candleGoldSpiral from "@/assets/candle-gold-spiral.png";
import candleChampagneSpiral from "@/assets/candle-champagne-spiral.png";
import candleThickSpiral from "@/assets/candle-thick-spiral-new.png";
import candleDaisy from "@/assets/candle-daisy.png";
import candleRibbon from "@/assets/candle-ribbon.png";
import candlePinkCar from "@/assets/candle-pink-car.png";
import candleRainbow from "@/assets/candle-rainbow.png";
import candleNum0 from "@/assets/candle-number-0.png";
import candleNum1 from "@/assets/candle-number-1.png";
import candleNum2 from "@/assets/candle-number-2.png";
import candleNum3 from "@/assets/candle-number-3.png";
import candleNum4 from "@/assets/candle-number-4.png";
import candleNum5 from "@/assets/candle-number-5.png";
import candleNum6 from "@/assets/candle-number-6.png";
import candleNum7 from "@/assets/candle-number-7.png";
import candleNum8 from "@/assets/candle-number-8.png";
import candleNum9 from "@/assets/candle-number-9.png";

// 09.12.2026 : plus de photo « par défaut » pour les bougies. C'était la
// bougie cœur (candle-heart-new.png), montrée pour toute ligne « bougies »
// sans candle_name, donc pour TOUTES les bougies seules des commandes
// manuelles (le serveur n'écrit que le jsonb `candles`) et dans le calendrier
// admin (qui ne passait pas le nom). Sans photo sûre : libellé seul.

// order_items.candle_name's BASE name (before composeCandleName's " – "
// suffix) -> that candle model's own photo. Must stay in sync with the
// `candles` catalogue array in KitBentoCake.tsx (its English `name` field —
// composeCandleName always persists the English name, never the French one,
// see Checkout.tsx).
const CANDLE_NAME_IMAGE: Record<string, string> = {
  "Silver Spiral": candleSilverSpiral,
  "Blue Ombré": candleBlueOmbre,
  "Thick Spiral": candleThickSpiral,
  "Pink Gold Spiral": candlePinkGoldSpiral,
  "Gold Spiral": candleGoldSpiral,
  "Spiral Champagne": candleChampagneSpiral,
  "Shiny Spiral": candleShinySpiral,
  "Pastel Spiral": candleSpiralPastel,
  "Rainbow": candleRainbow,
  "Pink Ombré": candlePinkOmbre,
  "Daisy": candleDaisy,
  "Red Heart": candleHeart,
  "Puppy": candlePuppy,
  "Teddy Bear": candleTeddyBear,
  "Cherry": candleCherry,
  "Ribbon": candleRibbon,
  "Footy Flame": candleSoccer,
  "Pink Car": candlePinkCar,
  "Red Car": candleRedCar,
  "Blue Car": candleBlueCar,
  "Yellow Car": candleYellowCar,
};

// Identifiant du catalogue (order_items.candles[].id) -> photo du modèle.
const CANDLE_ID_IMAGE: Record<string, string> = {
  "silver-spiral": candleSilverSpiral,
  "blue-ombre": candleBlueOmbre,
  "thick-spiral": candleThickSpiral,
  "pink-gold-spiral": candlePinkGoldSpiral,
  "gold-spiral": candleGoldSpiral,
  "spiral-champagne": candleChampagneSpiral,
  "shiny-spiral": candleShinySpiral,
  "spiral-pastel": candleSpiralPastel,
  rainbow: candleRainbow,
  "pink-ombre": candlePinkOmbre,
  daisy: candleDaisy,
  heart: candleHeart,
  puppy: candlePuppy,
  "teddy-bear": candleTeddyBear,
  cherry: candleCherry,
  ribbon: candleRibbon,
  soccer: candleSoccer,
  "pink-car": candlePinkCar,
  "red-car": candleRedCar,
  "blue-car": candleBlueCar,
  "yellow-car": candleYellowCar,
};

const NUMBER_CANDLE_IMAGE: Record<string, string> = {
  "0": candleNum0, "1": candleNum1, "2": candleNum2, "3": candleNum3, "4": candleNum4,
  "5": candleNum5, "6": candleNum6, "7": candleNum7, "8": candleNum8, "9": candleNum9,
};

// candle_name is persisted as "<Base Name>" or "<Base Name> – <suffix>"
// (digits or colours appended by composeCandleName — see
// src/lib/candleCartHelpers.ts). Only the base name identifies which model's
// photo to show; a multi-digit Number Candle line ("Number Candle – 1, 8")
// shows its first digit as the one representative thumbnail.
//
// "Bougie chiffre" (French) is also accepted here — Candles.tsx's standalone
// Number Candle purchase used to persist the UI's localized label instead of
// the English name every other candle model persists, so an order placed
// before that fix has this French string sitting in the database forever.
// Recognising it here means those existing orders show the right photo too,
// not just orders placed after the fix.
export function candleImageFromName(candleName: string | null | undefined): string | null {
  if (!candleName) return null;
  const baseName = candleName.split(" – ")[0].trim();
  if (baseName === "Number Candle" || baseName === "Bougie chiffre") {
    const digit = candleName.match(/\d/)?.[0];
    return digit ? NUMBER_CANDLE_IMAGE[digit] ?? null : null;
  }
  return CANDLE_NAME_IMAGE[baseName] ?? null;
}

/**
 * Photo d'une ligne de bougies, d'après ce qui est enregistré : le jsonb
 * `candles` (site ET commandes manuelles), sinon l'ancien texte `candle_name`.
 * Une photo seulement si TOUTES les bougies de la ligne ont la même photo
 * (même modèle ; pour la bougie chiffre, même chiffre). Les couleurs des
 * spirales n'ont pas de photo à elles : la photo du modèle. Plusieurs
 * modèles ou chiffres différents, ou modèle inconnu : null (libellé seul).
 */
export function candleImageFor(candles: unknown, candleName?: string | null): string | null {
  const list = Array.isArray(candles) ? (candles as Record<string, unknown>[]).filter((c) => c && typeof c === "object" && c.id) : [];
  if (list.length) {
    const images = new Set<string | null>();
    for (const c of list) {
      const id = String(c.id);
      if (id === "number-candle") {
        const digits = Array.isArray(c.digits) && c.digits.length ? (c.digits as unknown[]).map(String) : c.digit ? [String(c.digit)] : [];
        if (!digits.length) images.add(null);
        for (const d of digits) images.add(NUMBER_CANDLE_IMAGE[d] ?? null);
      } else {
        images.add(CANDLE_ID_IMAGE[id] ?? null);
      }
    }
    return images.size === 1 ? [...images][0] : null;
  }
  // Ancienne commande sans jsonb : une photo seulement si le texte ne nomme qu'un modèle.
  if (!candleName) return null;
  // Noms les plus longs d'abord : « Pink Gold Spiral » ne compte pas aussi comme « Gold Spiral ».
  let rest = candleName;
  const distinct: string[] = [];
  for (const n of [...Object.keys(CANDLE_NAME_IMAGE), "Number Candle", "Bougie chiffre"].sort((x, y) => y.length - x.length)) {
    if (rest.includes(n)) { distinct.push(n); rest = rest.split(n).join("§"); }
  }
  if (distinct.length !== 1) return null;
  if (distinct[0] === "Number Candle" || distinct[0] === "Bougie chiffre") {
    const digits = [...new Set(candleName.match(/\d/g) ?? [])];
    return digits.length === 1 ? NUMBER_CANDLE_IMAGE[digits[0]] ?? null : null;
  }
  return CANDLE_NAME_IMAGE[distinct[0]] ?? null;
}

// Photo du catalogue pour un design enregistré (order_items.design).
// Heart Bomb « [Preferred design: Option 2] » = photo avec bordures.
export function designCatalogueImage(design: string | null | undefined, comment?: string | null): string | null {
  const d = String(design ?? "").trim();
  if (!d) return null;
  const insp = INSPIRATIONS.find((i) => i.id === d);
  if (insp) return insp.src;
  // Noël : photo du modèle (une commande manuelle n'enregistre pas de photo).
  const noel = CHRISTMAS_CAKES.find((c) => c.id === d) ?? CHRISTMAS_LOGS.find((b) => b.id === d);
  if (noel) return noel.image;
  if (d === "heart-bomb" && /\[Preferred design: Option 2\]/.test(comment ?? "")) return heartBombBorderPhoto;
  return styles.find((s) => s.id === d)?.image ?? null;
}

export interface DisplayImageItem {
  product: string;
  design?: string | null;
  comment?: string | null;
  designImageUrl?: string | null;
  referenceImages?: string[] | null;
  workshopType?: string | null;
  candleName?: string | null;
  candles?: unknown;          // order_items.candles (jsonb)
}

export function itemDisplayImage(item: DisplayImageItem): string | null {
  if (item.designImageUrl) return item.designImageUrl;
  if (item.product === "edible_printing" && item.referenceImages?.length) {
    return item.referenceImages[0];
  }
  switch (item.product) {
    case "dot_cakes": return dotCakesFallback;
    case "diy_kit": return diyKitFallback;
    case "candles": return candleImageFor(item.candles, item.candleName);
    case "bento_cake":
    case "rectangle_cake": return designCatalogueImage(item.design, item.comment);
    case "christmas_log": return designCatalogueImage(item.design, item.comment);
    case "edible_printing": return printingFallback;
    case "workshop": return item.workshopType === "paint" ? workshopPaintFallback : workshopSignatureFallback;
    default: return null;
  }
}
