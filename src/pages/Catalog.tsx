import { digitOptionLabel, digitSoldOut, soldOutDigitsNotice } from "@/lib/numberCandleStock";
import { flavourAllowedForDesign } from "@/lib/genderReveal";
import { useState, useRef, useEffect, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import CustomRequestForm from "@/components/CustomRequestForm";
import { INSPIRATIONS as inspirationItems } from "@/data/inspirations";
import { format } from "date-fns";
import useEmblaCarousel from "embla-carousel-react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog as Sheet,
  DialogContent as SheetContent,
  DialogHeader as SheetHeader,
  DialogTitle as SheetTitle,
  DialogDescription as SheetDescription,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectGroup, SelectLabel, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { ShoppingBag, Upload, X, Plus, Minus, ChevronDown, ChevronUp, CalendarIcon, Info } from "lucide-react";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import Layout from "@/components/Layout";
import ExtraImageLightbox from "@/components/ExtraImageLightbox";
import { GlutenFreeToggle } from "@/components/GlutenFreeToggle";
import { PriceSummaryBar, PriceSummaryPanel, type PriceLine } from "@/components/PriceSummary";
import { allergenMap, AllergenNotice } from "@/data/allergens";
import { getExcludedExtras, designAllowedExtras, extraGroups, extraDescriptions, styleNamesFr } from "@/data/customization";
import { RibbonStainNotice } from "@/components/RibbonStainNotice";
import { useCart } from "@/context/CartContext";
import type { CandleSelection } from "@/context/CartContext";
import { NUMBER_CANDLE_ID, NUMBER_CANDLE_PRICE, NUMBER_CANDLE_DIGITS, priceCandleSelection, getSimpleCandleQty, changeSimpleCandleQty, upsertCandleSelection, removeCandleSelection } from "@/lib/candleCartHelpers";
import { ColorFamilyCandleCard, FAMILY_CANDLE_COLORS } from "@/components/ColorFamilyCandleCard";
import { useToast } from "@/hooks/use-toast";
import { useLang } from "@/context/LanguageContext";
import { MULTI_DATE_FULFILLMENT_ENABLED } from "@/lib/featureFlags";
import { isOrderDateDisabled, expressCalendarNotice } from "@/lib/orderDates";
import { OrderCalendar } from "@/components/ExpressDateNotice";
import { sizeInfo, sizeInfoSummary } from "@/data/sizeInfo";
import { flavorDescMap } from "@/data/flavorDesc";
import { supabase } from "@/integrations/supabase/client";
// @ts-ignore
import "@fontsource/dancing-script";

// Candle images
import candlePuppy from "@/assets/candle-puppy-new.png";
import candlePinkCar from "@/assets/candle-pink-car.png";
import candleSoccer from "@/assets/candle-soccer-new.png";
import candleCherry from "@/assets/candle-cherry-new.png";
import candleTeddyBear from "@/assets/candle-teddy-bear-new.png";
import candleDaisy from "@/assets/candle-daisy.png";
import candleRibbon from "@/assets/candle-ribbon.png";
import candlePinkOmbre from "@/assets/candle-pink-ombre-new.png";
import candleBlueOmbre from "@/assets/candle-blue-ombre-new.png";
import candleThickSpiral from "@/assets/candle-thick-spiral-new.png";
import candleSpiralPastel from "@/assets/candle-spiral-pastel-new.png";
import candleShinySpiral from "@/assets/candle-shiny-spiral-new.png";
import candlePinkGoldSpiral from "@/assets/candle-pink-gold-spiral.png";
import candleSilverSpiral from "@/assets/candle-silver-spiral.png";
import candleGoldSpiral from "@/assets/candle-gold-spiral.png";
import candleChampagneSpiral from "@/assets/candle-champagne-spiral.png";
import candleRainbow from "@/assets/candle-rainbow.png";
import candleRedCar from "@/assets/candle-red-car-new.png";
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
const NUMBER_CANDLE_IMAGES_CATALOG: Record<string, string> = {
  "0": candleNum0, "1": candleNum1, "2": candleNum2,
  "3": candleNum3, "4": candleNum4, "5": candleNum5,
  "6": candleNum6, "7": candleNum7, "8": candleNum8,
  "9": candleNum9,
};
import candleBlueCar from "@/assets/candle-blue-car-new.png";
import candleYellowCar from "@/assets/candle-yellow-car-new.png";
import candleHeart from "@/assets/candle-heart-new.png";
import designRetroCake from "@/assets/design-retro-cake-new.jpg";
import retroCake1 from "@/assets/retro-cake-1.jpg";
import retroCake2 from "@/assets/retro-cake-2.jpg";
import retroCake3 from "@/assets/retro-cake-3.jpg";
import designRetroGlitter from "@/assets/design-retro-glitter-new.jpg";
import designRainbowCake from "@/assets/design-rainbow-cake-new.jpg";
import designShagCake from "@/assets/design-shag-cake-new.jpg";
import designShagCake2 from "@/assets/design-shag-cake-2.jpg";
import designGemsWithoutBorder from "@/assets/design-gems-without-border.png";
import designGemsWithBorder from "@/assets/design-gems-with-border.png";
import shagCake1 from "@/assets/shag-cake-1.jpg";
import shagCake2 from "@/assets/shag-cake-2.jpg";
import shagCake3 from "@/assets/shag-cake-3.jpg";
import designGoldLeaves from "@/assets/design-gold-leaves-new.webp";
import designGoldenCake from "@/assets/design-golden-cake.jpg";
import designScatteredPearls from "@/assets/design-scattered-pearls-new.jpg";
import designPearlBorders from "@/assets/design-pearl-borders-new.jpg";
import designCherries from "@/assets/design-cherries-new.webp";
import designGlitterCherries from "@/assets/design-glitter-cherries-new.jpg";
import designRibbons from "@/assets/design-ribbons-new.jpg";
import retroRibbons1 from "@/assets/retro-ribbons-1.jpg";
import retroRibbons2 from "@/assets/retro-ribbons-2.jpg";
import designGlitterCake from "@/assets/design-glitter-cake-new.jpg";
import extraGlitter from "@/assets/extra-glitter-new.jpg";
import designGlitterInAir from "@/assets/design-glitter-in-air-new.jpg";
import designHeartBomb from "@/assets/design-heart-bomb-new.jpg";
import designHeartBombBorder from "@/assets/design-heart-bomb-border.jpg";
import designGenderReveal from "@/assets/design-gender-reveal-new.jpg";
import genderReveal2 from "@/assets/gender-reveal-2.jpg";
import genderReveal3 from "@/assets/gender-reveal-3.jpg";
import designPrintedPicture from "@/assets/design-printed-picture-new.jpg";
import printedPicture1 from "@/assets/printed-picture-1.jpg";
import designDrawing from "@/assets/design-drawing-new.jpg";
import drawing1 from "@/assets/drawing-1.jpg";
import designRosesPlease from "@/assets/design-roses-please-new.jpg";
import rectangleCake from "@/assets/home-cat-rectangle.jpg";
// Vignette de taille Rectangle M (09.12.2026) : boîte transparente au ruban rouge.
import boxRectangleM from "@/assets/box-rectangle-m.webp";
import rectangleSignature from "@/assets/rectangle-signature.jpg";
import rectangleRaspberries from "@/assets/rectangle-raspberries.jpg";
import rectangleRaspberries2 from "@/assets/rectangle-raspberries-2.png";
import rectangleFlowers from "@/assets/rectangle-flowers.jpg";
import designRosesPlease2 from "@/assets/design-roses-please-2.jpg";
import designRosesPlease3 from "@/assets/design-roses-please-3.jpg";
import designButterflyGarden from "@/assets/design-butterfly-garden-new.jpg";
import designButterflyGarden2 from "@/assets/design-butterfly-garden-2.jpg";
import designPearlNumber from "@/assets/design-pearl-number-new.jpg";
import styleNormalWithBorder from "@/assets/style-normal-with-border.jpg";
import styleNormalWithBorder2 from "@/assets/design-normal-with-border-2.jpg";
import styleNormalWithoutBorder from "@/assets/style-normal-without-border.jpg";
import styleNormalWithoutBorder2 from "@/assets/style-normal-without-border-2.jpg";
import extraSprinkles from "@/assets/extra-sprinkles-new2.jpg";
import extraCherries from "@/assets/extra-cherries-new.jpg";
import extraGlitterCherries from "@/assets/extra-glitter-cherries-new.jpg";
import extraGoldLeaves from "@/assets/extra-gold-leaves.png";
import extraHeart from "@/assets/extra-heart.webp";
import extraRetro from "@/assets/extra-retro.png";
import extraDrawing from "@/assets/extra-drawing.png";
import extraPrintedPicture from "@/assets/extra-printed-picture.png";
import extraButterfly from "@/assets/extra-butterfly-new.jpg";
import extraRibbons from "@/assets/extra-ribbons-new.jpg";
import designSprinklesWithBorder from "@/assets/design-sprinkles-with-border.jpg";

// Flavor images
import flavorVanilla from "@/assets/flavor-vanilla.png";
import flavorRedVelvet from "@/assets/flavor-red-velvet.png";
import flavorChocolate from "@/assets/flavor-chocolate.png";
import flavorChocolateLovers from "@/assets/flavor-chocolate-lovers.png";
import flavorChocolateLoverBerrylicious from "@/assets/flavor-chocolate-lover-berrylicious.png";
import flavorDarkBerrylicious from "@/assets/flavor-dark-berrylicious.png";
import flavorWhiteBerrylicious from "@/assets/flavor-white-berrylicious.png";
import flavorSaltedCaramel from "@/assets/flavor-salted-caramel.png";
import flavorLemonCurd from "@/assets/flavor-lemon-curd.png";
import flavorTiramisu from "@/assets/flavor-tiramisu.png";
import flavorPraline from "@/assets/flavor-praline.png";
import flavorPistachio from "@/assets/flavor-pistachio.png";
import flavorPassionFruit from "@/assets/flavor-passion-fruit.png";

// Box images
import boxBento from "@/assets/box-bento.png";
import boxRetro from "@/assets/box-retro.png";
import boxMedium from "@/assets/box-medium.png";
import boxLarge from "@/assets/box-large.png";
import bentoGallery1 from "@/assets/bento-gallery-1.jpg";
import bentoGallery2 from "@/assets/bento-gallery-2.jpg";
import bentoGallery3 from "@/assets/bento-gallery-3.jpg";
import bentoGallery4 from "@/assets/bento-gallery-4.jpg";
import bentoGallery5 from "@/assets/bento-gallery-5.jpg";
import bentoGallery6 from "@/assets/bento-gallery-6.jpg";
import bentoGallery7 from "@/assets/bento-gallery-7.jpg";
import bentoGallery8 from "@/assets/bento-gallery-8.jpg";
import bentoGallery9 from "@/assets/bento-gallery-9.jpg";
import bentoGallery10 from "@/assets/bento-gallery-10.jpg";
import bentoGallery11 from "@/assets/bento-gallery-11.jpg";
import bentoGallery12 from "@/assets/bento-gallery-12.jpg";
import bentoGallery13 from "@/assets/bento-gallery-13.jpg";
import bentoGallery14 from "@/assets/bento-gallery-14.jpg";
import bentoGallery15 from "@/assets/bento-gallery-15.jpg";
import bentoGallery16 from "@/assets/bento-gallery-16.jpg";
import bentoGallery17 from "@/assets/bento-gallery-17.jpg";
import { colourFr, extraNameFr, textStyleFr } from "@/data/catalogLabelsFr";
import { GOLD_COLOUR, GOLD_HEARTS_EXTRA, GOLD_TEXT_EXTRA, HEART_BOMB_STYLE, goldAvailableFor, goldExtraPrice, goldExtrasFor, goldOptionLabel } from "@/lib/goldOptions";
import { darkColourExtrasFor, darkColourName, darkColourPrice, colourExtrasFor, colourRuleFor, colourUsage, extraColoursCount, extraColoursName, textColourAllowed, textColourIsNew, type ColourContext } from "@/lib/colourRules";
import { isRetiredColour } from "@/lib/retiredColours";
import { RECTANGLE_M_BASE_PRICE, RECTANGLE_M_SIZE, isRectangleSize } from "@/lib/rectangleM";
import { useSeo } from "@/hooks/useSeo";

const allBaseColorsList = [
  { id: "white", name: "White", color: "#FFFFFF" },
  { id: "cream", name: "Cream", color: "#FFF8E7" },
  { id: "pastel-pink", name: "Pastel Pink", color: "#FFE4EC" },
  { id: "pink", name: "Pink", color: "#FFC0CB" },
  { id: "dark-pink", name: "Dark Pink", color: "#DE4489" },
  { id: "dark-red", name: "Red", color: "#CB2A1D" },
  { id: "burgundy", name: "Burgundy", color: "#800020" },
  { id: "pastel-yellow", name: "Pastel Yellow", color: "#FDFD96" },
  { id: "yellow", name: "Yellow", color: "#FFD700" },
  { id: "pastel-orange", name: "Pastel Orange", color: "#F5BE6A" },
  { id: "orange", name: "Orange", color: "#EE7C3A" },
  { id: "mint-green", name: "Pastel Green", color: "#87C895" },
  { id: "green", name: "Green", color: "#429356" },
  { id: "forest-green", name: "Forest Green", color: "#14532D" },
  { id: "baby-blue", name: "Pastel Blue", color: "#C7E4F8" },
  { id: "sky-blue", name: "Sky Blue", color: "#70B8EC" },
  { id: "blue", name: "Blue", color: "#3C88C9" },
  { id: "midnight-blue", name: "Midnight Blue", color: "#122B6D" },
  { id: "lavender", name: "Lavender", color: "#E6E6FA" },
  { id: "plum", name: "Plum", color: "#8E4585" },
  { id: "light-brown", name: "Light Brown", color: "#C4A484" },
  { id: "dark-brown", name: "Dark Brown", color: "#654321" },
  { id: "black", name: "Black", color: "#000000" },
];
// Couleurs retirées (10.12.2026) : plus proposées.
const baseColors = allBaseColorsList.filter((c) => !isRetiredColour(c.id));

// Colour IDs considered "dark" — triggers the lip-stain contextual notice
const DARK_COLOR_IDS = new Set([
  "dark-pink", "dark-red", "burgundy", "forest-green",
  "midnight-blue", "plum", "dark-brown", "black",
  "wine-red",
]);

const sizes = [
  { id: "bento", name: "Bento Box", price: 40, image: boxBento },
  { id: "retro", name: "Retro Box", price: 40, image: boxRetro },
  { id: "medium", name: "Medium", price: 85, image: boxMedium },
  { id: "large", name: "Large", price: 165, image: boxLarge },
  // The Rectangle Cake : M (02.12.2026) et L (le grand rectangle, id "rectangle" inchangé).
  { id: RECTANGLE_M_SIZE, name: "Rectangle M · 40 servings", price: RECTANGLE_M_BASE_PRICE, image: boxRectangleM },
  { id: "rectangle", name: "Rectangle L · 60 servings", price: 450, image: rectangleCake },
];

const shapes = [
  { id: "round", name: "Round", extraPrice: { bento: 0, retro: 0, medium: 0, large: 0, rectangle: 0, [RECTANGLE_M_SIZE]: 0 } },
  { id: "heart", name: "Heart", extraPrice: { bento: 3, retro: 3, medium: 5, large: 5 } },
];

const flavors = [
  { id: "vanilla", name: "Vanilla", image: flavorVanilla, extraPrice: { bento: 0, retro: 0, medium: 0, large: 0, rectangle: 0, [RECTANGLE_M_SIZE]: 0 } },
  { id: "red-velvet", name: "Red Velvet", image: flavorRedVelvet, extraPrice: { bento: 0, retro: 0, medium: 0, large: 0, rectangle: 0, [RECTANGLE_M_SIZE]: 0 } },
  { id: "chocolate", name: "Chocolate", image: flavorChocolate, extraPrice: { bento: 0, retro: 0, medium: 0, large: 0, rectangle: 0, [RECTANGLE_M_SIZE]: 0 } },
  { id: "chocolate-lovers", name: "Chocolate Lovers", image: flavorChocolateLovers, extraPrice: { bento: 2, retro: 2, medium: 5, large: 10, rectangle: 20, [RECTANGLE_M_SIZE]: 15 } },
  { id: "chocolate-lover-berrylicious", name: "Chocolate Lover x Berrylicious", image: flavorChocolateLoverBerrylicious, extraPrice: { bento: 4, retro: 4, medium: 10, large: 15, rectangle: 30, [RECTANGLE_M_SIZE]: 20 } },
  { id: "dark-berrylicious", name: "Dark Berrylicious", image: flavorDarkBerrylicious, extraPrice: { bento: 2, retro: 2, medium: 5, large: 10, rectangle: 20, [RECTANGLE_M_SIZE]: 15 } },
  { id: "white-berrylicious", name: "White Berrylicious", image: flavorWhiteBerrylicious, extraPrice: { bento: 2, retro: 2, medium: 5, large: 10, rectangle: 20, [RECTANGLE_M_SIZE]: 15 } },
  { id: "salted-caramel", name: "Salted Butter Caramel", image: flavorSaltedCaramel, extraPrice: { bento: 2, retro: 2, medium: 5, large: 10, rectangle: 20, [RECTANGLE_M_SIZE]: 15 } },
  { id: "lemon-curd", name: "Lemon Curd", image: flavorLemonCurd, extraPrice: { bento: 2, retro: 2, medium: 5, large: 10, rectangle: 20, [RECTANGLE_M_SIZE]: 15 } },
  { id: "tiramisu", name: "Tiramisu", image: flavorTiramisu, extraPrice: { bento: 4, retro: 4, medium: 10, large: 15, rectangle: 30, [RECTANGLE_M_SIZE]: 20 } },
  { id: "praline", name: "Praline Obsession", image: flavorPraline, extraPrice: { bento: 4, retro: 4, medium: 10, large: 15, rectangle: 30, [RECTANGLE_M_SIZE]: 20 } },
  { id: "pistachio-lovers", name: "Pistachio Lovers", image: flavorPistachio, extraPrice: { bento: 4, retro: 4, medium: 10, large: 15, rectangle: 30 } },
  { id: "passion-fruit", name: "Passion Fruit", image: flavorPassionFruit, extraPrice: { bento: 4, retro: 4, medium: 10, large: 15, rectangle: 30, [RECTANGLE_M_SIZE]: 20 } },
  { id: "vanilla-gf", name: "Vanilla Gluten-Free", image: flavorVanilla, extraPrice: { bento: 4, retro: 4, medium: 10, large: 15, rectangle: 30 } },
  { id: "red-velvet-gf", name: "Red Velvet Gluten-Free", image: flavorRedVelvet, extraPrice: { bento: 4, retro: 4, medium: 10, large: 15, rectangle: 30 } },
  { id: "chocolate-gf", name: "Chocolate Gluten-Free", image: flavorChocolate, extraPrice: { bento: 4, retro: 4, medium: 10, large: 15, rectangle: 30 } },
  { id: "chocolate-gf-berrylicious", name: "Chocolate GF × Berrylicious", image: flavorDarkBerrylicious, extraPrice: { bento: 6, retro: 6, medium: 15, large: 25, rectangle: 50 } },
  { id: "vanilla-gf-berrylicious", name: "Vanilla GF × Berrylicious", image: flavorWhiteBerrylicious, extraPrice: { bento: 6, retro: 6, medium: 15, large: 25, rectangle: 50 } },
  { id: "lemon-curd-gf", name: "Lemon Curd Gluten-free", image: flavorLemonCurd, extraPrice: { bento: 6, retro: 6, medium: 15, large: 25, rectangle: 50 } },
  { id: "chocolate-lovers-gf", name: "Chocolate Lovers Gluten-free", image: flavorChocolateLovers, extraPrice: { bento: 6, retro: 6, medium: 15, large: 25, rectangle: 50 } },
  // { id: "orange-blossom-gf", name: "Orange Blossom Gluten-free", image: flavorVanilla, extraPrice: { bento: 8, retro: 8, medium: 20, large: 30, rectangle: 60 } }, // hidden
  { id: "pistachio-gf", name: "Pistachio Gluten-free", image: flavorPistachio, extraPrice: { bento: 8, retro: 8, medium: 20, large: 30, rectangle: 60 } },
  { id: "tiramisu-gf", name: "Tiramisu Gluten-free", image: flavorTiramisu, extraPrice: { bento: 8, retro: 8, medium: 20, large: 30, rectangle: 60 } },
  { id: "passion-fruit-gf", name: "Passion Fruit Gluten-free", image: flavorPassionFruit, extraPrice: { bento: 8, retro: 8, medium: 20, large: 30, rectangle: 60 } },
  { id: "praline-gf", name: "Praline Gluten-free", image: flavorPraline, extraPrice: { bento: 8, retro: 8, medium: 20, large: 30, rectangle: 60 } },
];

// Menu grouping only — purely a display concern, independent from the
// per-flavor extraPrice values above, which are untouched.
const STANDARD_FLAVOR_IDS = ["vanilla", "red-velvet", "chocolate"];
const PREMIUM_FLAVOR_IDS = ["chocolate-lovers", "dark-berrylicious", "white-berrylicious", "salted-caramel", "lemon-curd"];
const DELUXE_FLAVOR_IDS = ["chocolate-lover-berrylicious", "tiramisu", "praline", "passion-fruit"];
const GF_STANDARD_FLAVOR_IDS = ["vanilla-gf", "red-velvet-gf", "chocolate-gf"];
const GF_PREMIUM_FLAVOR_IDS = ["chocolate-gf-berrylicious", "vanilla-gf-berrylicious", "lemon-curd-gf", "chocolate-lovers-gf"];
const GF_DELUXE_FLAVOR_IDS = ["tiramisu-gf", "passion-fruit-gf", "praline-gf"]; // orange-blossom-gf hidden

const standardFlavors = flavors.filter((f) => STANDARD_FLAVOR_IDS.includes(f.id));
const premiumFlavors = flavors.filter((f) => PREMIUM_FLAVOR_IDS.includes(f.id));
const deluxeFlavors = flavors.filter((f) => DELUXE_FLAVOR_IDS.includes(f.id));
const glutenFreeStandardFlavors = flavors.filter((f) => GF_STANDARD_FLAVOR_IDS.includes(f.id));
const glutenFreePremiumFlavors = flavors.filter((f) => GF_PREMIUM_FLAVOR_IDS.includes(f.id));
const glutenFreeDeluxeFlavors = flavors.filter((f) => GF_DELUXE_FLAVOR_IDS.includes(f.id));
const GLUTEN_FREE_FLAVOR_IDS = [...GF_STANDARD_FLAVOR_IDS, ...GF_PREMIUM_FLAVOR_IDS, ...GF_DELUXE_FLAVOR_IDS];

const candles = [
  // Single ordered list (Blue Ombré, Thick Spiral, Shiny Spiral, Pastel Spiral, Rainbow, Pink Ombré, Daisy, Red Heart, then the rest)
  { id: "silver-spiral", name: "Silver Spiral", image: candleSilverSpiral, imageClassName: "h-40 w-40 scale-[1.6]", unitPrice: 1, hasPack: true, packSize: 6, packPrice: 5 },
  { id: "blue-ombre", name: "Blue Ombré", image: candleBlueOmbre, unitPrice: 1, hasPack: true, packSize: 6, packPrice: 5 },
  { id: "thick-spiral", name: "Thick Spiral", image: candleThickSpiral, unitPrice: 2, hasPack: true, packSize: 6, packPrice: 10 },
  { id: "pink-gold-spiral", name: "Pink Gold Spiral", image: candlePinkGoldSpiral, imageClassName: "h-40 w-40 scale-[1.6]", unitPrice: 1, hasPack: true, packSize: 6, packPrice: 5 },
  { id: "gold-spiral", name: "Gold Spiral", image: candleGoldSpiral, imageClassName: "h-40 w-40 scale-[1.6]", unitPrice: 1, hasPack: true, packSize: 6, packPrice: 5 },
  { id: "spiral-champagne", name: "Spiral Champagne", image: candleChampagneSpiral, imageClassName: "h-40 w-40 scale-[1.6]", unitPrice: 1, hasPack: true, packSize: 6, packPrice: 5 },
  { id: "shiny-spiral", name: "Shiny Spiral", image: candleShinySpiral, unitPrice: 1, hasPack: true, packSize: 6, packPrice: 5 },
  { id: "spiral-pastel", name: "Pastel Spiral", image: candleSpiralPastel, unitPrice: 1, hasPack: true, packSize: 6, packPrice: 5 },
  { id: "rainbow", name: "Rainbow", image: candleRainbow, imageClassName: "h-40 w-40 scale-[1.6]", unitPrice: 1, hasPack: true, packSize: 6, packPrice: 5 },
  { id: "pink-ombre", name: "Pink Ombré", image: candlePinkOmbre, unitPrice: 1, hasPack: true, packSize: 6, packPrice: 5 },
  { id: "daisy", name: "Daisy", image: candleDaisy, unitPrice: 2, hasPack: false },
  { id: "heart", name: "Red Heart", image: candleHeart, unitPrice: 2, hasPack: false },
  { id: "puppy", name: "Puppy", image: candlePuppy, unitPrice: 2, hasPack: false },
  { id: "teddy-bear", name: "Teddy Bear", image: candleTeddyBear, unitPrice: 2, hasPack: false },
  { id: "cherry", name: "Cherry", image: candleCherry, unitPrice: 2, hasPack: false },
  { id: "ribbon", name: "Ribbon", image: candleRibbon, unitPrice: 2, hasPack: false },
  { id: "soccer", name: "Footy Flame", image: candleSoccer, unitPrice: 2, hasPack: false },
  { id: "pink-car", name: "Pink Car", image: candlePinkCar, unitPrice: 2, hasPack: false },
  { id: "red-car", name: "Red Car", image: candleRedCar, unitPrice: 2, hasPack: false },
  { id: "blue-car", name: "Blue Car", image: candleBlueCar, unitPrice: 2, hasPack: false },
  { id: "yellow-car", name: "Yellow Car", image: candleYellowCar, unitPrice: 2, hasPack: false },
];

const catalogExtras = [
  { id: "gold-leaves", name: "Gold leaves", price: { bento: 3, retro: 4, medium: 5, large: 8, rectangle: 12 }, image: extraGoldLeaves },
  { id: "cherries", name: "Cherries", price: { retro: 4, medium: 8, large: 12, rectangle: 20 }, image: extraCherries },
  { id: "glitter-cherries", name: "Glitter cherries", price: { retro: 7, medium: 10, large: 15, rectangle: 25 }, image: extraGlitterCherries },
  { id: "scattered-pearl", name: "Scattered pearls", price: { bento: 2, retro: 4, medium: 6, large: 8, rectangle: 15 }, image: designScatteredPearls },
  { id: "glitter", name: "Glitter", price: { bento: 5, retro: 5, medium: 10, large: 12, rectangle: 25 }, image: extraGlitter },
  { id: "glitter-base", name: "Glitter base", price: { bento: 8, retro: 8, medium: 10, large: 12, rectangle: 25 }, image: designGlitterCake },
  { id: "glitter-in-the-air", name: "Glitter in the air", price: { bento: 10, retro: 10, medium: 15, large: 20 }, image: designGlitterInAir },
  { id: "pearl-border", name: "Pearl border (each)", price: { retro: 10, medium: 17, large: 25, rectangle: 60 }, image: designPearlBorders },
  { id: "retro", name: "Retro", price: { retro: 6, medium: 10, large: 15, rectangle: 30 }, image: extraRetro },
  { id: "ribbons", name: "Ribbons", price: { bento: 5, retro: 5, medium: 8, large: 10, rectangle: 20 }, image: extraRibbons },
  { id: "pearl-number", name: "Pearl number", price: { bento: 6, retro: 6, medium: 6, large: 6, rectangle: 10 }, image: designPearlNumber },
  { id: "butterfly", name: "Butterfly", price: { retro: 6, medium: 8, large: 10, rectangle: 20 }, image: extraButterfly },
  { id: "sprinkles", name: "Sprinkles", price: { bento: 3, retro: 4, medium: 5, large: 6, rectangle: 10 }, image: extraSprinkles },
  { id: "printed-picture", name: "Printed picture", price: { bento: 15, retro: 15, medium: 15, large: 15 }, image: extraPrintedPicture },
  { id: "gems", name: "Gems", price: { bento: 5, retro: 8, medium: 15, large: 25 }, image: designGemsWithoutBorder },
];

const ribbonColors = [
  // Satin — blanc/neutres → roses → rouges/violets → oranges/jaunes → verts → bleus → bruns → noir
  { id: "white", name: "Blanc", color: "#FFFFFF", material: "satin" },
  { id: "beige-creme", name: "Beige / crème", color: "#F7F0E2", material: "satin" },
  { id: "baby-pink", name: "Baby Pink", color: "#F4C2C2", material: "satin" },
  { id: "pink", name: "Pink", color: "#FFC0CB", material: "satin" },
  { id: "rose-fuchsia", name: "Rose fuchsia", color: "#D40064", material: "satin" },
  { id: "violet-rose", name: "Violet rosé", color: "#AA3878", material: "satin" },
  { id: "violet", name: "Violet", color: "#6B28A0", material: "satin" },
  { id: "rouge", name: "Rouge", color: "#CC0000", material: "satin" },
  { id: "wine-red", name: "Wine Red", color: "#5C1A2A", material: "satin" },
  { id: "orange", name: "Orange", color: "#FFA500", material: "satin" },
  { id: "jaune", name: "Jaune", color: "#F5E000", material: "satin" },
  { id: "vert-clair", name: "Vert clair", color: "#90EE90", material: "satin" },
  { id: "army-green", name: "Army green", color: "#7D8C30", material: "satin" },
  { id: "vert-sapin", name: "Vert sapin", color: "#17301E", material: "satin" },
  { id: "sky-blue", name: "Sky Blue", color: "#87CEEB", material: "satin" },
  { id: "middle-blue", name: "Middle blue", color: "#3878C8", material: "satin" },
  { id: "royal-blue", name: "Royal blue", color: "#2850A8", material: "satin" },
  { id: "midnight-blue", name: "Midnight Blue", color: "#191970", material: "satin" },
  { id: "light-brown", name: "Light brown", color: "#B8956A", material: "satin" },
  { id: "brun", name: "Brun", color: "#4D2010", material: "satin" },
  { id: "noir", name: "Noir", color: "#0A0A0A", material: "satin" },
  // Velours
  { id: "bordeaux-velours", name: "Bordeaux", color: "#800020", material: "velours" },
  { id: "noir-velours", name: "Noir", color: "#0A0A0A", material: "velours" },
  { id: "vert-sapin-velours", name: "Vert sapin", color: "#17301E", material: "velours" },
];

const ribbonColorGroups = [
  { key: "satin", label: "Satin", labelFr: "Satin", colors: ribbonColors.filter(c => c.material === "satin") },
  { key: "velours", label: "Velours", labelFr: "Velours", colors: ribbonColors.filter(c => c.material === "velours") },
];

// Gender Reveal avec un style de déco (10.12.2026, Mel) : dans la fiche
// Gender Reveal, la cliente choisit le style ; la fiche passe alors aux options
// de ce design, et l'intérieur Gender Reveal s'ajoute en supplément
// (extra « gender-reveal », même prix que le design Gender Reveal).
const GENDER_REVEAL_STYLE_IDS = ["gender-reveal", "retro-vintage", "heart-bomb", "shag-cake", "normal-with-border", "butterfly-garden"] as const;
const GENDER_REVEAL_EXTRA = "gender-reveal";
const GENDER_REVEAL_EXTRA_PRICE: Record<string, number> = { bento: 5, retro: 7, medium: 10, large: 15, rectangle: 40, "rectangle-40": 15 };

const genderColors = [
  { id: "pink", name: "Pink", color: "#F9A8D4" },
  { id: "blue", name: "Blue", color: "#93C5FD" },
];

const butterflyColors = [
  { id: "pink", name: "Pink", color: "#FFC0CB" },
  { id: "blue", name: "Blue", color: "#3B82F6" },
  { id: "gold", name: "Gold", color: "#D4AF37" },
];

const glitterColors = [
  { id: "white", name: "White", color: "#FFFFFF" },
  { id: "gold", name: "Gold", color: "#D4AF37" },
  { id: "pink", name: "Pink", color: "#FFC0CB" },
  { id: "red", name: "Red", color: "#EF4444" },
  { id: "blue", name: "Blue", color: "#3B82F6" },
];

const glitterCherriesColors = [
  { id: "white", name: "White", color: "#FFFFFF" },
  { id: "gold", name: "Gold", color: "#D4AF37" },
  { id: "pink", name: "Pink", color: "#FFC0CB" },
  { id: "red", name: "Red", color: "#EF4444" },
  { id: "blue", name: "Blue", color: "#3B82F6" },
];

// These designs' own reference photos (catalog + product detail) are all
// heart-shaped cakes — leaving the generic "round" default selected would
// show a customer a heart photo while quietly pricing/ordering a round
// cake. handleSelectCake below defaults the shape to "heart" for exactly
// these ids only; every other design keeps the normal "round" default.
// Still just a default — the shape step remains a normal selectable field,
// so a customer can still switch back to round if they want.
// 2026-09-20: same reasoning extended to Inspiration Cakes — openInspiration()
// below builds its cake object with id: inspirationItems[index].id and calls
// this exact same handleSelectCake, so listing the right ids here is the
// whole fix — no separate mechanism.
//
// IMPORTANT: INSPIRATIONS (src/data/inspirations.ts) is NOT ordered by its
// own "inspiration-N" id — e.g. array position 3 (the "#3" the customer/admin
// sees in the gallery and in "Inspiration Cake #3") holds id "inspiration-22",
// not "inspiration-3". The 37 ids below were picked by CATALOGUE POSITION
// (matching the "#N" numbers Bento Cake Studio actually uses to refer to
// these designs), each resolved to that position's real id — never assumed
// from the number inside the id string itself.
const HEART_PHOTO_DESIGN_IDS = new Set([
  "roses-please",
  "pearl-border-retro",
  "normal-with-border",
  "normal-without-border",
  "rainbow-cake",
  // Inspiration Cakes #1, #3, #4, #8, #11, #12, #20, #22, #23, #24, #25,
  // #30, #32, #33, #34, #40, #41, #45, #48, #49, #51, #52, #53, #54, #55,
  // #60, #61, #64, #67, #72, #73, #74, #76, #78, #79, #80, #82 — resolved
  // via each position's actual id, not the id's own number.
  "inspiration-14", "inspiration-22", "inspiration-19", "inspiration-13",
  "inspiration-4", "inspiration-6", "inspiration-16", "inspiration-20",
  "inspiration-21", "inspiration-23", "inspiration-24", "inspiration-29",
  "inspiration-31", "inspiration-32", "inspiration-33", "inspiration-39",
  "inspiration-40", "inspiration-44", "inspiration-47", "inspiration-48",
  "inspiration-50", "inspiration-51", "inspiration-52", "inspiration-53",
  "inspiration-54", "inspiration-59", "inspiration-60", "inspiration-63",
  "inspiration-66", "inspiration-72", "inspiration-73", "inspiration-74",
  "inspiration-76", "inspiration-78", "inspiration-79", "inspiration-80",
  "inspiration-83",
]);

const catalog = [
  {
    id: "normal-without-border",
    name: "Normal without Border",
    description: "A smooth, clean and elegant finish",
    priceRange: "CHF 40 – 170",
    image: styleNormalWithoutBorder,
    images: [styleNormalWithoutBorder, styleNormalWithoutBorder2],
    styleId: "normal-without-border",
    styleName: "Normal without border",
    stylePrice: { bento: 0, retro: 2, medium: 0, large: 0, [RECTANGLE_M_SIZE]: 0 },
    disableText: false,
  },
  {
    id: "normal-with-border",
    name: "Normal with Border",
    description: "Classic cake with elegant piped border",
    priceRange: "CHF 40 – 170",
    image: styleNormalWithBorder,
    images: [styleNormalWithBorder, styleNormalWithBorder2],
    styleId: "normal-with-border",
    styleName: "Normal with border",
    stylePrice: { bento: 0, retro: 3, medium: 0, large: 0, [RECTANGLE_M_SIZE]: 0 },
    disableText: false,
  },
  {
    id: "heart-bomb",
    bestSeller: true,
    name: "Heart Bomb",
    description: "A romantic cake covered in delicate heart decorations",
    image: designHeartBomb,
    // Photo 1 sans bordure, photo 2 avec bordures (la 2 demande la couleur de bordure).
    images: [designHeartBomb, designHeartBombBorder],
    styleId: "heart-bomb",
    styleName: "Heart Bomb",
    priceRange: "CHF 43 – 185",
    stylePrice: { bento: 3, retro: 5, medium: 10, large: 15, [RECTANGLE_M_SIZE]: 25 },
    disableText: false,
  },
  {
    id: "retro-cake",
    name: "Retro Cake",
    description: "Vintage style with elegant decorations",
    image: designRetroCake,
    images: [designRetroCake, retroCake1, retroCake2, retroCake3],
    styleId: "retro-vintage",
    styleName: "Retro / Vintage",
    priceRange: "CHF 51 – 185",
    stylePrice: { retro: 6, medium: 10, large: 15, [RECTANGLE_M_SIZE]: 30 },
    disableText: false,
  },
  {
    id: "glitter-cherries-retro",
    name: "Glitter Cherries x Retro Cake",
    description: "Sparkling cherry decorations on a retro cake",
    image: designGlitterCherries,
    styleId: "glitter-cherries-retro",
    styleName: "Glitter Cherries on a Retro Cake",
    stylePrice: { retro: 13, medium: 20, large: 30, rectangle: 55 },
    disableText: false,
  },
  {
    id: "pearl-border-retro",
    bestSeller: true,
    name: "Pearl Border × Retro Decoration",
    description: "Three elegant pearl borders on a retro design",
    image: designPearlBorders,
    styleId: "pearl-border-retro",
    styleName: "Pearl Border × Retro Decoration",
    priceRange: "CHF 85 – 268",
    stylePrice: { retro: 40, medium: 67, large: 98, [RECTANGLE_M_SIZE]: 140 },
    disableText: false,
  },
  {
    id: "retro-ribbons",
    name: "Retro × Ribbons",
    description: "Beautiful ribbon decorations on a retro cake",
    image: designRibbons,
    images: [retroRibbons2, retroRibbons1],
    styleId: "retro-ribbons",
    styleName: "Retro × Ribbons",
    stylePrice: { retro: 11, medium: 18, large: 25, rectangle: 50 },
    disableText: false,
  },
  {
    id: "roses-please",
    name: "Roses Please",
    description: "Elegant cake adorned with beautiful piped roses",
    image: designRosesPlease,
    images: [designRosesPlease, designRosesPlease2, designRosesPlease3],
    styleId: "roses-please",
    styleName: "Roses Please",
    priceRange: "CHF 46 – 190",
    stylePrice: { bento: 3, retro: 8, medium: 15, large: 20, [RECTANGLE_M_SIZE]: 35 },
    disableText: false,
  },
  {
    id: "retro-glitter-cake",
    name: "Retro Glitter Cake",
    description: "Sparkly glitter finish on a retro cake",
    image: designRetroGlitter,
    styleId: "retro-glitter-cake",
    styleName: "Retro Glitter Cake",
    stylePrice: { retro: 11, medium: 20, large: 27, rectangle: 55 },
    disableText: false,
  },
  {
    id: "printed-picture",
    name: "Printed Pictures / Logo",
    description: "Add a personal touch with a printed photo or logo on the cake",
    image: designPrintedPicture,
    images: [designPrintedPicture, printedPicture1],
    styleId: "printed-picture",
    styleName: "Printed Picture",
    priceRange: "CHF 55 – 185",
    stylePrice: { bento: 15, retro: 15, medium: 15, large: 15, [RECTANGLE_M_SIZE]: 15 },
    disableText: true,
  },
  {
    id: "shag-cake",
    name: "Shag Cake",
    description: "A retro inspired shag cake with rich texture and colourful details",
    image: designShagCake,
    images: [designShagCake, shagCake1, shagCake2, shagCake3],
    styleId: "shag-cake",
    styleName: "Shag Cake",
    priceRange: "CHF 57 – 200",
    stylePrice: { retro: 12, medium: 20, large: 30, [RECTANGLE_M_SIZE]: 45 },
    disableText: false,
  },
  {
    id: "gems",
    name: "Gems",
    description: "A delicate cake adorned with shimmering gem decorations",
    image: designGemsWithoutBorder,
    images: [designGemsWithoutBorder, designGemsWithBorder],
    cardBg: "#FDF8E2",
    styleId: "gems",
    styleName: "Gems",
    priceRange: "CHF 45 – 195",
    stylePrice: { bento: 5, retro: 8, medium: 15, large: 25, [RECTANGLE_M_SIZE]: 35 },
    disableText: false,
  },
  {
    id: "rainbow-cake",
    name: "Rainbow Cake",
    description: "A fun retro-style cake with pastel rainbows, sprinkles, and piped borders",
    image: designRainbowCake,
    styleId: "rainbow-cake",
    styleName: "Rainbow Cake",
    priceRange: "CHF 60 – 200",
    stylePrice: { retro: 15, medium: 20, large: 30, [RECTANGLE_M_SIZE]: 40 },
    disableText: false,
  },
  {
    id: "drawing",
    name: "Drawing",
    description: "A simple, personalised hand-drawn design. Detailed illustrations are available on request.",
    image: designDrawing,
    images: [designDrawing, drawing1],
    styleId: "custom-drawing",
    styleName: "Custom Drawing",
    priceRange: "CHF 48 – 185",
    stylePrice: { bento: 8, retro: 10, medium: 10, large: 15, [RECTANGLE_M_SIZE]: 20 },
    disableText: false,
  },
  {
    id: "cherries-retro",
    name: "Cherries x Retro Cake",
    description: "Retro cake topped with cherries",
    image: designCherries,
    imagePosition: "object-[center_70%]",
    styleId: "cherries-retro",
    styleName: "Cherries on a Retro Cake",
    stylePrice: { retro: 10, medium: 18, large: 27, rectangle: 50 },
    disableText: false,
  },
  {
    id: "scattered-retro-pearls",
    name: "Scattered Retro Pearls",
    description: "Delicate pearls scattered across the cake, with a pearl border and retro decoration",
    image: designScatteredPearls,
    styleId: "scattered-retro-pearls",
    styleName: "Scattered Retro Pearls",
    stylePrice: { retro: 10, medium: 16, large: 23, rectangle: 45 },
    disableText: false,
  },
  {
    id: "gold-leaves",
    name: "Gold leaves",
    description: "Elegant cake with gold leaf border",
    image: designGoldLeaves,
    styleId: "gold-leaves-style",
    styleName: "Gold Leaves",
    stylePrice: { bento: 3, retro: 4, medium: 5, large: 8, rectangle: 12 },
    disableText: false,
  },
  {
    id: "golden-cake",
    name: "Golden Cake",
    description: "A luxurious fully golden cake",
    image: designGoldenCake,
    styleId: "golden-cake",
    styleName: "Golden Cake",
    priceRange: "CHF 60 – 210",
    stylePrice: { retro: 15, medium: 25, large: 40, [RECTANGLE_M_SIZE]: 50 },
    disableText: false,
  },
  {
    id: "pearl-number",
    name: "Pearl number",
    description: "Customise with a pearl number",
    image: designPearlNumber,
    styleId: "pearl-number",
    styleName: "Pearl Number",
    stylePrice: { bento: 6, retro: 6, medium: 6, large: 6, rectangle: 10 },
    disableText: false,
  },
  {
    id: "retro-ribbons-glitter",
    name: "Retro × Glitter in the Air",
    description: "A retro cake finished with glitter you blow on, for a spectacular effect",
    image: designGlitterInAir,
    styleId: "retro-ribbons-glitter",
    styleName: "Retro × Glitter in the Air",
    priceRange: "CHF 66 – 215",
    stylePrice: { retro: 21, medium: 33, large: 45, [RECTANGLE_M_SIZE]: 55 },
    disableText: true,
  },
  // Collection Originale (09.12.2026, Mel) : fruits du décor compris dans le
  // supplément. PHOTO PROVISOIRE (framboises du Rectangle) en attendant les vraies.
  {
    id: "raspberry-cloud",
    name: "Raspberry Cloud",
    description: "A white cake decorated with raspberries",
    priceRange: "CHF 46 – 180",
    image: rectangleRaspberries,
    styleId: "raspberry-cloud",
    styleName: "Raspberry Cloud",
    stylePrice: { retro: 6, medium: 8, large: 15, [RECTANGLE_M_SIZE]: 20 },
    disableText: false,
  },
  {
    id: "ruby-sparkle",
    name: "Ruby Sparkle",
    description: "A cake decorated with pomegranate and red grapes",
    priceRange: "CHF 48 – 182",
    image: rectangleRaspberries,
    styleId: "ruby-sparkle",
    styleName: "Ruby Sparkle",
    stylePrice: { retro: 8, medium: 10, large: 17, [RECTANGLE_M_SIZE]: 23 },
    disableText: false,
  },
  {
    id: "rectangle-signature",
    name: "Signature Rectangle Cake",
    description: "Our signature rectangle cake, piped by hand.",
    priceRange: "CHF 480",
    image: rectangleSignature,
    styleId: "rectangle-signature",
    styleName: "Signature Rectangle Cake",
    stylePrice: { rectangle: 30, [RECTANGLE_M_SIZE]: 30 },
    disableText: false,
  },
  {
    id: "rectangle-raspberries",
    name: "Raspberries Rectangle Cake",
    description: "A rectangle cake covered with fresh raspberries.",
    priceRange: "CHF 510",
    image: rectangleRaspberries,
    images: [rectangleRaspberries, rectangleRaspberries2],
    cardBg: "transparent",
    styleId: "rectangle-raspberries",
    styleName: "Raspberries Rectangle Cake",
    stylePrice: { rectangle: 60, [RECTANGLE_M_SIZE]: 60 },
    disableText: false,
  },
  {
    id: "rectangle-flowers",
    name: "Flowers Rectangle Cake",
    description: "A rectangle cake dressed with fresh flowers.",
    priceRange: "CHF 495",
    image: rectangleFlowers,
    styleId: "rectangle-flowers",
    styleName: "Flowers Rectangle Cake",
    stylePrice: { rectangle: 45, [RECTANGLE_M_SIZE]: 45 },
    disableText: false,
  },
  {
    id: "butterfly-garden",
    name: "Butterfly Garden",
    description: "A gradient cake adorned with pearls and edible butterflies",
    image: designButterflyGarden,
    images: [designButterflyGarden, designButterflyGarden2],
    styleId: "butterfly-garden",
    styleName: "Butterfly Garden",
    priceRange: "CHF 55 – 190",
    stylePrice: { retro: 10, medium: 15, large: 20, [RECTANGLE_M_SIZE]: 30 },
    disableText: false,
  },
  {
    id: "glitter-base",
    name: "Glitter base",
    description: "Sparkly glitter base surrounded by gold leaf",
    image: designGlitterCake,
    styleId: "glitter-base",
    styleName: "Glitter Base",
    stylePrice: { bento: 8, retro: 8, medium: 10, large: 12, rectangle: 25 },
    disableText: false,
  },
  {
    id: "gender-reveal",
    name: "Gender Reveal",
    description: "Choose the inside colour. Perfect for your special announcement",
    image: designGenderReveal,
    images: [designGenderReveal, genderReveal2, genderReveal3],
    styleId: "gender-reveal",
    styleName: "Gender Reveal",
    priceRange: "CHF 45 – 185",
    stylePrice: { bento: 5, retro: 7, medium: 10, large: 15, [RECTANGLE_M_SIZE]: 15 },
    disableText: false,
  },
  {
    id: "sprinkles-with-border",
    name: "Sprinkles with Border",
    description: "A classic cake with decorative borders and colourful sprinkles",
    image: designSprinklesWithBorder,
    styleId: "sprinkles-with-border",
    styleName: "Sprinkles with Border",
    stylePrice: { bento: 3, retro: 4, medium: 5, large: 6, rectangle: 10 },
    disableText: false,
  },
];

// Per-design colour section configuration. Designs not listed use the default
// (base colour + "Decoration colour" with up to 3 picks).
interface ColorSectionConfig {
  showBase: boolean;
  baseNote?: string;
  secondaryLabel: string | null; // null hides the second colour section
  secondaryMax: number;
  roseColor: boolean; // extra single-colour section (Roses Please)
  secondaryOptional: boolean; // second colour section is optional (no validation)
  hideExtras: boolean;
}

const colorSectionOverrides: Record<string, Partial<ColorSectionConfig>> = {
  "normal-with-border": { secondaryLabel: "Border colour", secondaryMax: 1 },
  "normal-without-border": { secondaryLabel: null },
  "golden-cake": { showBase: false, secondaryLabel: null },
  // Gâteau blanc : ni couleur de base ni couleur de décor (les fruits font le décor).
  "raspberry-cloud": { showBase: false, secondaryLabel: null },
  // Couleur de base au choix ; le décor (grenade, raisins) n'a pas de couleur à choisir.
  "ruby-sparkle": { secondaryLabel: null },
  "roses-please": { secondaryLabel: "Border colour", secondaryMax: 1, roseColor: true }, // rose section labelled "Roses Colour"
  "butterfly-garden": {
    secondaryLabel: "Second colour (optional)",
    secondaryMax: 1,
    secondaryOptional: true,
  },
  // Drawing (10.12.2026) : même règle que les Retro (couleurs du dessin
  // incluses selon la taille, puis payantes).
  "custom-drawing": { secondaryLabel: "Drawing colours", secondaryMax: 4 },
  "gender-reveal": { showBase: false, secondaryLabel: null, hideExtras: true },
  "heart-bomb": { secondaryLabel: "Heart colour", secondaryMax: 1 },
  "gems": { secondaryLabel: null },

  // Couleurs incluses selon la taille, puis payantes ; le maximum dépend de la
  // taille (src/lib/colourRules.ts), secondaryMax n'est que le plafond général.
  "shag-cake": { showBase: false, secondaryLabel: "Choose your colours", secondaryMax: 6 },
  "rainbow-cake": { secondaryLabel: null },
  "printed-picture": { secondaryLabel: "Border colour", secondaryMax: 1 },
  // Inspiration orders: shape, flavour, text and candles only
  inspiration: { showBase: false, secondaryLabel: null, hideExtras: true },
};

const getColorConfig = (styleId?: string): ColorSectionConfig => ({
  showBase: true,
  secondaryLabel: "Decoration colour",
  secondaryMax: 3,
  roseColor: false,
  secondaryOptional: false,
  hideExtras: false,
  ...(styleId ? colorSectionOverrides[styleId] : undefined),
});


// Collections: curated groupings shown as separate catalog sections
const collections = [
  { title: "The Best Sellers Collection", anchor: "best-sellers", ids: ["retro-cake", "roses-please", "pearl-border-retro"] },
  { title: "The Iconic Collection", anchor: "iconic", ids: ["shag-cake", "gems", "butterfly-garden", "heart-bomb"] },
  { title: "The Minimal Collection", anchor: "minimal", ids: ["normal-with-border", "normal-without-border"] },
  { title: "The Original Collection", anchor: "original", ids: ["golden-cake", "rainbow-cake", "retro-ribbons-glitter", "raspberry-cloud", "ruby-sparkle"] },
  { title: "The Personalised Collection", anchor: "personalised", ids: ["printed-picture", "gender-reveal", "drawing"] },
  { title: "The Rectangle Cakes", anchor: "rectangle-cakes", ids: ["rectangle-signature", "rectangle-raspberries", "rectangle-flowers"] },
];

// Carousel component for catalog cards with multiple images
const CatalogCarousel = ({ images, name, imagePositions }: { images: string[]; name: string; imagePositions?: string[] }) => {
  useSeo({
    title: "Commander un Bento Cake à Genève | Gâteaux d'anniversaire personnalisés",
    description: "Découvrez notre catalogue de bento cakes à Genève. Choisissez votre parfum, taille et design pour toute occasion. Commande en ligne, livraison disponible.",
    canonical: "https://bentocakestudio.ch/catalog",
  });

  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: true });
  const [selectedIndex, setSelectedIndex] = useState(0);

  const onSelect = useCallback(() => {
    if (!emblaApi) return;
    setSelectedIndex(emblaApi.selectedScrollSnap());
  }, [emblaApi]);

  useEffect(() => {
    if (!emblaApi) return;
    onSelect();
    emblaApi.on("select", onSelect);
    return () => { emblaApi.off("select", onSelect); };
  }, [emblaApi, onSelect]);

  return (
    <div className="aspect-square overflow-hidden bg-muted/30 relative group">
      <div ref={emblaRef} className="overflow-hidden h-full">
        <div className="flex h-full">
          {images.map((img, i) => (
            <div key={i} className="flex-[0_0_100%] min-w-0 h-full">
              <img src={img} alt={`${name} ${i + 1}`} className={cn("w-full h-full object-cover", imagePositions?.[i])} />
            </div>
          ))}
        </div>
      </div>
      <button
        onClick={(e) => { e.stopPropagation(); emblaApi?.scrollPrev(); }}
        className="absolute left-2 top-1/2 -translate-y-1/2 bg-background/80 rounded-none p-1 opacity-0 group-hover:opacity-100 transition-opacity"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>
      <button
        onClick={(e) => { e.stopPropagation(); emblaApi?.scrollNext(); }}
        className="absolute right-2 top-1/2 -translate-y-1/2 bg-background/80 rounded-none p-1 opacity-0 group-hover:opacity-100 transition-opacity"
      >
        <ChevronRight className="w-4 h-4" />
      </button>

    </div>
  );
};

interface CakeSelections {
  orderDate: Date | null;
  orderTime: string;
  size: string;
  shape: string;
  flavor: string;
  baseColor: string;
  decorationColors: string[];
  borderTopColor?: string;
  borderBottomColor?: string;
  // Heart Bomb: optional border and its colour (stored as "border-<id>")
  borderColor?: string;
  roseColor: string;
  wantsText: boolean;
  cakeText: string;
  textColor: string;
  textStyle: string;
  candles: CandleSelection[];
  printedImage: File | null;
  comment: string;
  commentImages: File[];
  extras: string[];
  ribbonColor: string;
  butterflyColor: string;
  genderColor: string;
  glitterColor: string;
  glitterCherriesColor: string;
  shagDesignPreference: number;
}

// Generate time slots from 10:00 to 18:30 in 30-minute intervals
const generateTimeSlots = () => {
  const slots: string[] = [];
  for (let hour = 10; hour <= 18; hour++) {
    slots.push(`${hour.toString().padStart(2, '0')}:00`);
    if (hour < 18 || (hour === 18 && slots[slots.length - 1] !== "18:30")) {
      slots.push(`${hour.toString().padStart(2, '0')}:30`);
    }
  }
  return slots;
};

const TIME_SLOTS = generateTimeSlots();

const textStyles = [
  { id: "normal", name: "Normal" },
  { id: "uppercase", name: "UPPERCASE" },
  { id: "cursive", name: "Cursive" },
];


// French label maps for module-scope data rendered to customers
const collectionTitleFr: Record<string, string> = {
  "The Minimal Collection": "La collection Minimaliste",
  "The Rectangle Cakes": "The Rectangle Cakes",
  "The Best Sellers Collection": "La collection Best Sellers",
  "The Iconic Collection": "La collection Iconique",
  "The Original Collection": "La collection Originale",
  "The Personalised Collection": "La collection Personnalisée",
};
const cakeNameFr: Record<string, string> = {
  "rectangle-signature": "Signature Rectangle Cake",
  "rectangle-raspberries": "Raspberries Rectangle Cake",
  "rectangle-flowers": "Flowers Rectangle Cake",
  "normal-without-border": "Normal without Border",
  "normal-with-border": "Normal with Border",
  "raspberry-cloud": styleNamesFr["raspberry-cloud"],
  "ruby-sparkle": styleNamesFr["ruby-sparkle"],
};
const cakeDescFr: Record<string, string> = {
  "rectangle-signature": "Notre gâteau rectangle signature, poché à la main.",
  "rectangle-raspberries": "Un gâteau rectangle recouvert de framboises fraîches.",
  "rectangle-flowers": "Un gâteau rectangle habillé de fleurs fraîches.",
  "normal-without-border": "Une finition lisse, épurée et élégante",
  "normal-with-border": "Un gâteau classique avec une élégante bordure pochée",
  "heart-bomb": "Un gâteau romantique recouvert de délicates décorations en forme de cœur",
  "retro-cake": "Un style vintage aux décorations élégantes",
  "glitter-cherries-retro": "De pétillantes décorations de cerises sur un gâteau rétro",
  "pearl-border-retro": "Trois élégantes bordures de perles sur un décor rétro",
  "retro-ribbons": "De ravissants rubans sur un gâteau rétro",
  "roses-please": "Un gâteau élégant orné de délicates roses pochées.",
  "retro-glitter-cake": "Une finition pailletée et scintillante sur un gâteau rétro",
  "printed-picture": "Ajoutez une touche personnelle avec une photo ou un logo imprimé sur le gâteau",
  "shag-cake": "Un shag cake d'inspiration rétro, à la texture riche et aux détails colorés",
  "gems": "Un gâteau délicat orné de décorations scintillantes façon gemmes.",
  "rainbow-cake": "Un gâteau amusant de style rétro, avec des arcs-en-ciel pastel, des vermicelles et des bordures pochées",
  "drawing": "Un dessin simple, personnalisé et réalisé à la main. Les illustrations complexes sont disponibles sur devis.",
  "cherries-retro": "Un gâteau rétro couronné de cerises",
  "scattered-retro-pearls": "De délicates perles éparpillées sur le gâteau, avec une bordure de perles et une décoration rétro",
  "gold-leaves": "Un gâteau élégant avec une bordure de feuilles d'or",
  "golden-cake": "Un gâteau entièrement doré et luxueux",
  "pearl-number": "Personnalisez avec un chiffre en perles",
  "retro-ribbons-glitter": "Un gâteau rétro sublimé de paillettes à souffler pour une finition spectaculaire.",
  "raspberry-cloud": "Un gâteau blanc décoré de framboises",
  "ruby-sparkle": "Un gâteau décoré de grenade et de raisins rouges",
  "butterfly-garden": "Un gâteau dégradé, orné de perles et de papillons comestibles.",
  "glitter-base": "Une base pailletée et scintillante entourée de feuilles d'or",
  "gender-reveal": "Choisissez la couleur intérieure. Parfait pour votre annonce si spéciale",
  "sprinkles-with-border": "Un gâteau classique avec des bordures décoratives et des vermicelles colorés",
};
const styleNameFr: Record<string, string> = {
  "normal-without-border": "Normal without Border",
  "normal-with-border": "Normal with Border",
  "heart-bomb": "Heart Bomb",
  "retro-vintage": "Retro / Vintage",
  "glitter-cherries-retro": "Glitter Cherries on a Retro Cake",
  "pearl-border-retro": "Pearl Border × Retro Decoration",
  "retro-ribbons": "Retro × Ribbons",
  "roses-please": "Roses Please",
  "retro-glitter-cake": "Retro Glitter Cake",
  "printed-picture": "Printed Picture",
  "shag-cake": "Shag Cake",
  "gems": "Gems",
  "rainbow-cake": "Rainbow Cake",
  "custom-drawing": "Custom Drawing",
  "cherries-retro": "Cherries on a Retro Cake",
  "scattered-retro-pearls": "Scattered Retro Pearls",
  "gold-leaves-style": "Gold Leaves",
  "golden-cake": "Golden Cake",
  "pearl-number": "Pearl Number",
  "retro-ribbons-glitter": "Retro × Glitter in the Air",
  "butterfly-garden": "Butterfly Garden",
  "glitter-base": "Glitter Base",
  "gender-reveal": "Gender Reveal",
  "sprinkles-with-border": "Sprinkles with Border",
  ...styleNamesFr,
};
// The two presentations of the Small size — see the size menu in the sheet.
const SMALL_BOX_IDS = ["bento", "retro"];
const SMALL_SIZE_VALUE = "small";

const sizeNameFr: Record<string, string> = {
  bento: "Bento Box", retro: "Retro Box", medium: "Moyen", large: "Large", [RECTANGLE_M_SIZE]: "Rectangle M · 40 parts", rectangle: "Rectangle L · 60 parts",
};

/* Courte explication affichee sous chaque boite */
const sizeDesc: Record<string, { en: string; fr: string }> = {
  bento: {
    en: "Classic bento box for minimal designs.",
    fr: "Boîte bento classique, idéale pour les designs minimalistes.",
  },
  retro: {
    en: "Square cake board, recommended for more detailed side decorations.",
    fr: "Socle carré, recommandé pour les designs avec des décorations plus travaillées sur les côtés.",
  },
};
const shapeNameFr: Record<string, string> = { round: "Rond", heart: "Cœur" };
const flavorNameFr: Record<string, string> = {
  "vanilla": "Vanilla",
  "red-velvet": "Red Velvet",
  "chocolate": "Chocolate",
  "chocolate-lovers": "Chocolate Lovers",
  "chocolate-lover-berrylicious": "Chocolate Lover x Berrylicious",
  "dark-berrylicious": "Dark Berrylicious",
  "white-berrylicious": "White Berrylicious",
  "salted-caramel": "Salted Butter Caramel",
  "lemon-curd": "Lemon Curd",
  "tiramisu": "Tiramisu",
  "praline": "Praline Obsession",
  "pistachio-lovers": "Pistachio Lovers",
  "passion-fruit": "Passion Fruit",
  "vanilla-gf": "Vanilla Gluten-free",
  "red-velvet-gf": "Red Velvet Gluten-free",
  "chocolate-gf": "Chocolate Gluten-free",
  "chocolate-gf-berrylicious": "Chocolate GF × Berrylicious",
  "vanilla-gf-berrylicious": "Vanilla GF × Berrylicious",
  "lemon-curd-gf": "Lemon Curd Gluten-free",
  "chocolate-lovers-gf": "Chocolate Lovers Gluten-free",
  "orange-blossom-gf": "Orange Blossom Gluten-free",
  "pistachio-gf": "Pistachio Gluten-free",
  "tiramisu-gf": "Tiramisu Gluten-free",
  "passion-fruit-gf": "Passion Fruit Gluten-free",
  "praline-gf": "Praline Gluten-free",
};
const groupLabelFr: Record<string, string> = {
  "Decorations": "Décorations",
  "Pearls": "Perles",
  "Toppings": "Garnitures",
  "Glitter": "Paillettes",
  "Printed Picture": "Photo imprimée",
};
const secondaryLabelFr: Record<string, string> = {
  "Decoration colour": "Couleur de décoration",
  "Border colour": "Couleur de bordure",
  "Second colour (optional)": "Deuxième couleur (optionnel)",
  "Choose your colours": "Choisissez vos couleurs",
  "Heart colour": "Couleur du cœur",
  "Drawing colours": "Couleurs du dessin",
};
const candleNameFr: Record<string, string> = {
  "blue-ombre": "Dégradé bleu",
  "thick-spiral": "Spirale épaisse",
  "pink-gold-spiral": "Spirale or rose",
  "silver-spiral": "Spirale argent",
  "gold-spiral": "Spirale or",
  "spiral-champagne": "Spirale champagne",
  "shiny-spiral": "Spirale brillante",
  "spiral-pastel": "Spirale pastel",
  "rainbow": "Arc-en-ciel",
  "pink-ombre": "Dégradé rose",
  "daisy": "Marguerite",
  "heart": "Cœur rouge",
  "puppy": "Chiot",
  "teddy-bear": "Nounours",
  "cherry": "Cerise",
  "ribbon": "Ruban",
  "soccer": "Ballon de foot",
  "pink-car": "Voiture rose",
  "red-car": "Voiture rouge",
  "blue-car": "Voiture bleue",
  "yellow-car": "Voiture jaune",
};
const extraDescFr: Record<string, string> = {
  "cherries": "Des cerises confites posées sur le gâteau.",
  "glitter-cherries": "Des cerises confites recouvertes de paillettes comestibles.",
  "sprinkles": "De petits vermicelles colorés parsemés sur le gâteau.",
  "gold-leaves": "De petits morceaux de feuille d'or comestible pour une touche de luxe.",
  "heart": "Des cœurs pochés sur le gâteau.",
  "ribbons": "Des rubans de satin décoratifs placés autour du gâteau.",
  "retro": "Un pochage de gâteau vintage.",
  "butterfly": "Des papillons comestibles posés sur le gâteau.",
  "scattered-pearl": "De petites perles comestibles éparpillées sur le gâteau.",
  "pearl-border": "Une bordure composée de petites perles comestibles.",
  "pearl-number": "Un chiffre réalisé avec des perles comestibles.",
  "glitter": "Des paillettes comestibles parsemées sur tout le gâteau pour un effet scintillant.",
  "glitter-base": "Des paillettes recouvrant le dessus du gâteau.",
  "glitter-in-the-air": "Soufflez sur le gâteau et les paillettes s'envolent.",
  "drawing": "Un dessin réalisé à la main sur le gâteau.",
  "printed-picture": "Une image imprimée comestible posée sur le gâteau.",
  "gems": "Des décorations façon gemmes sur le gâteau. Non comestibles — à retirer avant dégustation.",
};

interface CatalogProps {
  /* Mode integre : on n'affiche que le panneau de personnalisation,
     par-dessus une autre page (la galerie Inspirations par exemple). */
  embedded?: boolean;
  inspirationIndex?: number | null;
  onEmbeddedClose?: () => void;
}

const bentoGallery = [
  bentoGallery1, bentoGallery2, bentoGallery3, bentoGallery4, bentoGallery5, bentoGallery6,
  bentoGallery7, bentoGallery8, bentoGallery9, bentoGallery10, bentoGallery11, bentoGallery12,
  bentoGallery13, bentoGallery14, bentoGallery15, bentoGallery16, bentoGallery17,
];

/* Bandeau de photos qui defilent, en bas de la page Bento Cakes */
const BentoGallery = () => {
  const { t } = useLang();
  const scrollRef = useRef<HTMLDivElement>(null);

  const scroll = (direction: "left" | "right") => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollBy({ left: direction === "left" ? -288 : 288, behavior: "smooth" });
  };

  return (
    <section className="pb-20">
      <h2 className="font-sans text-2xl md:text-3xl text-center uppercase tracking-[0.105em] text-foreground mb-10">
        {t("Our Creations", "Nos créations")}
      </h2>
      <div className="relative">
        <button
          onClick={() => scroll("left")}
          aria-label={t("Previous", "Precedent")}
          className="absolute left-2 top-1/2 -translate-y-1/2 z-10 bg-background/90 hover:bg-background rounded-none p-2 shadow-md"
        >
          <ChevronLeft className="h-5 w-5 text-foreground" />
        </button>
        <div
          ref={scrollRef}
          className="flex gap-4 overflow-x-auto scroll-smooth px-4 sm:px-8 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {bentoGallery.map((photo, index) => (
            <div key={index} className="flex-shrink-0 w-64 h-64 overflow-hidden">
              <img
                src={photo}
                alt={`Bento Cake Studio creation ${index + 1}`}
                loading="lazy"
                className="w-full h-full object-cover"
              />
            </div>
          ))}
        </div>
        <button
          onClick={() => scroll("right")}
          aria-label={t("Next", "Suivant")}
          className="absolute right-2 top-1/2 -translate-y-1/2 z-10 bg-background/90 hover:bg-background rounded-none p-2 shadow-md"
        >
          <ChevronRight className="h-5 w-5 text-foreground" />
        </button>
      </div>
    </section>
  );
};


// Controlled: the active carousel index lives in the parent (keyed per
// design) so it survives re-renders AND is the exact image handed to
// handleSelectCake when the customer clicks "Choose this style".
const CakeCardImage = ({ images, name, index, onIndexChange, cardBg }: { images: string[]; name: string; index: number; onIndexChange: (i: number) => void; cardBg?: string }) => {
  const idx = Math.min(Math.max(index, 0), images.length - 1);
  const setIdx = (n: number) => onIndexChange(((n % images.length) + images.length) % images.length);
  const prev = (e: React.MouseEvent) => { e.stopPropagation(); setIdx(idx - 1); };
  const next = (e: React.MouseEvent) => { e.stopPropagation(); setIdx(idx + 1); };
  return (
    <div
      className={"aspect-square overflow-hidden relative cursor-pointer" + (!cardBg ? " bg-muted/30" : "")}
      style={cardBg ? { background: cardBg } : undefined}
    >
      {images.map((src, i) => (
        <img
          key={i}
          src={src}
          alt={name}
          className={`absolute transition-opacity duration-500 ${i === idx ? "opacity-100" : "opacity-0"} ${cardBg ? "inset-[6%] w-[88%] h-[88%] object-contain" : "inset-0 w-full h-full object-cover"}`}
        />
      ))}
      {images.length > 1 && (
        <>
          <button onClick={prev} style={{ position: "absolute", left: "8px", top: "50%", transform: "translateY(-50%)", zIndex: 10, background: "rgba(253,248,226,0.85)", border: "none", borderRadius: "50%", width: "28px", height: "28px", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 1px 4px rgba(0,0,0,0.2)" }}>
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M8 2L4 6L8 10" stroke="#78020C" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>
          </button>
          <button onClick={next} style={{ position: "absolute", right: "8px", top: "50%", transform: "translateY(-50%)", zIndex: 10, background: "rgba(253,248,226,0.85)", border: "none", borderRadius: "50%", width: "28px", height: "28px", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 1px 4px rgba(0,0,0,0.2)" }}>
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M4 2L8 6L4 10" stroke="#78020C" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>
          </button>

        </>
      )}
    </div>
  );
};

const Catalog = ({ embedded = false, inspirationIndex = null, onEmbeddedClose }: CatalogProps) => {
  const { addItem, cartOrderDate } = useCart();
  const { toast } = useToast();
  const { t, lang } = useLang();
  const [selectedCake, setSelectedCake] = useState<typeof catalog[0] | null>(null);
  // Gender Reveal avec un style de déco : le design choisi + l'intérieur Gender Reveal.
  const [grAddon, setGrAddon] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [calOpen, setCalOpen] = useState(false);
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [searchParams] = useSearchParams();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const commentFileInputRef = useRef<HTMLInputElement>(null);
  const commentRef = useRef<HTMLTextAreaElement>(null);
  const [showAllCandles, setShowAllCandles] = useState(false);
  // Declared before the effect below, which reads it in both its body and
  // its dependency array — referencing it while still part of the same
  // component body BEFORE this line runs is a TDZ ReferenceError ("Cannot
  // access 'numberCandleDigits' before initialization"), thrown on every
  // render (crashed this whole page in production).
  const [numberCandleDigits, setNumberCandleDigits] = useState<string[]>([]);
  const [numberCandlePreview, setNumberCandlePreview] = useState("0");
  // Bumped when a candle is removed from the price breakdown, to remount the
  // colour-family candle cards (they keep their own pack/piece counters).
  const [candleCardResetKey, setCandleCardResetKey] = useState(0);

  useEffect(() => {
    setSelections((prev) => {
      const otherCandles = prev.candles.filter((e) => e.id !== NUMBER_CANDLE_ID);
      if (numberCandleDigits.length === 0) return { ...prev, candles: otherCandles };
      // Always a fresh quantity from the current digit count — never spread
      // the previous entry back in afterwards (that used to let its stale
      // `quantity` silently overwrite the recomputed one, so the price
      // never advanced past the first digit added). Same shape DotCakes.tsx
      // and KitBentoCake.tsx already use correctly.
      const updated = { id: NUMBER_CANDLE_ID, quantity: numberCandleDigits.length, hasPack: false };
      return { ...prev, candles: [...otherCandles, updated] };
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [numberCandleDigits]);
  const [fullyBookedDates, setFullyBookedDates] = useState<Date[]>([]);
  // Active carousel image per multi-photo design (keyed by cake id). Kept
  // here so it persists across re-renders and is the image passed to
  // handleSelectCake when the customer picks the design.
  const [cardImageIndex, setCardImageIndex] = useState<Record<string, number>>({});
  const [selections, setSelections] = useState<CakeSelections>({
    // While MULTI_DATE_FULFILLMENT_ENABLED is off, pre-filling with the
    // cart's existing date matches the single-date-per-cart rule enforced
    // by CartContext.addItem. Once it's on, each new item must start blank
    // so the customer picks its own date explicitly instead of silently
    // inheriting whatever the first cart item's date was.
    orderDate: MULTI_DATE_FULFILLMENT_ENABLED ? null : (cartOrderDate ? new Date(cartOrderDate) : null),
    orderTime: "",
    size: "bento",
    shape: "round",
    flavor: "vanilla",
    baseColor: "",
    roseColor: "",
    decorationColors: [],
    wantsText: false,
    cakeText: "",
    textColor: "",
    textStyle: "normal",
    candles: [],
    printedImage: null,
    comment: "",
    commentImages: [],
    extras: [],
    ribbonColor: "",
    butterflyColor: "",
    genderColor: "",
    glitterColor: "",
    glitterCherriesColor: "",
    shagDesignPreference: 0,
  });

  // Fetch fully booked dates
  useEffect(() => {
    const fetchBookedDates = async () => {
      const { data, error } = await supabase.rpc('get_fully_booked_dates');
      if (!error && data) {
        setFullyBookedDates(data.map((d: { booked_date: string }) => new Date(d.booked_date)));
      }
    };
    fetchBookedDates();
  }, []);

  const handleSelectCake = (cake: typeof catalog[0], imageIndex = 0) => {
    setSelectedCake(cake);
    setGrAddon(false);
    // Pick the first available size for this design
    const availableSizeIds = Object.keys(cake.stylePrice);
    const defaultSize = availableSizeIds.includes("bento") ? "bento" : availableSizeIds[0] || "bento";
    // The carousel image the customer was looking at when they chose this
    // design becomes the selected variant (shagDesignPreference), which in
    // turn drives the sheet preview, designImageUrl and design_image_url.
    const imageCount = cake.images?.length ?? 1;
    const startImageIndex = Math.min(Math.max(imageIndex, 0), Math.max(imageCount - 1, 0));
    setSelections({
      // Same reasoning as the initial state above — blank per new item once
      // multi-date is enabled, instead of inheriting the cart's date.
      orderDate: MULTI_DATE_FULFILLMENT_ENABLED ? null : (cartOrderDate ? new Date(cartOrderDate) : null),
      orderTime: "",
      size: defaultSize,
      shape: HEART_PHOTO_DESIGN_IDS.has(cake.id) ? "heart" : "round",
      flavor: "vanilla",
      baseColor: "",
      decorationColors: [],
      roseColor: "",
      wantsText: false,
      cakeText: "",
      textColor: "",
      textStyle: "normal",
      candles: [],
      printedImage: null,
      comment: "",
      commentImages: [],
      extras: [],
      ribbonColor: "",
      butterflyColor: "",
      genderColor: "",
      glitterColor: cake.styleId === "retro-ribbons-glitter" ? "pink" : "",
      glitterCherriesColor: "",
      shagDesignPreference: startImageIndex,
    });
    setSheetOpen(true);
  };

  // Gender Reveal : changement de style de déco. Le design change (ses options
  // s'affichent), ce qui est commun est gardé : date, heure, taille si elle
  // existe, parfum, couleur intérieure, texte, bougies, commentaire.
  const switchGenderRevealStyle = (styleId: string) => {
    const cake = catalog.find((c) => c.styleId === styleId);
    if (!cake || !selectedCake || cake.styleId === selectedCake.styleId) return;
    const prev = selections;
    handleSelectCake(cake, 0);
    setGrAddon(styleId !== "gender-reveal");
    setSelections((s) => ({
      ...s,
      orderDate: prev.orderDate, orderTime: prev.orderTime,
      size: prev.size in cake.stylePrice ? prev.size : s.size,
      flavor: prev.flavor, genderColor: prev.genderColor,
      wantsText: prev.wantsText, cakeText: prev.cakeText, textColor: prev.textColor, textStyle: prev.textStyle,
      candles: prev.candles, comment: prev.comment, commentImages: prev.commentImages,
    }));
  };
  const isGenderReveal = selectedCake?.styleId === "gender-reveal" || grAddon;
  const grExtras = grAddon ? [GENDER_REVEAL_EXTRA] : [];

  // Changement de taille : retire tout ce qui n'existe pas dans la nouvelle
  // taille — forme (et son supplément), extras, doré — pour que le total
  // affiché soit celui que le serveur recalcule. Un parfum indisponible
  // (ex. sans gluten en Rectangle M) est vidé : la cliente en choisit un autre.
  // Gender Reveal (09.12.2026) : Vanille ou Chocolat seulement. Un autre
  // parfum déjà choisi est effacé : la cliente doit choisir Vanille ou Chocolat.
  useEffect(() => {
    if (!isGenderReveal || !selections.flavor) return;
    if (!flavourAllowedForDesign(selections.flavor, "gender-reveal")) {
      setSelections((prev) => ({ ...prev, flavor: "" }));
    }
  }, [isGenderReveal, selections.flavor]);

  const changeSize = (size: string) => {
    setSelections((prev) => {
      const shapeOk = shapes.some((sh) => sh.id === prev.shape && size in sh.extraPrice) && !isRectangleSize(size);
      const flavourOk = flavors.some((f) => f.id === prev.flavor && size in f.extraPrice);
      const extras = prev.extras.filter((id) => {
        const extra = catalogExtras.find((e) => e.id === id);
        return !!extra && size in extra.price;
      });
      const dropGoldText = prev.textColor === GOLD_COLOUR.id && !goldAvailableFor(GOLD_TEXT_EXTRA, size);
      const dropGoldHearts = selectedCake?.styleId === HEART_BOMB_STYLE && !goldAvailableFor(GOLD_HEARTS_EXTRA, size);
      // Règles de couleurs : au-delà du maximum de la nouvelle taille, les
      // dernières couleurs choisies sont retirées (puis l'écriture, si nouvelle).
      const rule = colourRuleFor(selectedCake?.styleId, size);
      const decoKept = (dropGoldHearts ? prev.decorationColors.filter((c) => c !== GOLD_COLOUR.id) : prev.decorationColors).slice(0, rule ? rule.max : undefined);
      const textCtx = { style: selectedCake?.styleId, size, baseColor: prev.baseColor, decorationColor: decoKept, cakeText: prev.cakeText || "x" };
      const dropNewText = !!rule && !!prev.textColor && !textColourAllowed(textCtx, prev.textColor);
      return {
        ...prev,
        size,
        shape: shapeOk ? prev.shape : "round",
        flavor: flavourOk ? prev.flavor : "",
        extras,
        textColor: dropGoldText || dropNewText ? "" : prev.textColor,
        decorationColors: decoKept,
      };
    });
  };

  // Candle helpers
  const handleCandleQuantityChange = (candleId: string, delta: number) =>
    setSelections((prev) => ({ ...prev, candles: changeSimpleCandleQty(prev.candles, candleId, delta) }));

  const getCandleUnitQuantity = (candleId: string) => getSimpleCandleQty(selections.candles, candleId);

  const getCandleTotalPrice = (candleId: string) => {
    const entry = selections.candles.find((c) => c.id === candleId);
    if (!entry) return 0;
    return priceCandleSelection(entry, candles.find((c) => c.id === candleId), candleId === NUMBER_CANDLE_ID);
  };

  const getTotalCandlesPrice = () => {
    return selections.candles.reduce((sum, entry) => sum + getCandleTotalPrice(entry.id), 0);
  };

  const colorCfg = getColorConfig(selectedCake?.styleId);
  const allowedExtras = selectedCake
    ? selectedCake.styleId === "gems"
      ? (selections.shagDesignPreference === 1 ? ["ribbons"] : [])
      : designAllowedExtras[selectedCake.styleId]
    : undefined;
  // Rectangle further restricts whatever the design already allows below —
  // on top of, never instead of, the per-design exclusion/allow-list: an
  // extra with no "rectangle" key in catalogExtras[].price is unavailable
  // for that size regardless of what the design itself would otherwise permit.
  // Rectangle M : aucun extra n'a de tarif "rectangle-40" → tous masqués.
  const rectangleIncompatibleExtras = isRectangleSize(selections.size)
    ? catalogExtras.filter((e) => !(selections.size in e.price)).map((e) => e.id)
    : [];
  const excludedExtras = colorCfg.hideExtras || (allowedExtras && allowedExtras.length === 0)
    ? catalogExtras.map((e) => e.id)
    : selectedCake
      ? [
          ...getExcludedExtras(selectedCake.styleId).filter(
            (id) => !allowedExtras || !allowedExtras.includes(id)
          ),
          ...rectangleIncompatibleExtras,
        ]
      : [];
  const extrasHiddenForDesign =
    colorCfg.hideExtras || (allowedExtras !== undefined && allowedExtras.length === 0);
  // Aucun extra proposé pour cette taille (ex. Heart Bomb en Bento : rubans
  // seulement dès la Retro) : pas de titre « Extras » vide.
  const hasVisibleExtra = extraGroups.some((g) => g.ids.some((id) => {
    const extra = catalogExtras.find((e) => e.id === id);
    if (!extra || excludedExtras.includes(id) || (allowedExtras && !allowedExtras.includes(id))) return false;
    const price = extra.price[selections.size as keyof typeof extra.price];
    return price !== undefined && price > 0;
  }));

  const handleToggleExtra = (extraId: string) => {
    const newExtras = selections.extras.includes(extraId)
      ? selections.extras.filter((e) => e !== extraId)
      : [...selections.extras, extraId];
    const updates: Partial<typeof selections> = { extras: newExtras };
    setSelections({ ...selections, ...updates });
  };

  const getExtraPriceForSize = (extra: typeof catalogExtras[0]) => {
    return extra.price[selections.size as keyof typeof extra.price] || 0;
  };

  const getTotalExtrasPrice = () => {
    return selections.extras.reduce((acc, extraId) => {
      const extra = catalogExtras.find(e => e.id === extraId);
      if (!extra) return acc;
      return acc + getExtraPriceForSize(extra);
    }, 0);
  };

  // Image upload helpers
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelections({ ...selections, printedImage: file });
    }
  };

  const removeImage = () => {
    setSelections({ ...selections, printedImage: null });
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  // Comment image upload helpers
  const handleCommentImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const remaining = 5 - selections.commentImages.length;
    if (remaining <= 0) {
      toast({
        title: t("Maximum 5 images", "Maximum 5 images"),
        description: t("You have already reached the maximum number of reference images.", "Vous avez déjà atteint le nombre maximum d'images de référence."),
        variant: "destructive",
      });
      if (commentFileInputRef.current) commentFileInputRef.current.value = "";
      return;
    }
    const oversizedFiles = files.filter(f => f.size > 5 * 1024 * 1024);
    if (oversizedFiles.length > 0) {
      toast({
        title: t("File too large", "Fichier trop volumineux"),
        description: t(`Each image must be under 5 MB. ${oversizedFiles.length} file(s) exceeded the limit.`, `Chaque image doit faire moins de 5 Mo. ${oversizedFiles.length} fichier(s) dépassent la limite.`),
        variant: "destructive",
      });
      if (commentFileInputRef.current) commentFileInputRef.current.value = "";
      return;
    }
    const accepted = files.slice(0, remaining);
    const rejected = files.length - accepted.length;
    setSelections({ ...selections, commentImages: [...selections.commentImages, ...accepted] });
    if (commentFileInputRef.current) commentFileInputRef.current.value = "";
    toast({
      title: t(`${accepted.length} image${accepted.length > 1 ? "s" : ""} added`, `${accepted.length} image${accepted.length > 1 ? "s" : ""} ajoutée${accepted.length > 1 ? "s" : ""}`),
      description: rejected > 0
        ? t(`${rejected} image(s) ignored (max 5 reached).`, `${rejected} image(s) ignorée(s) (maximum de 5 atteint).`)
        : t(`${selections.commentImages.length + accepted.length}/5 reference images.`, `${selections.commentImages.length + accepted.length}/5 images de référence.`),
    });
  };

  const removeCommentImage = (index: number) => {
    setSelections({
      ...selections,
      commentImages: selections.commentImages.filter((_, i) => i !== index),
    });
  };

  const getDisplayText = () => {
    if (!selections.cakeText) return "";
    switch (selections.textStyle) {
      case "uppercase":
        return selections.cakeText.toUpperCase();
      case "cursive":
        return selections.cakeText;
      default:
        return selections.cakeText;
    }
  };

  // `sizeId` defaults to the current size; passing another one prices the
  // same selections in that size (used to show the Bento/Retro box difference).
  const calculatePrice = (sizeId: string = selections.size) => {
    if (!selectedCake) return 0;

    const sizeObj = sizes.find(s => s.id === sizeId);
    const shapeObj = shapes.find(s => s.id === selections.shape);
    const flavorObj = flavors.find(f => f.id === selections.flavor);

    const basePrice = sizeObj?.price || 40;
    const shapeExtra = shapeObj?.extraPrice[sizeId as keyof typeof shapeObj.extraPrice] || 0;
    const flavorExtra = flavorObj?.extraPrice[sizeId as keyof typeof flavorObj.extraPrice] || 0;
    const styleExtra = selectedCake.stylePrice[sizeId as keyof typeof selectedCake.stylePrice] || 0;
    const candlesTotal = getTotalCandlesPrice();
    const extrasTotal = selections.extras.reduce((acc, extraId) => {
      const extra = catalogExtras.find(e => e.id === extraId);
      return acc + (extra?.price[sizeId as keyof typeof extra.price] || 0);
    }, 0);
    // Option Gold : texte doré / cœurs dorés, selon la taille.
    const goldTotal = getGoldExtras().reduce((acc, id) => acc + goldExtraPrice(id, sizeId), 0)
      + (colourUsage(colourCtx(sizeId))?.extra ?? 0) * (colourRuleFor(selectedCake.styleId, sizeId)?.price ?? 0)
      + (darkColourExtrasFor(darkCtx(sizeId)).length ? darkColourPrice(sizeId) : 0)
      + (grAddon ? GENDER_REVEAL_EXTRA_PRICE[sizeId] ?? 0 : 0);

    return basePrice + shapeExtra + flavorExtra + styleExtra + candlesTotal + extrasTotal + goldTotal;
  };

  // Option Gold (01.12.2026) : suppléments automatiques qui suivent les
  // couleurs choisies (texte doré s'il y a un texte, cœurs dorés du Heart Bomb).
  function getGoldExtras(): string[] {
    if (!selectedCake) return [];
    return goldExtrasFor({
      style: selectedCake.styleId,
      textColor: selections.wantsText ? selections.textColor : "",
      cakeText: selections.cakeText,
      decorationColor: selections.decorationColors,
    });
  }
  // Règles de couleurs (10.12.2026) : couleurs incluses selon la taille, puis
  // payantes (écriture comprise si elle n'est pas une couleur du gâteau).
  function colourCtx(size: string = selections.size): ColourContext {
    return {
      style: selectedCake?.styleId, size,
      baseColor: getColorConfig(selectedCake?.styleId).showBase ? selections.baseColor : "",
      decorationColor: selections.decorationColors,
      textColor: selections.wantsText ? selections.textColor : "",
      cakeText: selections.wantsText ? selections.cakeText : "",
    };
  }
  function getShagExtras(): string[] {
    return colourExtrasFor(colourCtx());
  }
  // Supplément couleur foncée (10.12.2026) : noir ou bordeaux en base ou en
  // décor (roses, bordure du Heart Bomb comprises), mêmes valeurs que celles
  // envoyées au serveur à l'ajout au panier.
  function darkCtx(size: string = selections.size) {
    const genderWhite = selectedCake?.styleId === "gender-reveal" || selectedCake?.styleId === "raspberry-cloud";
    const border = selectedCake?.styleId === "heart-bomb" && selections.shagDesignPreference === 1 ? selections.borderColor : "";
    return {
      size,
      baseColor: genderWhite ? "white" : selections.baseColor,
      decorationColor: [...selections.decorationColors, selections.roseColor, border].filter(Boolean),
    };
  }
  function getDarkExtras(): string[] {
    return darkColourExtrasFor(darkCtx());
  }
  const chf = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));
  const goldLabel = (id: string) => (id === GOLD_TEXT_EXTRA ? t("Gold text", "Texte doré") : t("Gold hearts", "Cœurs dorés"));
  const goldPriceTag = (id: string) => {
    const p = goldExtraPrice(id, selections.size);
    return p > 0 ? `+ ${p} CHF` : "";
  };

  // Design supplement alone, so it can be called out next to the size's
  // base price instead of only ever appearing folded into the grand total
  // (the customer picks the size before knowing the design adds anything).
  const getDesignSurcharge = () => {
    if (!selectedCake) return 0;
    return selectedCake.stylePrice[selections.size as keyof typeof selectedCake.stylePrice] || 0;
  };

  // Every line making up calculatePrice(), for the live price recap. Extras
  // and candles can be removed from the recap itself; size, design, shape
  // and flavour are choices, changed in their own fields above.
  const getPriceLines = (): PriceLine[] => {
    if (!selectedCake) return [];
    const sizeObj = sizes.find((s) => s.id === selections.size);
    const shapeObj = shapes.find((s) => s.id === selections.shape);
    const flavorObj = flavors.find((f) => f.id === selections.flavor);
    const shapeExtra = shapeObj?.extraPrice[selections.size as keyof typeof shapeObj.extraPrice] || 0;
    const flavorExtra = flavorObj?.extraPrice[selections.size as keyof typeof flavorObj.extraPrice] || 0;
    const lines: PriceLine[] = [];
    if (sizeObj) {
      lines.push({ key: "size", label: t(sizeObj.name, sizeNameFr[sizeObj.id] ?? sizeObj.name), price: sizeObj.price, isBase: true });
    }
    if (getDesignSurcharge() > 0) {
      lines.push({ key: "design", label: t("Design supplement", "Supplément design"), price: getDesignSurcharge() });
    }
    if (shapeObj && shapeExtra > 0) {
      lines.push({ key: "shape", label: `${t("Shape", "Forme")} : ${t(shapeObj.name, shapeNameFr[shapeObj.id] ?? shapeObj.name)}`, price: shapeExtra });
    }
    if (flavorObj && flavorExtra > 0) {
      lines.push({ key: "flavor", label: `${t("Flavour", "Parfum")} : ${t(flavorObj.name, flavorNameFr[flavorObj.id] ?? flavorObj.name)}`, price: flavorExtra });
    }
    selections.extras.forEach((extraId) => {
      const extra = catalogExtras.find((e) => e.id === extraId);
      if (!extra) return;
      const price = getExtraPriceForSize(extra);
      if (price <= 0) return;
      const label = extra.id === "pearl-border" && selectedCake.styleId === "retro-ribbons-glitter"
        ? t("Full border of pearls", "Bordure complète de perles")
        : t(extra.name, extraNameFr[extra.id] ?? extra.name);
      lines.push({ key: `extra-${extra.id}`, label, price, onRemove: () => handleToggleExtra(extra.id) });
    });
    getGoldExtras().forEach((id) => {
      const price = goldExtraPrice(id, selections.size);
      if (price > 0) lines.push({ key: `extra-${id}`, label: goldLabel(id), price });
    });
    if (grAddon && (GENDER_REVEAL_EXTRA_PRICE[selections.size] ?? 0) > 0) {
      lines.push({ key: "extra-gender-reveal", label: t("Gender Reveal inside", "Intérieur Gender Reveal"), price: GENDER_REVEAL_EXTRA_PRICE[selections.size] });
    }
    getDarkExtras().forEach((id) => {
      lines.push({ key: `extra-${id}`, label: darkColourName(lang === "fr" ? "fr" : "en"), price: darkColourPrice(selections.size) });
    });
    getShagExtras().forEach((id) => {
      const n = extraColoursCount(id);
      lines.push({ key: `extra-${id}`, label: extraColoursName(n, lang === "fr" ? "fr" : "en"), price: n * (colourRuleFor(selectedCake.styleId, selections.size)?.price ?? 0) });
    });
    selections.candles.forEach((entry) => {
      const price = getCandleTotalPrice(entry.id);
      if (price <= 0) return;
      if (entry.id === NUMBER_CANDLE_ID) {
        lines.push({
          key: "candle-number",
          label: `${t("Number Candle", "Bougie chiffre")} (${numberCandleDigits.join(", ")})`,
          price,
          // The digit list is the source of truth — the effect above drops
          // the candle entry once it's empty.
          onRemove: () => setNumberCandleDigits([]),
        });
        return;
      }
      const candle = candles.find((c) => c.id === entry.id);
      if (!candle) return;
      const name = t(candle.name, candleNameFr[candle.id] ?? candle.name);
      lines.push({
        key: `candle-${entry.id}`,
        label: entry.quantity > 1 ? `${name} ×${entry.quantity}` : name,
        price,
        onRemove: () => {
          setSelections((prev) => ({ ...prev, candles: removeCandleSelection(prev.candles, entry.id) }));
          // Remount the colour-family cards so their local pack / piece
          // counters reset along with the removed selection.
          setCandleCardResetKey((k) => k + 1);
        },
      });
    });
    return lines;
  };

  const handleAddToCart = () => {
    if (!selectedCake) return;

    const cfg = getColorConfig(selectedCake.styleId);

    if (!selections.orderDate) {
      toast({ title: t("Date required", "Date requise"), description: t("Please select a pickup/delivery date.", "Veuillez sélectionner une date de retrait ou de livraison."), variant: "destructive" });
      return;
    }

    // Bougies chiffres épuisées (03.12.2026) pour une commande de ce mois-ci.
    if (numberCandleDigits.some((d) => digitSoldOut(d, selections.orderDate))) {
      toast({ title: t("Number candle sold out", "Bougie chiffre épuisée"), description: t("Number candle sold out for this date: choose another digit or a later date.", "Bougie chiffre épuisée pour cette date : choisissez un autre chiffre ou une date plus tardive."), variant: "destructive" });
      return;
    }

    // Parfum indisponible dans la taille choisie (ex. passage au Rectangle M) : nouvelle sélection demandée.
    // Gender Reveal : Vanille ou Chocolat (normal ou sans gluten) seulement.
    if (!flavors.some((f) => f.id === selections.flavor && selections.size in f.extraPrice && flavourAllowedForDesign(f.id, selectedCake.styleId, grExtras))) {
      toast({
        title: t("Flavour required", "Parfum requis"),
        description: isGenderReveal
          ? t("For a Gender Reveal, please choose Vanilla or Chocolate.", "Pour un Gender Reveal, choisissez Vanille ou Chocolat.")
          : t("Please choose a flavour available for this size.", "Veuillez choisir un parfum disponible pour cette taille."),
        variant: "destructive",
      });
      return;
    }

    if (cfg.showBase && !selections.baseColor) {
      toast({ title: t("Base colour required", "Couleur de base requise"), description: t("Please select a base colour for your cake.", "Veuillez sélectionner une couleur de base pour votre gâteau."), variant: "destructive" });
      return;
    }

    if (cfg.secondaryLabel && !cfg.secondaryOptional && selections.decorationColors.length === 0) {
      toast({ title: t(`${cfg.secondaryLabel} required`, `${secondaryLabelFr[cfg.secondaryLabel] ?? cfg.secondaryLabel} requise`), description: t("Please select at least one colour for your cake.", "Veuillez sélectionner au moins une couleur pour votre gâteau."), variant: "destructive" });
      return;
    }

    if (selectedCake.styleId === "rainbow-cake" && (!selections.borderTopColor || !selections.borderBottomColor)) {
      toast({ title: t("Border colours required", "Couleurs de bordure requises"), description: t("Please choose a top and a bottom border colour.", "Veuillez choisir une couleur de bordure pour le haut et pour le bas."), variant: "destructive" });
      return;
    }

    if (selectedCake.styleId === "heart-bomb" && selections.shagDesignPreference === 1 && !selections.borderColor) {
      toast({ title: t("Border colour required", "Couleur de bordure requise"), description: t("Please choose a colour for the border.", "Veuillez choisir une couleur pour la bordure."), variant: "destructive" });
      return;
    }

    if (cfg.roseColor && !selections.roseColor) {
      toast({ title: t("Roses Colour required", "Couleur des roses requise"), description: t("Please select a colour for your roses.", "Veuillez sélectionner une couleur pour vos roses."), variant: "destructive" });
      return;
    }

    if (selections.wantsText && !selections.textColor) {
      toast({ title: t("Text Colour required", "Couleur du texte requise"), description: t("Please select a colour for your text.", "Veuillez sélectionner une couleur pour votre texte."), variant: "destructive" });
      return;
    }
    // Règles de couleurs (10.12.2026) : jamais plus que le maximum de la taille.
    const colourCheck = colourUsage(colourCtx());
    if (colourCheck?.over) {
      toast({
        title: t("Too many colours", "Trop de couleurs"),
        description: t(`At most ${colourCheck.rule.max} colours for this design in this size (text colour included if it isn't on the cake).`,
          `${colourCheck.rule.max} couleurs au maximum pour ce design dans cette taille (écriture comprise si elle n'est pas une couleur du gâteau).`),
        variant: "destructive",
      });
      return;
    }

    if (selections.wantsText && !selections.cakeText.trim()) {
      toast({ title: t("Text message required", "Message requis"), description: t("Please enter your message.", "Veuillez saisir votre message."), variant: "destructive" });
      return;
    }

    if ((selectedCake.styleId === "printed-picture" || selections.extras.includes("printed-picture")) && !selections.printedImage) {
      toast({ title: t("Image required", "Image requise"), description: t("Please upload an image for your printed picture cake.", "Veuillez télécharger une image pour votre gâteau avec photo imprimée."), variant: "destructive" });
      return;
    }

    const designNeedsGlitter = ["retro-glitter-cake", "retro-ribbons-glitter"].includes(selectedCake?.styleId || "");
    if ((designNeedsGlitter || selections.extras.includes("glitter") || selections.extras.includes("glitter-base") || selections.extras.includes("glitter-in-the-air")) && !selections.glitterColor) {
      toast({ title: t("Glitter Colour required", "Couleur des paillettes requise"), description: t("Please select a colour for your glitter.", "Veuillez sélectionner une couleur pour vos paillettes."), variant: "destructive" });
      return;
    }

    const designNeedsGlitterCherries = selectedCake?.styleId === "glitter-cherries-retro";
    if ((designNeedsGlitterCherries || selections.extras.includes("glitter-cherries")) && !selections.glitterCherriesColor) {
      toast({ title: t("Glitter Cherries Colour required", "Couleur des cerises pailletées requise"), description: t("Please select a colour for your glitter cherries.", "Veuillez sélectionner une couleur pour vos cerises pailletées."), variant: "destructive" });
      return;
    }

    const designNeedsRibbon = selectedCake?.styleId === "retro-ribbons" || selectedCake?.styleId === "retro-ribbons-glitter";
    if ((designNeedsRibbon || selections.extras.includes("ribbons")) && !selections.ribbonColor) {
      toast({ title: t("Ribbon Colour required", "Couleur des rubans requise"), description: t("Please select a colour for your ribbons.", "Veuillez sélectionner une couleur pour vos rubans."), variant: "destructive" });
      return;
    }

    if (isGenderReveal && !selections.genderColor) {
      toast({ title: t("Inside colour required", "Couleur intérieure requise"), description: t("Please choose blue or pink for the inside of your cake.", "Veuillez choisir bleu ou rose pour l'intérieur de votre gâteau."), variant: "destructive" });
      return;
    }

    const designNeedsButterfly = selectedCake?.styleId === "butterfly-garden";
    if ((designNeedsButterfly || selections.extras.includes("butterfly")) && !selections.butterflyColor) {
      toast({ title: t("Butterfly Colour required", "Couleur du papillon requise"), description: t("Please select a colour for your butterfly.", "Veuillez sélectionner une couleur pour votre papillon."), variant: "destructive" });
      return;
    }

    // Images de référence ajoutées → commentaire obligatoire (ce qu'il faut en reprendre).
    if (selections.commentImages.length > 0 && !selections.comment.trim()) {
      toast({ title: t("Comment required", "Commentaire requis"), description: t("Please tell us what you would like us to take from your reference images.", "Merci de nous dire ce que vous souhaitez que nous reprenions de vos images de référence."), variant: "destructive" });
      commentRef.current?.focus();
      return;
    }
    
    const sizeObj = sizes.find(s => s.id === selections.size);
    const shapeObj = shapes.find(s => s.id === selections.shape);
    const flavorObj = flavors.find(f => f.id === selections.flavor);
    // Base blanche imposée : Gender Reveal, Nuage de Framboises (gâteau blanc).
    const genderWhite = selectedCake.styleId === "gender-reveal" || selectedCake.styleId === "raspberry-cloud";
    const baseColorObj = baseColors.find(c => c.id === (genderWhite ? "white" : selections.baseColor));
    const decoColorNames = selections.decorationColors.map(id => [...baseColors, GOLD_COLOUR].find(c => c.id === id)?.name || "").filter(Boolean);
    if (selectedCake.styleId === "rainbow-cake") {
      const topName = baseColors.find(c => c.id === selections.borderTopColor)?.name;
      const botName = baseColors.find(c => c.id === selections.borderBottomColor)?.name;
      if (topName) decoColorNames.push(`Top border: ${topName}`);
      if (botName) decoColorNames.push(`Bottom border: ${botName}`);
    }
    const heartBombBorder = selectedCake.styleId === "heart-bomb" && selections.shagDesignPreference === 1 && selections.borderColor ? selections.borderColor : "";
    if (heartBombBorder) {
      const borderName = baseColors.find(c => c.id === heartBombBorder)?.name;
      if (borderName) decoColorNames.push(`Border: ${borderName}`);
    }
    // Gender Reveal : la couleur intérieure n'apparaît JAMAIS dans le
    // récapitulatif de la cliente (27.11.2026) — seulement dans
    // order_items.inside_color ci-dessous (admin, étiquettes).
    // Dedicated field for order_items.inside_color — deliberately NOT the
    // same value as decoColorNames above (that's cart-display-only text and
    // is never sent to the server; see order-whitelist.ts). Always French:
    // this reaches Notion's production agenda, an internal FR-speaking
    // surface, not the customer-facing language. "" (-> null) for every
    // design other than Gender Reveal.
    const insideColorFr = isGenderReveal
      ? (selections.genderColor === "pink" ? "Rose" : selections.genderColor === "blue" ? "Bleu" : "")
      : "";
    const roseColorName = selections.roseColor ? baseColors.find(c => c.id === selections.roseColor)?.name : "";
    if (roseColorName) decoColorNames.push(`Roses: ${roseColorName}`);
    const textColorObj = [...baseColors, GOLD_COLOUR].find(c => c.id === selections.textColor);
    const goldExtras = getGoldExtras();
    const shagExtras = getShagExtras();
    const darkExtras = getDarkExtras();

    // Format the cake text according to style
    let finalText = selections.cakeText;
    if (selections.textStyle === "uppercase") {
      finalText = selections.cakeText.toUpperCase();
    }
    
    const extrasNames = [
      ...selections.extras.map(id => catalogExtras.find(e => e.id === id)?.name || ""),
      ...goldExtras.map((id) => (id === GOLD_TEXT_EXTRA ? "Gold text" : "Gold hearts")),
      ...shagExtras.map((id) => extraColoursName(extraColoursCount(id))),
      ...darkExtras.map(() => darkColourName()),
      ...grExtras.map(() => "Gender Reveal"),
    ];
    const selectedRibbonColor = ribbonColors.find(c => c.id === selections.ribbonColor);
    const selectedButterflyColor = butterflyColors.find(c => c.id === selections.butterflyColor);
    const candlesWithDigit = selections.candles.map((c) =>
      c.id === NUMBER_CANDLE_ID ? { ...c, digits: numberCandleDigits } : c
    );

    // Absolute URL of the catalogue design photo the customer chose. When
    // the design has several option photos, that's the exact one they
    // clicked (selections.shagDesignPreference — the same index behind the
    // "[Preferred design: Option N]" comment); otherwise it's the design's
    // single photo. For an Inspiration cake, selectedCake.image IS the
    // inspiration photo itself (the exact design actually chosen, not just
    // a loose reference) — shown here too now, so the cart/admin/invoice
    // can display it instead of an unhelpful "Inspiration #N" label. Still
    // also carried in imageUrls below, unchanged — no second image system.
    const chosenDesignImage =
      selectedCake.images && selectedCake.images.length > 1
        ? selectedCake.images[selections.shagDesignPreference] ?? selectedCake.images[0]
        : selectedCake.image || null;
    const designImageUrl = chosenDesignImage
      ? new URL(chosenDesignImage, window.location.origin).href
      : null;

    const added = addItem({
      id: "",
      product: isRectangleSize(selections.size) ? "rectangle_cake" : "bento_cake",
      orderDate: selections.orderDate ? format(selections.orderDate, "yyyy-MM-dd") : "",
      orderTime: "",
      size: selections.size,
      sizeName: sizeObj?.name || "",
      shape: selections.shape,
      shapeName: shapeObj?.name || "",
      flavor: selections.flavor,
      flavorName: flavorObj?.name || "",
      // An Inspiration cake's styleId is always the generic "inspiration"
      // (every colour-config/exclusion lookup keyed by styleId elsewhere in
      // this file relies on that constant string, so it must stay
      // unchanged) — but the server's design price table can't charge a
      // single price for ~80 different inspiration photos under one shared
      // id. selectedCake.id is already the per-photo identifier
      // ("inspiration-N", set in openInspiration()); send THAT as the
      // design/style actually priced and stored, only for this one case.
      style: selectedCake.styleId === "inspiration" ? selectedCake.id : selectedCake.styleId,
      // Nom du design dans la langue du parcours (designs qui ont un nom français).
      styleName: (grAddon ? "Gender Reveal · " : "") + (styleNamesFr[selectedCake.styleId] ? t(selectedCake.styleName, styleNamesFr[selectedCake.styleId]) : selectedCake.styleName),
      baseColor: genderWhite ? "white" : selections.baseColor,
      baseColorName: baseColorObj?.name || "",
      decorationColor: [
        ...selections.decorationColors,
        ...(selections.roseColor ? [`roses-${selections.roseColor}`] : []),
        ...(heartBombBorder ? [`border-${heartBombBorder}`] : []),
      ].join(", "),
      decorationColorName: decoColorNames.join(", "),
      insideColor: insideColorFr,
      cakeText: finalText,
      textColor: selections.textColor,
      textColorName: textColorObj?.name || "",
      textStyle: selections.textStyle,
      extras: [...selections.extras, ...goldExtras, ...shagExtras, ...darkExtras, ...grExtras],
      extrasNames,
      ribbonColor: selections.ribbonColor,
      ribbonColorName: selectedRibbonColor?.name || "",
      butterflyColor: selections.butterflyColor,
      butterflyColorName: selectedButterflyColor?.name || "",
      glitterColorName: glitterColors.find(c => c.id === selections.glitterColor)?.name || "",
      glitterCherriesColorName: glitterCherriesColors.find(c => c.id === selections.glitterCherriesColor)?.name || "",
      candles: candlesWithDigit,
      comment: selectedCake.images && selectedCake.images.length > 1
        ? `[Preferred design: Option ${selections.shagDesignPreference + 1}]${selections.comment ? " " + selections.comment : ""}`
        : selections.comment,
      designImageUrl,
      imageUrls: selectedCake.styleId === "inspiration" ? [selectedCake.image] : [],
      // 13.10.2026 : l'image à imprimer (« Printed picture ») n'était jamais
      // envoyée — seules les images de référence partaient. Elle est
      // maintenant la PREMIÈRE photo de l'article (order_items.reference_images[0]).
      imageFiles: [
        ...((selectedCake.styleId === "printed-picture" || selections.extras.includes("printed-picture")) && selections.printedImage ? [selections.printedImage] : []),
        ...selections.commentImages,
      ],
      total: calculatePrice(),
    });
    if (!added.ok) {
      toast({
        title: t("Date mismatch", "Date incompatible"),
        description: t(
          "This item's date doesn't match the rest of your cart. Please place a separate order.",
          "La date de cet article ne correspond pas au reste de votre panier. Merci de passer une commande séparée."
        ),
        variant: "destructive",
      });
      return;
    }
    setSheetOpen(false);
    if (embedded) onEmbeddedClose?.();
    // Let the dialog finish its close animation before unmounting its content —
    // clearing it immediately can leave Radix's body pointer-events lock stuck.
    setTimeout(() => setSelectedCake(null), 350);
  };

  // Split candles into packs and individuals
  const packCandles = candles.filter(c => c.hasPack);
  const individualCandles = candles.filter(c => !c.hasPack);

  // Ouvre le panneau pour une photo d'inspiration donnee
  const openInspiration = (index: number) => {
    if (isNaN(index) || index < 0 || index >= inspirationItems.length) return;
    // inspirationItems[index].id is the stable, image-number-derived
    // identifier registered explicitly on each entry in
    // src/data/inspirations.ts (NOT derived from this array position/index
    // — the array can be reordered, or an entry added/removed, without
    // ever changing which id refers to which photo). This id is what gets
    // sent to the server as order_items.design (see addItem() above) and
    // must match a key in supabase/functions/_shared/pricing.ts's
    // INSPIRATION_DESIGNS table exactly.
    const inspirationId = inspirationItems[index].id;
    handleSelectCake({
      id: inspirationId,
      name: t(`Inspiration Cake #${index + 1}`, `Gâteau d'inspiration n°${index + 1}`),
      description: t("Based on the inspiration photo you selected", "D'après la photo d'inspiration que vous avez sélectionnée"),
      image: inspirationItems[index].src,
      styleId: "inspiration",
      styleName: `Inspiration #${index + 1}`,
      stylePrice: inspirationItems[index].price,
      disableText: false,
    } as (typeof catalog)[number]);
  };

  // Lien direct /catalog?inspiration=N
  useEffect(() => {
    if (embedded) return;
    const param = searchParams.get("inspiration");
    if (param === null) return;
    openInspiration(parseInt(param, 10));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mode integre : la page parente pilote l'ouverture
  useEffect(() => {
    if (!embedded) return;
    if (inspirationIndex === null || inspirationIndex === undefined) return;
    openInspiration(inspirationIndex);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [embedded, inspirationIndex]);

  // Arrivee depuis l'accueil avec une ancre : on descend jusqu'a la section
  useEffect(() => {
    if (embedded) return;
    const ancre = window.location.hash.replace("#", "");
    if (!ancre) return;
    const cible = document.getElementById(ancre);
    if (cible) {
      requestAnimationFrame(() => cible.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
  }, []);

  useEffect(() => {
    if (embedded) return;
    document.title = "Bento Cakes – Bento Cake Studio";
    return () => {
      document.title = "Bento Cake Studio Geneva";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addToCartButton = (
    <Button
      className="w-full bg-primary hover:bg-primary/90 text-primary-foreground py-2.5 text-lg lg:text-base whitespace-nowrap rounded-none"
      onClick={handleAddToCart}
    >
      {t("Add to Cart", "Ajouter au panier")}
    </Button>
  );

  const sheetBlock = (
    <>
      {/* Catalog Sheet */}
      <TooltipProvider delayDuration={200}>
      <Sheet open={sheetOpen} onOpenChange={(open) => { setSheetOpen(open); if (!open && embedded) onEmbeddedClose?.(); }}>
        <SheetContent className="w-[95vw] max-w-3xl lg:max-w-5xl max-h-[88vh] overflow-y-auto rounded-none p-6 md:p-10">
          <SheetHeader>
            <SheetTitle className="font-sans uppercase tracking-[0.105em] text-lg font-semibold">
              {selectedCake ? (grAddon ? "Gender Reveal · " : "") + t(selectedCake.name, cakeNameFr[selectedCake.id] ?? selectedCake.name) : ""}
            </SheetTitle>
            <SheetDescription>
              {t("Customise your cake options", "Personnalisez les options de votre gâteau")}
            </SheetDescription>

          </SheetHeader>
          
          {selectedCake && (
            <>
            <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-8 lg:items-start">
            <div className="mt-1 space-y-3">
              <div className="aspect-square w-full max-w-[280px] mx-auto rounded-none overflow-hidden bg-muted/30">
                <img
                  src={
                    selectedCake.images && selectedCake.images.length > 1
                      ? selectedCake.images[selections.shagDesignPreference] ?? selectedCake.image
                      : selectedCake.image
                  }
                  alt={selectedCake.name}
                  className="w-full h-full object-cover"
                />
              </div>

              {/* Gender Reveal : style de déco (Simple, Retro, Heart Bomb, Shag, Bordure, Butterfly) */}
              {isGenderReveal && (
                <div className="space-y-2" data-testid="gender-reveal-styles">
                  <p className="text-[14px] font-semibold text-foreground">{t("Decoration style", "Style de déco")}</p>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {GENDER_REVEAL_STYLE_IDS.map((sid) => {
                      const c = catalog.find((x) => x.styleId === sid);
                      if (!c) return null;
                      const active = selectedCake.styleId === sid;
                      const label = sid === "gender-reveal" ? t("Simple", "Simple") : sid === "normal-with-border" ? t("Border", "Bordure") : t(c.name, cakeNameFr[c.id] ?? c.name);
                      return (
                        <button
                          key={sid}
                          type="button"
                          onClick={() => switchGenderRevealStyle(sid)}
                          aria-pressed={active}
                          className={cn("flex flex-col items-center gap-1 p-1 rounded-none border transition-all", active ? "border-primary ring-2 ring-primary" : "border-border hover:border-primary/50")}
                        >
                          <img src={c.image} alt={label} className="w-full aspect-square object-cover" loading="lazy" />
                          <span className="text-[11px] leading-tight text-center text-foreground">{label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {grAddon
                      ? t(`The options below are those of this design. Gender Reveal inside: + CHF ${GENDER_REVEAL_EXTRA_PRICE[selections.size] ?? 0}.`,
                          `Les options ci-dessous sont celles de ce design. Intérieur Gender Reveal : + CHF ${GENDER_REVEAL_EXTRA_PRICE[selections.size] ?? 0}.`)
                      : t("Choose a style to add its decorations (ribbons, hearts, border…).", "Choisissez un style pour ajouter ses décorations (rubans, cœurs, bordure…).")}
                  </p>
                </div>
              )}

              {/* Pickup Date Selection */}
              <div className="space-y-2">
                <label className="text-[14px] font-semibold text-foreground flex items-center gap-1">
                  {t("Pickup date", "Date de retrait")} <span className="text-destructive">*</span>
                  <Tooltip>
                    <TooltipTrigger asChild><Info className="w-3.5 h-3.5 text-muted-foreground cursor-help" /></TooltipTrigger>
                    <TooltipContent><p className="text-xs max-w-[200px]">{t("Choose your pick-up date (minimum 2 days in advance).", "Choisissez votre date de retrait (minimum 2 jours à l'avance).")}</p></TooltipContent>
                  </Tooltip>
                </label>
                <Popover open={calOpen} onOpenChange={setCalOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      disabled={!MULTI_DATE_FULFILLMENT_ENABLED && !!cartOrderDate}
                      className={cn(
                        "w-full justify-start text-left font-normal normal-case",
                        !selections.orderDate && "text-muted-foreground",
                        !MULTI_DATE_FULFILLMENT_ENABLED && cartOrderDate && "opacity-60 cursor-not-allowed"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {selections.orderDate ? (
                        format(selections.orderDate, "dd.MM.yyyy")
                      ) : (
                        <span>{t("Select a date", "Choisir une date")}</span>
                      )}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <OrderCalendar
                      selected={selections.orderDate || undefined}
                      onSelect={(date) => { setSelections({ ...selections, orderDate: date || null }); setCalOpen(false); }}
                      disabled={(date) => {
                        // Food-order lead time: J0/J+1 blocked, J+2+
                        // selectable (was wrongly hardcoded to J+4 here,
                        // which made the J+2/J+3 express-surcharge tier
                        // unreachable from this page — see src/lib/orderDates.ts,
                        // the single shared source of truth for this rule).
                        if (isOrderDateDisabled(date)) return true;
                        return fullyBookedDates.some(
                          (bookedDate) => bookedDate.toDateString() === date.toDateString()
                        );
                      }}
                      initialFocus
                      className={cn("p-3 pointer-events-auto")}
                    />
                  </PopoverContent>
                </Popover>
                {/* Outside the Popover on purpose: PopoverContent unmounts
                    the instant a date is picked (onSelect above closes it),
                    so a notice placed inside it can never survive past that
                    same tap/click on mobile OR desktop — it would only ever
                    flash for an instant. Placed here, keyed off
                    selections.orderDate directly, it stays visible once a
                    date is chosen, which is exactly what a touch device (no
                    hover) needs to actually see it. */}
                {expressCalendarNotice(selections.orderDate || null, lang) && (
                  <p className="text-[10px] italic text-muted-foreground">ⓘ {expressCalendarNotice(selections.orderDate || null, lang)}</p>
                )}
                {!MULTI_DATE_FULFILLMENT_ENABLED && cartOrderDate && (
                  <p className="text-xs text-muted-foreground">
                    {t(
                      `All items in this order will be prepared for ${format(new Date(cartOrderDate), "dd.MM.yyyy")}. To order for another date, please place a separate order.`,
                      `Tous les articles de cette commande seront préparés pour le ${format(new Date(cartOrderDate), "dd.MM.yyyy")}. Pour commander pour une autre date, veuillez passer une commande séparée.`
                    )}
                  </p>
                )}
              </div>

              {/* Size Selection with box images */}
              <div className="space-y-2">
                <label className="text-[14px] font-semibold text-foreground flex items-center gap-1">
                  {t("Size", "Taille")} <span className="text-destructive">*</span>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Info className="w-3.5 h-3.5 text-muted-foreground cursor-help" />
                    </TooltipTrigger>
                    <TooltipContent>
                      <p className="text-xs max-w-[260px]">
                        {t("Choose the size of your cake.", "Choisissez la taille de votre gâteau.")}
                        <br />
                        {t(sizeInfoSummary.en, sizeInfoSummary.fr)}
                      </p>
                    </TooltipContent>
                  </Tooltip>
                </label>
                {(() => {
                  // Bento Box and Retro Box are the same size (Small) in two
                  // presentations, so the size menu offers "Small" once and a
                  // separate box menu appears when the design allows both.
                  // selections.size still stores the box id ("bento"/"retro"),
                  // so cart, order and pricing data are unchanged.
                  const available = sizes.filter((size) => selectedCake && size.id in selectedCake.stylePrice);
                  const smallBoxes = available.filter((size) => SMALL_BOX_IDS.includes(size.id));
                  const isSmall = SMALL_BOX_IDS.includes(selections.size);
                  const sizeOptions = [
                    ...(smallBoxes.length > 0
                      ? [{ id: SMALL_SIZE_VALUE, label: t("Small", "Petit"), price: smallBoxes[0].price, image: smallBoxes[0].image, info: sizeInfo[smallBoxes[0].id] }]
                      : []),
                    ...available
                      .filter((size) => !SMALL_BOX_IDS.includes(size.id))
                      .map((size) => ({ id: size.id, label: t(size.name, sizeNameFr[size.id] ?? size.name), price: size.price, image: size.image, info: sizeInfo[size.id] })),
                  ];
                  // No price next to the boxes: the design supplement differs
                  // per box and is already shown just below ("Design : … ·
                  // +CHF N"), so a price here only read like an extra charge.
                  return (
                    <>
                      <Select
                        value={isSmall ? SMALL_SIZE_VALUE : selections.size}
                        onValueChange={(value) => {
                          if (value === SMALL_SIZE_VALUE) {
                            if (!isSmall) changeSize(smallBoxes[0].id);
                          } else {
                            changeSize(value);
                          }
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder={t("Select size", "Choisir une taille")} />
                        </SelectTrigger>
                        <SelectContent className="w-[var(--radix-select-trigger-width)] max-w-[95vw]">
                          {sizeOptions.map((option) => (
                            <SelectItem
                              key={option.id}
                              value={option.id}
                              itemText={`${option.label} - CHF ${option.price}`}
                            >
                              <div className="flex items-start gap-2 py-0.5 w-full">
                                <img src={option.image} alt={option.label} className="w-28 h-28 object-contain flex-shrink-0" />
                                <div className="min-w-0 flex-1">
                                  <span className="block">{option.label} - CHF {option.price}</span>
                                  {option.info && (
                                    <span className="block text-xs text-primary/80 whitespace-normal leading-snug mt-0.5">
                                      {t(option.info.en, option.info.fr)}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      {/* Rectangle M / L : parts (et dimensions du M) rappelées une fois la taille choisie. */}
                      {isRectangleSize(selections.size) && sizeInfo[selections.size] && (
                        <p className="text-xs text-primary/80 mt-1" data-testid="rectangle-size-details">
                          {t(sizeInfo[selections.size].en, sizeInfo[selections.size].fr)}
                        </p>
                      )}

                      {/* Box choice — only for Small, and only when the design
                          comes in both boxes; otherwise just name the box. */}
                      {isSmall && smallBoxes.length > 1 && (
                        <div className="space-y-2 pt-2">
                          <label className="text-[14px] font-semibold text-foreground flex items-center gap-1">
                            {t("Box choice", "Choix de la boîte")} <span className="text-destructive">*</span>
                          </label>
                          <Select
                            value={selections.size}
                            onValueChange={(value) => changeSize(value)}
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="w-[var(--radix-select-trigger-width)] max-w-[95vw]">
                              {smallBoxes.map((box, i) => {
                                const name = t(box.name, sizeNameFr[box.id] ?? box.name);
                                return (
                                  <SelectItem
                                    key={box.id}
                                    value={box.id}
                                    itemText={name}
                                  >
                                    <div className="flex items-start gap-2 py-0.5 w-full">
                                      <img src={box.image} alt={name} className="w-28 h-28 object-contain flex-shrink-0" />
                                      <div className="min-w-0 flex-1">
                                        <span className="block">
                                          {name}
                                        </span>
                                        {sizeDesc[box.id] && (
                                          <span className="block text-xs text-muted-foreground whitespace-normal leading-snug mt-0.5">
                                            {t(sizeDesc[box.id].en, sizeDesc[box.id].fr)}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </SelectItem>
                                );
                              })}
                            </SelectContent>
                          </Select>
                        </div>
                      )}

                    </>
                  );
                })()}

                {/* Design supplement — shown right after size is chosen */}
                {(() => {
                  const surcharge = getDesignSurcharge();
                  if (!surcharge && surcharge !== 0) return null;
                  return (
                    <p className="mt-2 mb-1 text-[13px] text-foreground/50">
                      {t("Design", "Design")} : {selectedCake ? t(selectedCake.name, cakeNameFr[selectedCake.id] ?? selectedCake.name) : ""}
                      {surcharge > 0 && (
                        <span className="ml-1 font-semibold text-foreground/70">&middot; +CHF {surcharge}</span>
                      )}
                    </p>
                  );
                })()}
              </div>

              {/* Shape Selection */}
              {!["rectangle-signature","rectangle-raspberries","rectangle-flowers"].includes(selectedCake?.styleId ?? "") && !isRectangleSize(selections.size) && shapes.filter(s => selections.size in s.extraPrice).length > 0 && <div className="space-y-2">
                <label className="text-[14px] font-semibold text-foreground flex items-center gap-1">
                  {t("Shape", "Forme")} <span className="text-destructive">*</span>
                  <Tooltip>
                    <TooltipTrigger asChild><Info className="w-3.5 h-3.5 text-muted-foreground cursor-help" /></TooltipTrigger>
                    <TooltipContent><p className="text-xs max-w-[200px]">{t("Choose the shape of your cake.", "Choisissez la forme de votre gâteau.")}</p></TooltipContent>
                  </Tooltip>
                </label>
                <Select
                  value={selections.shape}
                  onValueChange={(value) => setSelections({ ...selections, shape: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t("Select shape", "Choisir une forme")} />
                  </SelectTrigger>
                  <SelectContent>
                    {shapes.filter((shape) => selections.size in shape.extraPrice).map((shape) => {
                      const extra = shape.extraPrice[selections.size as keyof typeof shape.extraPrice] || 0;
                      return (
                        <SelectItem key={shape.id} value={shape.id}>
                          {t(shape.name, shapeNameFr[shape.id] ?? shape.name)} {extra > 0 ? `(+CHF ${extra})` : ""}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>}

              {/* Flavor Selection */}
              <div className="space-y-2">
                <label className="text-[14px] font-semibold text-foreground flex items-center gap-1">
                  {t("Flavour", "Parfum")} <span className="text-destructive">*</span>
                  <Tooltip>
                    <TooltipTrigger asChild><Info className="w-3.5 h-3.5 text-muted-foreground cursor-help" /></TooltipTrigger>
                    <TooltipContent><p className="text-xs max-w-[200px]">{t("Choose the flavour of your cake.", "Choisissez le parfum de votre gâteau.")}</p></TooltipContent>
                  </Tooltip>
                </label>
                {(() => {
                  const renderFlavorOption = (flavor: typeof flavors[number]) => {
                    const extra = flavor.extraPrice[selections.size as keyof typeof flavor.extraPrice] || 0;
                    const info = allergenMap[flavor.id];
                    return (
                      <SelectItem
                        key={flavor.id}
                        value={flavor.id}
                        itemText={`${t(flavor.name, flavorNameFr[flavor.id] ?? flavor.name)}${extra > 0 ? ` (+CHF ${extra})` : ""}`}
                      >
                        <div className="flex items-start gap-2 w-full">
                          <img src={flavor.image} alt={flavor.name} className="w-20 h-20 object-contain flex-shrink-0" />
                          <div className="min-w-0 flex-1">
                            <span className="block whitespace-normal leading-snug">{t(flavor.name, flavorNameFr[flavor.id] ?? flavor.name)} {extra > 0 ? `(+CHF ${extra})` : ""}</span>
                            {flavorDescMap[flavor.id] && (
                              <div className="text-[10px] text-foreground/70 leading-tight mt-0.5 whitespace-normal">
                                {t(flavorDescMap[flavor.id].en, flavorDescMap[flavor.id].fr)}
                              </div>
                            )}
                          </div>
                        </div>
                      </SelectItem>
                    );
                  };
                  // No separate state: the gluten-free switch reflects the
                  // selected flavour, and flipping it swaps to that family's
                  // base flavour (Vanilla / Vanilla Gluten-Free).
                  const glutenFree = GLUTEN_FREE_FLAVOR_IDS.includes(selections.flavor);
                  const groups = glutenFree
                    ? [
                        { label: t("Gluten-Free — Standard", "Sans Gluten — Standard"), items: glutenFreeStandardFlavors },
                        { label: t("Gluten-Free — Premium", "Sans Gluten — Premium"), items: glutenFreePremiumFlavors },
                        { label: t("Gluten-Free — Deluxe", "Sans Gluten — Deluxe"), items: glutenFreeDeluxeFlavors },
                      ]
                    : [
                        { label: t("Standard", "Standard"), items: standardFlavors },
                        { label: t("Premium", "Premium"), items: premiumFlavors },
                        { label: t("Deluxe", "Deluxe"), items: deluxeFlavors },
                      ];
                  // Rectangle M : seulement les parfums qui ont un tarif dans cette taille (pas de sans gluten).
                  // Gender Reveal : seulement Vanille et Chocolat (normal ou sans gluten).
                  const forSize = (items: typeof flavors) => items.filter((f) => selections.size in f.extraPrice && flavourAllowedForDesign(f.id, selectedCake?.styleId, grExtras));
                  const sizeGroups = groups.map((g) => ({ ...g, items: forSize(g.items) })).filter((g) => g.items.length > 0);
                  const glutenFreeOffered = forSize([...glutenFreeStandardFlavors, ...glutenFreePremiumFlavors, ...glutenFreeDeluxeFlavors]).length > 0;
                  return (
                    <>
                    <Select
                      value={selections.flavor}
                      onValueChange={(value) => setSelections({ ...selections, flavor: value })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder={t("Select flavour", "Choisir un parfum")} />
                      </SelectTrigger>
                      <SelectContent nativeScroll className="w-[min(90vw,420px)]">
                        {sizeGroups.map((group) => (
                          <SelectGroup key={group.label}>
                            <SelectLabel>{group.label}</SelectLabel>
                            {group.items.map(renderFlavorOption)}
                          </SelectGroup>
                        ))}
                      </SelectContent>
                    </Select>
                    {glutenFreeOffered && <GlutenFreeToggle
                      value={glutenFree}
                      onChange={(gf) => setSelections({ ...selections, flavor: gf ? GF_STANDARD_FLAVOR_IDS[0] : STANDARD_FLAVOR_IDS[0] })}
                    />}
                    </>
                  );
                })()}
                {isGenderReveal && (
                  <p className={`text-xs ${selections.flavor ? "text-muted-foreground" : "text-destructive font-medium"}`} data-testid="gender-reveal-flavour-hint">
                    {t("For a Gender Reveal, please choose Vanilla or Chocolate.", "Pour un Gender Reveal, choisissez Vanille ou Chocolat.")}
                  </p>
                )}
                <AllergenNotice className="pt-1" />
              </div>

              {/* Design Display — hidden */}

              {/* Shag Cake Design Preference */}
              {selectedCake?.images && selectedCake.images.length > 1 && !["retro-vintage", "shag-cake", "printed-picture", "custom-drawing", "roses-please", "butterfly-garden", "gender-reveal"].includes(selectedCake.styleId) && (
                <div className="space-y-2">
                  <label className="text-[14px] font-semibold text-foreground">{t("Choose your preferred design", "Choisissez votre design préféré")}</label>
                  <div className="grid grid-cols-2 gap-3">
                    {selectedCake.images.map((img, i) => (
                      <button
                        key={i}
                        onClick={() => setSelections(prev => ({ ...prev, shagDesignPreference: i, ...(selectedCake.styleId === "heart-bomb" && i !== 1 ? { borderColor: "" } : {}), ...(selectedCake.styleId === "gems" && i === 0 ? { extras: prev.extras.filter(e => e !== "ribbons"), ribbonColor: "" } : {}) }))}
                        className={cn(
                          "rounded-none overflow-hidden border-2 transition-all aspect-square",
                          selections.shagDesignPreference === i
                            ? "border-primary ring-2 ring-primary/30"
                            : "border-transparent hover:border-muted-foreground/30"
                        )}
                      >
                        <img src={img} alt={`Design option ${i + 1}`} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                  {/* Variant labels */}
                  {selectedCake.styleId === "gems" && (
                    <div className="grid grid-cols-2 gap-3 text-xs text-center text-muted-foreground">
                      <span>{t("Without borders", "Sans bordures")}</span>
                      <span>{t("With borders", "Avec bordures")}</span>
                    </div>
                  )}
                  {/* Non-comestibles notice for Gems design */}
                  {selectedCake.styleId === "gems" && (
                    <p className="text-xs text-muted-foreground italic">
                      {t("Gem decorations are non-edible — remove before serving.", "Les décorations en gemmes ne sont pas comestibles — à retirer avant dégustation.")}
                    </p>
                  )}
                  {/* Heart Bomb : photo 2 = avec bordures → couleur de la bordure */}
                  {selectedCake.styleId === "heart-bomb" && (
                    <>
                      <div className="grid grid-cols-2 gap-3 text-xs text-center text-muted-foreground">
                        <span>{t("Without border", "Sans bordure")}</span>
                        <span>{t("With borders", "Avec bordures")}</span>
                      </div>
                      {selections.shagDesignPreference === 1 && (
                        <div className="space-y-2 pt-2">
                          <label className="text-[14px] font-semibold text-foreground flex items-center gap-1">
                            {t("Border colour", "Couleur de la bordure")} <span className="text-destructive">*</span>
                          </label>
                        <Select value={selections.borderColor ?? ""} onValueChange={(v) => setSelections({ ...selections, borderColor: v })}>
                          <SelectTrigger>
                            <SelectValue placeholder={t("Select a colour", "Choisir une couleur")} />
                          </SelectTrigger>
                          <SelectContent className="w-[min(90vw,280px)]">
                            {baseColors.map(color => (
                              <SelectItem key={color.id} value={color.id} itemText={t(color.name, colourFr[color.name] ?? color.name)}>
                                <span className="flex items-center gap-2.5">
                                  <span className="w-4 h-4 rounded-full flex-shrink-0 border" style={{ backgroundColor: color.color, borderColor: (color.id === "white" || color.id === "cream") ? "#bbb" : "transparent" }} />
                                  <span>{t(color.name, colourFr[color.name] ?? color.name)}</span>
                                </span>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Base Colour Selection */}
              {colorCfg.showBase && (
              <div className="space-y-2">
                <label className="text-[14px] font-semibold text-foreground flex items-center gap-1">
                  {t("Base colour", "Couleur de base")} <span className="text-destructive">*</span>
                  <Tooltip>
                    <TooltipTrigger asChild><Info className="w-3.5 h-3.5 text-muted-foreground cursor-help" /></TooltipTrigger>
                    <TooltipContent><p className="text-xs max-w-[200px]">{t("Choose the main colour of your cake.", "Choisissez la couleur principale de votre gâteau.")}</p></TooltipContent>
                  </Tooltip>
                </label>
                {colorCfg.baseNote && (
                  <p className="text-xs text-muted-foreground italic">{colorCfg.baseNote}</p>
                )}
<div
                  className={cn(
                    "overflow-hidden transition-all duration-300 ease-in-out",
                    DARK_COLOR_IDS.has(selections.baseColor)
                      ? "max-h-20 opacity-100 mt-1"
                      : "max-h-0 opacity-0 pointer-events-none"
                  )}
                >
                  <p className="flex items-start gap-1.5 text-[12px] leading-relaxed text-primary/80">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-3.5 h-3.5 flex-shrink-0 mt-[1px]" aria-hidden="true">
                      <path fillRule="evenodd" d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-7-4a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM9 9a.75.75 0 0 0 0 1.5h.253a.25.25 0 0 1 .244.304l-.459 2.066A1.75 1.75 0 0 0 10.747 15H11a.75.75 0 0 0 0-1.5h-.253a.25.25 0 0 1-.244-.304l.459-2.066A1.75 1.75 0 0 0 9.253 9H9Z" clipRule="evenodd" />
                    </svg>
                    {t("Please note: darker colours may leave temporary colour on the lips.", "À noter : les couleurs foncées peuvent temporairement laisser des traces sur les lèvres.")}
                  </p>
                </div>
                <Select value={selections.baseColor} onValueChange={(v) => setSelections({ ...selections, baseColor: v })}>
                  <SelectTrigger>
                    <SelectValue placeholder={t("Select a colour", "Choisir une couleur")} />
                  </SelectTrigger>
                  <SelectContent className="w-[min(90vw,280px)]">
                    {baseColors.map(color => (
                      <SelectItem key={color.id} value={color.id} itemText={t(color.name, colourFr[color.name] ?? color.name)}>
                        <span className="flex items-center gap-2.5">
                          <span className="w-4 h-4 rounded-full flex-shrink-0 border" style={{ backgroundColor: color.color, borderColor: (color.id === "white" || color.id === "cream") ? "#bbb" : "transparent" }} />
                          <span>{t(color.name, colourFr[color.name] ?? color.name)}</span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {darkColourPrice(selections.size) > 0 && (
                  <p className="text-xs text-muted-foreground" data-testid="dark-colour-note">
                    {t(`Black or burgundy: dark colour supplement + CHF ${chf(darkColourPrice(selections.size))} per cake.`,
                      `Noir ou Bordeaux : supplément couleur foncée + CHF ${chf(darkColourPrice(selections.size))} par gâteau.`)}
                  </p>
                )}
              </div>
              )}

              {/* Secondary colour section, label and limit depend on the design */}
              {colorCfg.secondaryLabel && (() => {
                // Règles de couleurs (10.12.2026) : N couleurs incluses selon la
                // taille, puis + CHF (prix de la taille) chacune, jusqu'au maximum
                // (une écriture d'une autre couleur prend une place).
                // Les cases s'ouvrent une à une au-delà des couleurs incluses.
                const rule = colourRuleFor(selectedCake.styleId, selections.size);
                const usage = colourUsage(colourCtx());
                const maxColors = rule ? rule.max - (usage?.textNew ? 1 : 0) : colorCfg.secondaryMax;
                const included = rule?.included;
                const slotCount = included !== undefined
                  ? Math.min(Math.max(maxColors, selections.decorationColors.length), Math.max(included, selections.decorationColors.length + 1))
                  : maxColors;
                const extraCount = usage?.extra ?? 0;
                const unitPrice = rule?.price ?? 0;
                const slotPlaceholder = (i: number) => {
                  if (included !== undefined) {
                    if (i === 0) return t("Colour 1 * (included)", "Couleur 1 * (incluse)");
                    return i < included
                      ? t(`Colour ${i + 1} (included)`, `Couleur ${i + 1} (incluse)`)
                      : t(`Colour ${i + 1} (+ CHF ${unitPrice})`, `Couleur ${i + 1} (+ CHF ${unitPrice})`);
                  }
                  return maxColors > 1 ? (i === 0 ? t("Colour 1 *", "Couleur 1 *") : t(`Colour ${i + 1} (optional)`, `Couleur ${i + 1} (optionnel)`)) : t("Select a colour", "Choisir une couleur");
                };
                return (
              <div className="space-y-2">
                <label className="text-[14px] font-semibold text-foreground flex items-center gap-1">
                  {t(colorCfg.secondaryLabel, secondaryLabelFr[colorCfg.secondaryLabel] ?? colorCfg.secondaryLabel)} <span className="text-destructive cursor-help">
                    <Tooltip>
                      <TooltipTrigger asChild><span>*</span></TooltipTrigger>
                      <TooltipContent><p className="text-xs max-w-[200px]">{t(`Choose up to ${maxColors} ${maxColors === 1 ? "colour" : "colours"} for your design.`, `Choisissez jusqu'à ${maxColors} ${maxColors === 1 ? "couleur" : "couleurs"} pour votre design.`)}</p></TooltipContent>
                    </Tooltip>
                  </span>
                  <Tooltip>
                    <TooltipTrigger asChild><Info className="w-3.5 h-3.5 text-muted-foreground cursor-help" /></TooltipTrigger>
                    <TooltipContent><p className="text-xs max-w-[200px]">{t("Choose the colours for this part of your cake.", "Choisissez les couleurs pour cette partie de votre gâteau.")}</p></TooltipContent>
                  </Tooltip>
                </label>
                {included !== undefined ? (
                <div className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 space-y-0.5" data-testid="shag-included-colours">
                  <p className="text-sm font-semibold text-primary">
                    {included === 1 ? t("1 colour included", "1 couleur incluse") : t(`${included} colours included`, `${included} couleurs incluses`)}
                    {colorCfg.showBase && t(" (plus the base colour)", " (en plus de la couleur de base)")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t(`Each extra colour: + CHF ${unitPrice}, up to ${rule?.max} colours. A text colour that isn't on the cake counts as one. Tell us how you'd like them arranged in the comments.`,
                      `Chaque couleur en plus : + CHF ${unitPrice}, jusqu'à ${rule?.max} couleurs. Une écriture d'une autre couleur que le gâteau compte comme une couleur. Précisez leur disposition dans les commentaires.`)}
                    {selectedCake.styleId === "custom-drawing" && t(" The drawing colours are chosen here.", " Les couleurs du dessin se choisissent ici.")}
                  </p>
                </div>
                ) : maxColors > 1 && (
                <p className="text-xs text-muted-foreground">
                  {t(`Choose up to ${maxColors} colours. Tell us how you'd like them arranged in the comments.`, `Choisissez jusqu'à ${maxColors} couleurs. Précisez leur disposition dans les commentaires.`)}
                </p>
                )}
                {darkColourPrice(selections.size) > 0 && (
                  <p className="text-xs text-muted-foreground" data-testid="dark-colour-note-deco">
                    {t(`Black or burgundy: dark colour supplement + CHF ${chf(darkColourPrice(selections.size))} per cake.`,
                      `Noir ou Bordeaux : supplément couleur foncée + CHF ${chf(darkColourPrice(selections.size))} par gâteau.`)}
                  </p>
                )}
<div
                  className={cn(
                    "overflow-hidden transition-all duration-300 ease-in-out",
                    selections.decorationColors.some(c => DARK_COLOR_IDS.has(c))
                      ? "max-h-20 opacity-100 mt-1"
                      : "max-h-0 opacity-0 pointer-events-none"
                  )}
                >
                  <p className="flex items-start gap-1.5 text-[12px] leading-relaxed text-primary/80">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-3.5 h-3.5 flex-shrink-0 mt-[1px]" aria-hidden="true">
                      <path fillRule="evenodd" d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-7-4a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM9 9a.75.75 0 0 0 0 1.5h.253a.25.25 0 0 1 .244.304l-.459 2.066A1.75 1.75 0 0 0 10.747 15H11a.75.75 0 0 0 0-1.5h-.253a.25.25 0 0 1-.244-.304l.459-2.066A1.75 1.75 0 0 0 9.253 9H9Z" clipRule="evenodd" />
                    </svg>
                    {t("Please note: darker colours may leave temporary colour on the lips.", "À noter : les couleurs foncées peuvent temporairement laisser des traces sur les lèvres.")}
                  </p>
                </div>
                <div className="space-y-2">
                  {Array.from({ length: slotCount }, (_, i) => (
                    <Select
                      key={i}
                      value={selections.decorationColors[i] ?? ""}
                      onValueChange={(v) => {
                        const slots = Array.from({ length: maxColors }, (_, j) => selections.decorationColors[j] ?? "");
                        slots[i] = v === "__none__" ? "" : v;
                        setSelections({ ...selections, decorationColors: slots.filter(s => s !== "" && s !== "__none__") });
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder={slotPlaceholder(i)} />
                      </SelectTrigger>
                      <SelectContent className="w-[min(90vw,280px)]">
                        {i > 0 && (
                          <SelectItem value="__none__" itemText="—">
                            <span className="text-muted-foreground italic">{t("— None —", "— Aucune —")}</span>
                          </SelectItem>
                        )}
                        {baseColors.map(color => (
                          <SelectItem key={color.id} value={color.id} itemText={t(color.name, colourFr[color.name] ?? color.name)}>
                            <span className="flex items-center gap-2.5">
                              <span className="w-4 h-4 rounded-full flex-shrink-0 border" style={{ backgroundColor: color.color, borderColor: (color.id === "white" || color.id === "cream") ? "#bbb" : "transparent" }} />
                              <span>{t(color.name, colourFr[color.name] ?? color.name)}</span>
                            </span>
                          </SelectItem>
                        ))}
                        {/* Option Gold (01.12.2026) : cœurs dorés du Heart Bomb, supplément selon la taille. */}
                        {selectedCake.styleId === HEART_BOMB_STYLE && goldAvailableFor(GOLD_HEARTS_EXTRA, selections.size) && (
                          <SelectItem value={GOLD_COLOUR.id} itemText={goldOptionLabel(lang === "fr" ? "fr" : "en")} data-testid="heart-colour-gold">
                            <span className="flex items-center gap-2.5">
                              <span className="w-4 h-4 rounded-full flex-shrink-0 border border-transparent" style={{ background: "linear-gradient(135deg,#F7E7A1,#D4AF37,#A67C00)" }} />
                              <span>{goldOptionLabel(lang === "fr" ? "fr" : "en")}</span>
                              <span className="text-primary font-medium">{goldPriceTag(GOLD_HEARTS_EXTRA)}</span>
                            </span>
                          </SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                  ))}
                </div>
                {selections.decorationColors.length > 0 && included !== undefined ? (
                  <p className="text-xs text-primary font-medium" data-testid="shag-colour-count">
                    {extraCount > 0
                      ? t(`${usage?.used} colours${usage?.textNew ? " (text included)" : ""}: ${included} included + ${extraCount} × CHF ${unitPrice} = CHF ${extraCount * unitPrice}`,
                          `${usage?.used} couleurs${usage?.textNew ? " (écriture comprise)" : ""} : ${included} incluse${included === 1 ? "" : "s"} + ${extraCount} × CHF ${unitPrice} = CHF ${extraCount * unitPrice}`)
                      : t(`${usage?.used ?? selections.decorationColors.length}/${included} included colours`, `${usage?.used ?? selections.decorationColors.length}/${included} couleur${included === 1 ? "" : "s"} incluse${included === 1 ? "" : "s"}`)}
                  </p>
                ) : selections.decorationColors.length > 0 && (
                  <p className="text-xs text-primary font-medium">{selections.decorationColors.length}/{maxColors} {t("colours selected", "couleurs sélectionnées")}</p>
                )}
              </div>
                );
              })()}

              {/* Rose Colour, Roses Please only */}
              {colorCfg.roseColor && (
              <div className="space-y-2">
                <label className="text-[14px] font-semibold text-foreground flex items-center gap-1">
                  {t("Roses colour", "Couleur des roses")} <span className="text-destructive">*</span>
                  <Tooltip>
                    <TooltipTrigger asChild><Info className="w-3.5 h-3.5 text-muted-foreground cursor-help" /></TooltipTrigger>
                    <TooltipContent><p className="text-xs max-w-[200px]">{t("Choose one colour for the piped roses.", "Choisissez une couleur pour les roses pochées.")}</p></TooltipContent>
                  </Tooltip>
                </label>
                <Select value={selections.roseColor ?? ""} onValueChange={(v) => setSelections({ ...selections, roseColor: v })}>
                  <SelectTrigger>
                    <SelectValue placeholder={t("Select a colour", "Choisir une couleur")} />
                  </SelectTrigger>
                  <SelectContent className="w-[min(90vw,280px)]">
                    {baseColors.map(color => (
                      <SelectItem key={color.id} value={color.id} itemText={t(color.name, colourFr[color.name] ?? color.name)}>
                        <span className="flex items-center gap-2.5">
                          <span className="w-4 h-4 rounded-full flex-shrink-0 border" style={{ backgroundColor: color.color, borderColor: (color.id === "white" || color.id === "cream") ? "#bbb" : "transparent" }} />
                          <span>{t(color.name, colourFr[color.name] ?? color.name)}</span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              )}

              {/* Rainbow: top & bottom border colours */}
              {selectedCake?.styleId === "rainbow-cake" && (
                <div className="space-y-4">
                  {([
                    { key: "borderTopColor", label: t("Top border colour", "Couleur de la bordure du haut") },
                    { key: "borderBottomColor", label: t("Bottom border colour", "Couleur de la bordure du bas") },
                  ] as const).map(({ key, label }) => (
                    <div key={key} className="space-y-2">
                      <label className="text-[14px] font-semibold text-foreground flex items-center gap-1">
                        {label} <span className="text-destructive">*</span>
                      </label>
                      <Select value={selections[key] ?? ""} onValueChange={(v) => setSelections({ ...selections, [key]: v })}>
                        <SelectTrigger>
                          <SelectValue placeholder={t("Select a colour", "Choisir une couleur")} />
                        </SelectTrigger>
                        <SelectContent className="w-[min(90vw,280px)]">
                          {baseColors.map(color => (
                            <SelectItem key={color.id} value={color.id} itemText={t(color.name, colourFr[color.name] ?? color.name)}>
                              <span className="flex items-center gap-2.5">
                                <span className="w-4 h-4 rounded-full flex-shrink-0 border" style={{ backgroundColor: color.color, borderColor: (color.id === "white" || color.id === "cream") ? "#bbb" : "transparent" }} />
                                <span>{t(color.name, colourFr[color.name] ?? color.name)}</span>
                              </span>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ))}
                </div>
              )}

              {/* Text Toggle - hidden for printed-picture */}
              {!selectedCake?.disableText && (
              <div className="space-y-2">
                <label className="text-[14px] font-semibold text-foreground flex items-center gap-1">
                  {t("Add text", "Ajouter un texte")}
                  <Tooltip>
                    <TooltipTrigger asChild><Info className="w-3.5 h-3.5 text-muted-foreground cursor-help" /></TooltipTrigger>
                    <TooltipContent><p className="text-xs max-w-[220px]">{t("Add a text and choose its typography (optional).", "Ajoutez un texte et choisissez sa typographie (optionnel).")}</p></TooltipContent>
                  </Tooltip>
                </label>
                <div className="flex gap-2">
                  <button
                    onClick={() => setSelections({ ...selections, wantsText: false, cakeText: "", textColor: "", textStyle: "normal" })}
                    className={cn(
                      "flex-1 px-4 py-2 rounded-lg text-sm font-medium transition-all",
                      !selections.wantsText
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground hover:bg-muted/80"
                    )}
                  >
                    {t("No text", "Sans texte")}
                  </button>
                  <button
                    onClick={() => setSelections({ ...selections, wantsText: true })}
                    className={cn(
                      "flex-1 px-4 py-2 rounded-lg text-sm font-medium transition-all",
                      selections.wantsText
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground hover:bg-muted/80"
                    )}
                  >
                    {t("Add text", "Ajouter un texte")}
                  </button>
                </div>
              </div>
              )}

              {selections.wantsText && (
                <>
                  {/* Text Style Selection */}
                  <div className="space-y-2">
                    <label className="text-[14px] font-semibold text-foreground">{t("Text style", "Style du texte")}</label>
                    <div className="flex gap-2">
                      {textStyles.map((style) => (
                        <button
                          key={style.id}
                          onClick={() => setSelections({ ...selections, textStyle: style.id })}
                          className={cn(
                            "flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-all",
                            selections.textStyle === style.id
                              ? "bg-primary text-primary-foreground"
                              : "bg-muted text-muted-foreground hover:bg-muted/80",
                            style.id === "cursive" && "font-normal",
                          )}
                          style={style.id === "cursive" ? { fontFamily: "'Dancing Script', cursive" } : undefined}
                        >
                          {t(style.name, textStyleFr[style.name] ?? style.name)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Text Input */}
                  <div className="space-y-2">
                    <label className="text-[14px] font-semibold text-foreground">{t("Your message", "Votre message")}</label>
                    <input
                      type="text"
                      value={selections.cakeText}
                      onChange={(e) => setSelections({ ...selections, cakeText: e.target.value })}
                      placeholder={t("e.g., Happy Birthday!", "ex. Joyeux anniversaire !")}
                      maxLength={30}
                      className="w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                    <p className="text-xs text-muted-foreground text-right">{selections.cakeText.length}/30</p>
                    {/* Live text preview */}
                    {selections.cakeText && (
                      <div className="bg-muted/30 rounded-lg p-3 text-center">
                        <p className="text-xs text-muted-foreground mb-1">{t("Preview:", "Aperçu :")}</p>
                        <p
                          className={cn(
                            "text-lg text-foreground",
                            selections.textStyle === "cursive" ? "" : "font-medium"
                          )}
                          style={selections.textStyle === "cursive" ? { fontFamily: "'Dancing Script', cursive", fontSize: "1.25rem" } : undefined}
                        >
                          {getDisplayText()}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Text Colour Selection */}
                  <div className="space-y-2">
                    <label className="text-[14px] font-semibold text-foreground">{t("Text colour", "Couleur du texte")}</label>
                    <Select value={selections.textColor ?? ""} onValueChange={(v) => setSelections({ ...selections, textColor: v })}>
                      <SelectTrigger>
                        <SelectValue placeholder={t("Select a colour", "Choisir une couleur")} />
                      </SelectTrigger>
                      <SelectContent className="w-[min(90vw,280px)]">
                        {(() => {
                          const item = (color: (typeof baseColors)[number], tag?: string) => (
                            <SelectItem key={color.id} value={color.id} itemText={t(color.name, colourFr[color.name] ?? color.name)}>
                              <span className="flex items-center gap-2.5">
                                <span className="w-4 h-4 rounded-full flex-shrink-0 border" style={{ backgroundColor: color.color, borderColor: (color.id === "white" || color.id === "cream") ? "#bbb" : "transparent" }} />
                                <span>{t(color.name, colourFr[color.name] ?? color.name)}</span>
                                {tag && <span className="text-primary font-medium">{tag}</span>}
                              </span>
                            </SelectItem>
                          );
                          // Règles de couleurs (10.12.2026) : d'abord les couleurs du
                          // gâteau (offertes), puis les autres (une couleur en plus),
                          // proposées seulement s'il reste de la place.
                          const rule = colourRuleFor(selectedCake.styleId, selections.size);
                          if (!rule) return baseColors.map((c) => item(c));
                          const ctx = { ...colourCtx(), cakeText: selections.cakeText || "x" };
                          const onCake = baseColors.filter((c) => !textColourIsNew(ctx, c.id));
                          const others = baseColors.filter((c) => textColourIsNew(ctx, c.id));
                          const othersAllowed = others.length > 0 && textColourAllowed(ctx, others[0].id);
                          return (
                            <>
                              {onCake.length > 0 && (
                                <SelectGroup data-testid="text-colour-on-cake">
                                  <SelectLabel className="text-xs">{t("Colours of your cake (included)", "Couleurs de votre gâteau (offertes)")}</SelectLabel>
                                  {onCake.map((c) => item(c))}
                                </SelectGroup>
                              )}
                              <SelectGroup data-testid="text-colour-other">
                                <SelectLabel className="text-xs">
                                  {othersAllowed
                                    ? t(`Other colour (+ CHF ${rule.price})`, `Autre couleur (+ CHF ${rule.price})`)
                                    : t("Other colour: maximum number of colours reached", "Autre couleur : nombre maximum de couleurs atteint")}
                                </SelectLabel>
                                {othersAllowed && others.map((c) => item(c))}
                              </SelectGroup>
                            </>
                          );
                        })()}
                        {/* Option Gold (01.12.2026) : supplément selon la taille (pas en Rectangle M, tarif non validé). */}
                        {goldAvailableFor(GOLD_TEXT_EXTRA, selections.size) && (
                        <SelectItem value={GOLD_COLOUR.id} itemText={goldOptionLabel(lang === "fr" ? "fr" : "en")} data-testid="text-colour-gold">
                          <span className="flex items-center gap-2.5">
                            <span className="w-4 h-4 rounded-full flex-shrink-0 border border-transparent" style={{ background: "linear-gradient(135deg,#F7E7A1,#D4AF37,#A67C00)" }} />
                            <span>{goldOptionLabel(lang === "fr" ? "fr" : "en")}</span>
                            <span className="text-primary font-medium">{goldPriceTag(GOLD_TEXT_EXTRA)}</span>
                          </span>
                        </SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                </>
               )}

              {/* Extras Section */}
              <div className="space-y-3">
                {!extrasHiddenForDesign && hasVisibleExtra && (
                <label className="text-[14px] font-semibold text-foreground flex items-center gap-1">
                  {t("Extras", "Extras")}
                  <Tooltip>
                    <TooltipTrigger asChild><Info className="w-3.5 h-3.5 text-muted-foreground cursor-help" /></TooltipTrigger>
                    <TooltipContent><p className="text-xs max-w-[220px]">{t("Add decorations to personalise your design (optional).", "Ajoutez des décorations pour personnaliser votre design (optionnel).")}</p></TooltipContent>
                  </Tooltip>
                </label>
                )}
                {!extrasHiddenForDesign && extraGroups.map((group) => {
                  const visibleExtras = group.ids
                    .map(id => catalogExtras.find(e => e.id === id))
                    .filter((extra): extra is typeof catalogExtras[0] => !!extra && !excludedExtras.includes(extra.id))
                    .filter(extra => !allowedExtras || allowedExtras.includes(extra.id))
                    .filter(extra => {
                      const price = extra.price[selections.size as keyof typeof extra.price];
                      return price !== undefined && price > 0;
                    });
                  if (visibleExtras.length === 0) return null;
                  return (
                    <div key={group.label} className="space-y-2">
                      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{t(group.label, groupLabelFr[group.label] ?? group.label)}</p>
                      <div className="grid grid-cols-2 gap-2">
                        {visibleExtras.map((extra) => {
                          const isSelected = selections.extras.includes(extra.id);
                          const price = getExtraPriceForSize(extra);
                          return (
                            <button
                              key={extra.id}
                              onClick={() => handleToggleExtra(extra.id)}
                              className={cn(
                                "flex items-center gap-2 p-2 rounded-lg border transition-all text-left",
                                isSelected
                                  ? "ring-2 ring-primary border-primary bg-secondary/50"
                                  : "border-border hover:border-primary/50"
                              )}
                            >
                              <ExtraImageLightbox src={extra.image} alt={extra.name} className="w-10 h-10 object-cover rounded flex-shrink-0" />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1">
                                  <p className="text-xs font-medium text-foreground whitespace-normal">{extra.id === "pearl-border" && selectedCake?.styleId === "retro-ribbons-glitter" ? t("Full border of pearls", "Bordure complète de perles") : t(extra.name, extraNameFr[extra.id] ?? extra.name)}</p>
                                  {extraDescriptions[extra.id] && (
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <Info className="w-3 h-3 text-muted-foreground cursor-help flex-shrink-0" />
                                      </TooltipTrigger>
                                      <TooltipContent side="top">
                                        <p className="text-xs max-w-[200px]">{t(extraDescriptions[extra.id], extraDescFr[extra.id] ?? extraDescriptions[extra.id])}</p>
                                      </TooltipContent>
                                    </Tooltip>
                                  )}
                                </div>
                                <p className="text-[10px] text-primary">+CHF {price}</p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                      {/* Butterfly colour – inline, directly below the extras grid */}
                      {visibleExtras.some(e => e.id === "butterfly") && selections.extras.includes("butterfly") && (
                        <div className="space-y-2 pt-1">
                          <p className="text-xs font-medium text-foreground">{t("Butterfly Colour", "Couleur du papillon")} <span className="text-destructive">*</span></p>
                          <div className="flex flex-wrap gap-2">
                            {butterflyColors.map((color) => (
                              <button
                                key={color.id}
                                onClick={() => setSelections({ ...selections, butterflyColor: color.id })}
                                className={cn(
                                  "flex flex-col items-center gap-1 p-1 rounded-lg transition-all",
                                  selections.butterflyColor === color.id ? "ring-2 ring-primary" : ""
                                )}
                              >
                                <div className="w-6 h-6 rounded-full border border-muted" style={{ backgroundColor: color.color }} />
                                <span className="text-[10px] text-foreground">{t(color.name, colourFr[color.name] ?? color.name)}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      {/* Glitter colour – inline */}
                      {(visibleExtras.some(e => e.id === "glitter") || visibleExtras.some(e => e.id === "glitter-base") || visibleExtras.some(e => e.id === "glitter-in-the-air")) && (selections.extras.includes("glitter") || selections.extras.includes("glitter-base") || selections.extras.includes("glitter-in-the-air")) && (
                        <div className="space-y-2 pt-1">
                          <p className="text-xs font-medium text-foreground">{t("Glitter Colour", "Couleur des paillettes")} <span className="text-destructive">*</span></p>
                          <div className="flex flex-wrap gap-2">
                            {(() => {
                              // Glitter in the Air : mêmes couleurs que les paillettes (26.11.2026).
                              return glitterColors.map((color) => (
                                <button
                                  key={color.id}
                                  onClick={() => setSelections({ ...selections, glitterColor: color.id })}
                                  className={cn(
                                    "flex flex-col items-center gap-1 p-1 rounded-lg transition-all",
                                    selections.glitterColor === color.id ? "ring-2 ring-primary" : ""
                                  )}
                                >
                                  <div className={cn("w-6 h-6 rounded-full border", color.id === "white" ? "border-muted-foreground/30" : "border-transparent")} style={{ backgroundColor: color.color }} />
                                  <span className="text-[10px] text-foreground">{t(color.name, colourFr[color.name] ?? color.name)}</span>
                                </button>
                              ));
                            })()}
                          </div>
                        </div>
                      )}
                      {/* Glitter Cherries colour – inline */}
                      {visibleExtras.some(e => e.id === "glitter-cherries") && selections.extras.includes("glitter-cherries") && (
                        <div className="space-y-2 pt-1">
                          <p className="text-xs font-medium text-foreground">{t("Glitter Cherries Colour", "Couleur des cerises pailletées")}</p>
                          <div className="flex flex-wrap gap-2">
                            {glitterCherriesColors.map((color) => (
                              <button
                                key={color.id}
                                onClick={() => setSelections({ ...selections, glitterCherriesColor: color.id })}
                                className={cn(
                                  "flex flex-col items-center gap-1 p-1 rounded-lg transition-all",
                                  selections.glitterCherriesColor === color.id ? "ring-2 ring-primary" : ""
                                )}
                              >
                                <div className={cn("w-6 h-6 rounded-full border", color.id === "white" ? "border-muted-foreground/30" : "border-transparent")} style={{ backgroundColor: color.color }} />
                                <span className="text-[10px] text-foreground">{t(color.name, colourFr[color.name] ?? color.name)}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      {/* Ribbon colour – inline */}
                      {visibleExtras.some(e => e.id === "ribbons") && selections.extras.includes("ribbons") && (
                        <div className="space-y-2 pt-1">
                          <p className="text-xs font-medium text-foreground">{t("Ribbon Colour", "Couleur des rubans")} <span className="text-destructive">*</span></p>
                          <div className="space-y-2">
                            {ribbonColorGroups.map((group) => (
                              <div key={group.key}>
                                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1">{t(group.label, group.labelFr)}</p>
                                <div className="flex flex-wrap gap-2">
                                  {group.colors.map((color) => (
                                    <button
                                      key={color.id}
                                      onClick={() => setSelections({ ...selections, ribbonColor: color.id })}
                                      className={cn(
                                        "flex flex-col items-center gap-1 p-1 rounded-lg transition-all",
                                        selections.ribbonColor === color.id ? "ring-2 ring-primary" : ""
                                      )}
                                    >
                                      <div className={cn("w-6 h-6 rounded-full border", (color.id === "white" || color.id === "beige-creme") ? "border-muted-foreground/30" : "border-transparent")} style={{ backgroundColor: color.color }} />
                                      <span className="text-[10px] text-foreground">{t(color.name, colourFr[color.name] ?? color.name)}</span>
                                    </button>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                          <RibbonStainNotice colorId={selections.ribbonColor} />
                          <p className="text-xs text-muted-foreground italic">{t("Satin ribbons are non-edible — remove before serving.", "Les rubans satin ne sont pas comestibles — à retirer avant dégustation.")}</p>
                        </div>
                      )}
                      {/* Non-comestibles notice for Gems extra */}
                      {visibleExtras.some(e => e.id === "gems") && selections.extras.includes("gems") && (
                        <p className="text-xs text-muted-foreground italic mt-1">
                          {t("Gem decorations are non-edible — remove before serving.", "Les décorations en gemmes ne sont pas comestibles — à retirer avant dégustation.")}
                        </p>
                      )}
                    </div>
                  );
                })}

                {/* Glitter Colour – shown here only for glitter design styles (extras show inline above) */}
                {["retro-glitter-cake", "retro-ribbons-glitter"].includes(selectedCake?.styleId || "") && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-foreground">{t("Glitter Colour", "Couleur des paillettes")} <span className="text-destructive">*</span></p>
                    <div className="flex flex-wrap gap-2">
                      {(() => {
                        // Glitter in the Air : mêmes couleurs que les paillettes (26.11.2026).
                        return glitterColors.map((color) => (
                          <button
                            key={color.id}
                            onClick={() => setSelections({ ...selections, glitterColor: color.id })}
                            className={cn(
                              "flex flex-col items-center gap-1 p-1 rounded-lg transition-all",
                              selections.glitterColor === color.id ? "ring-2 ring-primary" : ""
                            )}
                          >
                            <div className={cn("w-6 h-6 rounded-full border", color.id === "white" ? "border-muted-foreground/30" : "border-transparent")} style={{ backgroundColor: color.color }} />
                            <span className="text-[10px] text-foreground">{t(color.name, colourFr[color.name] ?? color.name)}</span>
                          </button>
                        ));
                      })()}
                    </div>
                  </div>
                )}

                {/* Glitter Cherries Colour – shown here only for glitter-cherries-retro design (extras show inline above) */}
                {selectedCake?.styleId === "glitter-cherries-retro" && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-foreground">{t("Glitter Cherries Colour", "Couleur des cerises pailletées")}</p>
                    <div className="flex flex-wrap gap-2">
                      {glitterCherriesColors.map((color) => (
                        <button
                          key={color.id}
                          onClick={() => setSelections({ ...selections, glitterCherriesColor: color.id })}
                          className={cn(
                            "flex flex-col items-center gap-1 p-1 rounded-lg transition-all",
                            selections.glitterCherriesColor === color.id ? "ring-2 ring-primary" : ""
                          )}
                        >
                          <div className={cn("w-6 h-6 rounded-full border", color.id === "white" ? "border-muted-foreground/30" : "border-transparent")} style={{ backgroundColor: color.color }} />
                          <span className="text-[10px] text-foreground">{t(color.name, colourFr[color.name] ?? color.name)}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Ribbon Colour – shown here only for ribbon design styles (extras show inline above) */}
                {(selectedCake?.styleId === "retro-ribbons" || selectedCake?.styleId === "retro-ribbons-glitter") && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-foreground">{t("Ribbon Colour", "Couleur des rubans")} <span className="text-destructive">*</span></p>
                    <div className="space-y-2">
                      {ribbonColorGroups.map((group) => (
                        <div key={group.key}>
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1">{t(group.label, group.labelFr)}</p>
                          <div className="flex flex-wrap gap-2">
                            {group.colors.map((color) => (
                              <button
                                key={color.id}
                                onClick={() => setSelections({ ...selections, ribbonColor: color.id })}
                                className={cn(
                                  "flex flex-col items-center gap-1 p-1 rounded-lg transition-all",
                                  selections.ribbonColor === color.id ? "ring-2 ring-primary" : ""
                                )}
                              >
                                <div className={cn("w-6 h-6 rounded-full border", (color.id === "white" || color.id === "beige-creme") ? "border-muted-foreground/30" : "border-transparent")} style={{ backgroundColor: color.color }} />
                                <span className="text-[10px] text-foreground">{t(color.name, colourFr[color.name] ?? color.name)}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                    <RibbonStainNotice colorId={selections.ribbonColor} />
                    <p className="text-xs text-muted-foreground italic">{t("Satin ribbons are non-edible — remove before serving.", "Les rubans satin ne sont pas comestibles — à retirer avant dégustation.")}</p>
                  </div>
                )}

                {/* Gender Reveal, couleur interieure */}
                {isGenderReveal && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-foreground">{t("Inside Colour", "Couleur intérieure")} <span className="text-destructive">*</span></p>
                    <div className="flex flex-wrap gap-2">
                      {genderColors.map((color) => (
                        <button
                          key={color.id}
                          onClick={() => setSelections({ ...selections, genderColor: color.id })}
                          className={cn(
                            "flex flex-col items-center gap-1 p-1 rounded-lg transition-all",
                            selections.genderColor === color.id ? "ring-2 ring-primary" : ""
                          )}
                        >
                          <div className="w-6 h-6 rounded-full border border-muted" style={{ backgroundColor: color.color }} />
                          <span className="text-[10px] text-foreground">{t(color.name, colourFr[color.name] ?? color.name)}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Butterfly Colour – shown here only for butterfly-garden design (extra butterfly shows inline above) */}
                {selectedCake?.styleId === "butterfly-garden" && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-foreground">{t("Butterfly Colour", "Couleur du papillon")} <span className="text-destructive">*</span></p>
                    <div className="flex flex-wrap gap-2">
                      {butterflyColors.map((color) => (
                        <button
                          key={color.id}
                          onClick={() => setSelections({ ...selections, butterflyColor: color.id })}
                          className={cn(
                            "flex flex-col items-center gap-1 p-1 rounded-lg transition-all",
                            selections.butterflyColor === color.id ? "ring-2 ring-primary" : ""
                          )}
                        >
                          <div className="w-6 h-6 rounded-full border border-muted" style={{ backgroundColor: color.color }} />
                          <span className="text-[10px] text-foreground">{t(color.name, colourFr[color.name] ?? color.name)}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

               {/* Printed Picture Upload - for printed-picture style or extra */}
              {(selectedCake?.styleId === "printed-picture" || selections.extras.includes("printed-picture")) && (
                <div className="space-y-3">
                  <label className="text-[14px] font-semibold text-foreground">
                    {t("Upload your image", "Téléchargez votre image")}
                    <span className="text-red-500 ml-1">*</span>
                  </label>
                  <p className="text-xs text-muted-foreground">
                    {t("Upload the image or logo you want printed on your cake (JPG, PNG, WEBP)", "Téléchargez l'image ou le logo que vous souhaitez faire imprimer sur votre gâteau (JPG, PNG, WEBP)")}
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                  {!selections.printedImage ? (
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full border-2 border-dashed border-border rounded-lg p-6 flex flex-col items-center gap-2 hover:border-primary/50 transition-colors"
                    >
                      <Upload className="w-8 h-8 text-muted-foreground" />
                      <span className="text-sm text-muted-foreground">{t("Click to upload image", "Cliquez pour télécharger une image")}</span>
                    </button>
                  ) : (
                    <div className="relative">
                      <img
                        src={URL.createObjectURL(selections.printedImage)}
                        alt="Uploaded preview"
                        className="w-full h-32 object-contain rounded-lg bg-muted/30"
                      />
                      <button
                        onClick={removeImage}
                        className="absolute top-2 right-2 bg-destructive text-destructive-foreground rounded-none p-1 hover:bg-destructive/80"
                      >
                        <X className="w-4 h-4" />
                      </button>
                      <p className="text-xs text-muted-foreground mt-1 truncate">{selections.printedImage.name}</p>
                    </div>
                  )}
                </div>
              )}

              {/* Comment & Image Upload Section */}
              <div className="space-y-3">
                <label className="text-[14px] font-semibold text-foreground flex items-center gap-1">
                  {t("Comment", "Commentaire")}
                  <Tooltip>
                    <TooltipTrigger asChild><Info className="w-3.5 h-3.5 text-muted-foreground cursor-help" /></TooltipTrigger>
                    <TooltipContent><p className="text-xs max-w-[240px]">{t("Add any details (optional). Decorations that were not selected may change the price.", "Ajoutez vos précisions (optionnel). Des décorations non sélectionnées peuvent modifier le prix.")}</p></TooltipContent>
                  </Tooltip>
                </label>
                {selections.commentImages.length > 0 && (
                  <p className="text-sm text-foreground">
                    {t("What would you like us to take from your reference images? Please be as precise as possible 😊", "Quels éléments souhaitez-vous que nous reprenions de vos images de référence ? Soyez le plus précis possible 😊")}
                    <span className="text-destructive"> *</span>
                  </p>
                )}
                <Textarea
                  ref={commentRef}
                  value={selections.comment}
                  onChange={(e) => setSelections({ ...selections, comment: e.target.value })}
                  required={selections.commentImages.length > 0}
                  aria-required={selections.commentImages.length > 0}
                  placeholder={selections.commentImages.length > 0
                    ? t("Example: the colours, the decorations and the overall style of the cake.", "Exemple : « Les couleurs, les décorations et le style général du gâteau. »")
                    : t("Any special requests or details about your cake...", "Toute demande particulière ou tout détail concernant votre gâteau...")}
                  className="min-h-[80px] text-sm"
                />
                {selectedCake?.styleId !== "printed-picture" && (
                <div>
                  <label className="text-xs font-medium text-foreground flex items-center gap-1 mb-2">
                    {t("Upload", "Télécharger")}
                    <Tooltip>
                      <TooltipTrigger asChild><Info className="w-3 h-3 text-muted-foreground cursor-help" /></TooltipTrigger>
                      <TooltipContent><p className="text-xs max-w-[200px]">{t("Add an inspiration picture (optional).", "Ajoutez une photo d'inspiration (optionnel).")}</p></TooltipContent>
                    </Tooltip>
                  </label>
                  <p className="text-xs text-muted-foreground mb-2">
                    {t("Upload reference images (max 5, 5 MB per image, JPG, PNG, WEBP)", "Téléchargez des images de référence (max. 5, 5 Mo par image, JPG, PNG, WEBP)")}
                  </p>
                  <p className="text-xs text-muted-foreground/80 italic mb-2">
                    {t("Please note: We do not work with fondant, so fondant elements cannot be reproduced.", "À noter : Nous ne travaillons pas avec de pâte à sucre, les éléments en pâte à sucre ne pourront donc pas être reproduits.")}
                  </p>
                  <input
                    ref={commentFileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={handleCommentImageUpload}
                    className="hidden"
                  />
                  {selections.commentImages.length < 5 && (
                    <button
                      onClick={() => commentFileInputRef.current?.click()}
                      className="w-full border-2 border-dashed border-border rounded-lg p-4 flex flex-col items-center gap-1 hover:border-primary/50 transition-colors"
                    >
                      <Upload className="w-6 h-6 text-muted-foreground" />
                      <span className="text-xs text-muted-foreground">{t("Click to upload images", "Cliquez pour télécharger des images")}</span>
                    </button>
                  )}
                  {selections.commentImages.length > 0 && (
                    <>
                      <div className="flex flex-wrap gap-2 mt-2">
                        {selections.commentImages.map((file, index) => (
                          <div key={index} className="relative w-16 h-16">
                            <img
                              src={URL.createObjectURL(file)}
                              alt={`Reference ${index + 1}`}
                              className="w-full h-full object-cover rounded-lg"
                            />
                            <button
                              onClick={() => removeCommentImage(index)}
                              className="absolute -top-1 -right-1 bg-destructive text-destructive-foreground rounded-none p-0.5 hover:bg-destructive/80"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                      <p className="text-[10px] text-muted-foreground/80 italic mt-2 leading-tight">
                        {t("When a client provides an inspiration photo, it is for reference only. Bento Cake Studio SNC will create a design inspired by it and aim to respect the colours and style, but an identical reproduction is not guaranteed.", "Lorsqu'une cliente fournit une photo d'inspiration, celle-ci sert uniquement de référence. Bento Cake Studio SNC créera un design inspiré de cette photo en veillant à en respecter les couleurs et le style, mais une reproduction à l'identique n'est pas garantie.")}
                      </p>
                    </>
                  )}
                </div>
                )}
              </div>

              {/* Candles Section - Packs first, then individual */}
              <div className="space-y-3 p-4">
                <label className="text-[14px] font-semibold text-foreground">{t("Candles (optional)", "Bougies (optionnel)")}</label>
                
                {/* All candles in one ordered list */}
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-3">
                    {/* Number Candle — digit picker, no product photo, flat rate */}
                  <div className={cn("w-full flex flex-col overflow-hidden rounded-none bg-white/60 hover:bg-white/80 transition-all border border-foreground/20", numberCandleDigits.length > 0 && "ring-2 ring-primary")}>
                  <div className="h-28 flex items-center justify-center bg-secondary/20 p-2">
                    <img key={numberCandlePreview} src={NUMBER_CANDLE_IMAGES_CATALOG[numberCandlePreview]} alt={`${t("Number Candle","Bougie chiffre")} ${numberCandlePreview}`} className="h-24 w-24 object-contain transition-all duration-200" />
                  </div>
                  <div className="p-2 text-center">
                    <p className="text-xs font-medium text-foreground">{t("Number Candle", "Bougie chiffre")}</p>
                    <p className="text-[10px] text-muted-foreground mb-1.5">CHF {NUMBER_CANDLE_PRICE} {t("each", "/ pièce")}</p>
                    {soldOutDigitsNotice(lang === "fr" ? "fr" : "en") && <p className="text-[9px] text-amber-800 leading-tight mb-1.5" data-testid="number-candle-sold-out">{soldOutDigitsNotice(lang === "fr" ? "fr" : "en")}</p>}
                    {numberCandleDigits.length > 0 && (
                      <div className="space-y-1 text-left mb-1.5">
                        {numberCandleDigits.map((d, i) => (
                          <div key={i} className="flex items-center gap-1">
                            <span className="text-[9px] text-muted-foreground shrink-0 w-12">{t(`Candle ${i+1}`,`Bougie ${i+1}`)}</span>
                            <Select value={d} onValueChange={(v) => { const next=[...numberCandleDigits]; next[i]=v; setNumberCandleDigits(next); setNumberCandlePreview(v); }}>
                              <SelectTrigger className="h-5 text-xs flex-1 px-1" aria-label={t("Choose a digit","Choisir un chiffre")}><SelectValue /></SelectTrigger>
                              <SelectContent>{NUMBER_CANDLE_DIGITS.map((digit) => <SelectItem key={digit} value={digit} disabled={digitSoldOut(digit, selections.orderDate)}>{digitOptionLabel(digit, selections.orderDate, lang === "fr" ? "fr" : "en")}</SelectItem>)}</SelectContent>
                            </Select>
                            <button onClick={() => setNumberCandleDigits(numberCandleDigits.filter((_,idx)=>idx!==i))} className="text-muted-foreground hover:text-foreground text-xs leading-none px-0.5 shrink-0">×</button>
                          </div>
                        ))}
                      </div>
                    )}
                    <button
                      onClick={() => { setNumberCandleDigits([...numberCandleDigits,"0"]); setNumberCandlePreview("0"); }}
                      className="text-[9px] uppercase tracking-wider text-primary hover:underline font-medium"
                    >+ {t("Add candle","Ajouter")}</button>
                    {numberCandleDigits.length > 0 && (
                      <p className="text-[10px] text-primary font-medium mt-0.5">+CHF {numberCandleDigits.length * NUMBER_CANDLE_PRICE}</p>
                    )}
                  </div>
                  </div>

                    {candles.slice(0, showAllCandles ? undefined : 4).map((candle) => {
                      const family = FAMILY_CANDLE_COLORS[candle.id];
                      if (family) {
                        return (
                          <ColorFamilyCandleCard
                            key={`${candle.id}-${candleCardResetKey}`}
                            candle={candle}
                            colors={family}
                            existing={selections.candles.find((c) => c.id === candle.id)}
                            onCommit={(entry) => setSelections((prev) => ({ ...prev, candles: upsertCandleSelection(prev.candles, entry) }))}
                            onRemove={() => setSelections((prev) => ({ ...prev, candles: removeCandleSelection(prev.candles, candle.id) }))}
                            imageClassName="h-24 w-auto"
                            compact
                          />
                        );
                      }

                      const unitQty = getCandleUnitQuantity(candle.id);
                      const totalPrice = getCandleTotalPrice(candle.id);
                      const isPackApplied = candle.hasPack && unitQty >= (candle.packSize || 6);

                      return (
                        <div key={candle.id} className={cn("flex flex-col overflow-hidden rounded-none bg-white/60 hover:bg-white/80 transition-all border border-foreground/20", unitQty > 0 && "ring-2 ring-primary")}>
                          <div className="flex items-center justify-center bg-secondary/20 p-2 h-28">
                            <img src={candle.image} alt={candle.name} className="h-24 w-auto object-contain" />
                          </div>
                          <div className="p-2 text-center">
                            <p className="text-xs font-medium text-foreground">{t(candle.name, candleNameFr[candle.id] ?? candle.name)}</p>
                            {candle.hasPack ? (
                              <p className="text-[10px] text-muted-foreground mb-1">CHF {candle.unitPrice}{t("/ea", "/pièce")} · {t("Pack", "Pack")} {candle.packSize} = CHF {candle.packPrice}</p>
                            ) : (
                              <p className="text-[10px] text-muted-foreground mb-1">CHF {candle.unitPrice} {t("each", "/ pièce")}</p>
                            )}
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                onClick={() => handleCandleQuantityChange(candle.id, -1)}
                                disabled={unitQty === 0}
                                className={cn(
                                  "w-6 h-6 rounded-none flex items-center justify-center text-xs font-bold transition-all",
                                  unitQty === 0
                                    ? "bg-muted text-muted-foreground cursor-not-allowed"
                                    : "bg-primary text-primary-foreground hover:bg-primary/90"
                                )}
                              >−</button>
                              <span className="w-5 text-center font-medium text-foreground text-sm">{unitQty}</span>
                              <button
                                onClick={() => handleCandleQuantityChange(candle.id, 1)}
                                className="w-6 h-6 rounded-none bg-primary text-primary-foreground flex items-center justify-center text-xs font-bold hover:bg-primary/90 transition-all"
                              >+</button>
                            </div>
                            {isPackApplied && (
                              <p className="text-[10px] text-primary font-semibold mt-1">✓ {t("Pack applied", "Pack appliqué")}</p>
                            )}
                            {totalPrice > 0 && (
                              <p className="text-[10px] text-primary font-medium mt-0.5">+CHF {totalPrice}</p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* See more / See less toggle */}
                <button
                  onClick={() => setShowAllCandles(!showAllCandles)}
                  className="w-full flex items-center justify-center gap-1 text-xs text-primary font-medium py-2 hover:underline"
                >
                  {showAllCandles ? (
                    <>{t("See less", "Voir moins")} <ChevronUp className="w-3 h-3" /></>
                  ) : (
                    <>{t("See more", "Voir plus")} <ChevronDown className="w-3 h-3" /></>
                  )}
                </button>
              </div>

            </div>

            {/* Desktop: live recap beside the options, follows the scroll */}
            <aside className="hidden lg:block lg:sticky lg:top-0">
              <PriceSummaryPanel lines={getPriceLines()} total={calculatePrice()} action={addToCartButton} />
            </aside>
            </div>

            {/* Mobile / tablet: live total pinned to the bottom of the sheet,
                detail expands upwards. Negative margins cancel the sheet's
                padding so the bar spans its full width, and the negative
                bottom offset does the same for the sticky position (a sticky
                box otherwise stops at the container's padding edge). */}
            <PriceSummaryBar
              className="lg:hidden sticky -bottom-6 md:-bottom-10 z-10 mt-6 -mx-6 -mb-6 md:-mx-10 md:-mb-10"
              lines={getPriceLines()}
              total={calculatePrice()}
              action={addToCartButton}
            />
            </>
          )}
        </SheetContent>
      </Sheet>
      </TooltipProvider>
    </>
  );

  if (embedded) return sheetBlock;

  return (
    <Layout>
      <div className="container mx-auto px-4 py-12">
        <h1 className="font-sans text-4xl md:text-5xl text-center tracking-[0.105em] uppercase text-foreground mb-6 font-semibold">
          BENTO CAKES
        </h1>
        <p className="text-center text-muted-foreground mb-8 max-w-2xl mx-auto text-sm md:text-base">
          {t("Choose a signature design and personalise the size, flavour, colours and message.", "Découvrez nos créations signature, choisissez votre design préféré et personnalisez chaque détail pour créer un gâteau à votre image.")}
        </p>

        <div className="max-w-6xl mx-auto space-y-20">
          {collections.map((collection) => {
            const cakes = collection.ids
              .map((id) => catalog.find((c) => c.id === id))
              .filter(Boolean) as typeof catalog;
            if (cakes.length === 0) return null;
            return (
              <section key={collection.title} id={collection.anchor}>
                <div className="bg-primary text-primary-foreground uppercase tracking-[0.105em] text-sm font-medium px-6 py-2.5 mb-10 text-center md:text-left">
                  {t(collection.title, collectionTitleFr[collection.title] ?? collection.title)}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
                  {cakes.map((cake) => (
                    <div
                      key={cake.id}
                      className="relative rounded-none overflow-hidden border-[3px] border-primary flex flex-col"
                    >
                      <div className="border border-primary m-1.5 flex flex-col flex-1 overflow-hidden">

                      {cake.images && cake.images.length > 1 ? (
                        <CakeCardImage
                          images={cake.images}
                          name={cake.name}
                          index={cardImageIndex[cake.id] ?? 0}
                          onIndexChange={(i) => setCardImageIndex((prev) => ({ ...prev, [cake.id]: i }))}
                          cardBg={(cake as any).cardBg}
                        />
                      ) : (
                        <div className="aspect-square overflow-hidden bg-muted/30">
                          <img
                            src={cake.image}
                            alt={cake.name}
                            className={cn("w-full h-full object-cover hover:scale-105 transition-transform duration-300", cake.imagePosition)}
                          />
                        </div>
                      )}
                      <div className="px-6 pt-3 pb-6 text-center flex flex-col flex-1">
                        <h3 className="font-sans text-[13px] tracking-[0.105em] font-semibold uppercase text-foreground mb-2">
                          {t(cake.name, cakeNameFr[cake.id] ?? cake.name)}
                        </h3>
                        <p className="text-muted-foreground text-sm mb-4 flex-1">
                          {t(cake.description, cakeDescFr[cake.id] ?? cake.description)}
                        </p>
                        <div className="mt-auto">
                          <Button
                            className="rounded-none bg-primary hover:bg-primary/90 text-primary-foreground tracking-[0.105em] px-8"
                            onClick={() => handleSelectCake(cake, cardImageIndex[cake.id] ?? 0)}
                          >
                            {t("CHOOSE THIS STYLE", "CHOISIR CE MODÈLE")}
                          </Button>
                        </div>
                      </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}

          {/* Custom Request */}
          <section>
            <div className="bg-primary text-primary-foreground uppercase tracking-[0.105em] text-sm font-medium px-6 py-2.5 mb-10 text-center md:text-left">
              {t("CUSTOM REQUEST", "CRÉATION SUR MESURE")}
            </div>
            <div className="border-2 border-primary p-2 max-w-2xl mx-auto mt-2">
            <div className="border border-primary text-center py-10 px-8">
              <h3 className="font-sans text-[13px] tracking-[0.105em] font-semibold uppercase text-foreground mb-4">
                {t("CAN'T FIND WHAT YOU'RE LOOKING FOR?", "VOUS NE TROUVEZ PAS CE QUE VOUS CHERCHEZ ?")}
              </h3>
              <p className="text-muted-foreground text-sm mb-10">
                {t("Have something special in mind? Tell us your idea and we'll bring it to life.", "Vous avez une idée particulière en tête ? Partagez-la avec nous et nous lui donnerons vie.")}
              </p>
              <p className="text-muted-foreground text-sm italic mb-10">
                {t("Please allow up to 48h for a reply. We recommend ordering at least one week in advance.", "Nous vous répondons sous 48h. Nous vous recommandons de faire votre demande au moins une semaine à l'avance.")}
              </p>
              {!showRequestForm ? (
                <Button
                  className="rounded-none bg-primary hover:bg-primary/90 text-primary-foreground uppercase tracking-[0.105em] px-10 py-2.5 text-[14px] font-medium"
                  onClick={() => setShowRequestForm(true)}
                >
                  {t("REQUEST A CUSTOM CAKE", "Demander une création sur mesure")}
                </Button>
              ) : (
                <div className="animate-in fade-in slide-in-from-top-4 duration-500">
                  <CustomRequestForm />
                </div>
              )}
            </div>
            </div>
          </section>
        </div>
      </div>

      <BentoGallery />

      {sheetBlock}
    </Layout>
  );
};

export default Catalog;
