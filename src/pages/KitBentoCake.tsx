import { digitOptionLabel, digitSoldOut, soldOutDigitsNotice } from "@/lib/numberCandleStock";
import { useState, useMemo, useRef, useEffect } from "react";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { CalendarIcon, Check, ShoppingCart, ChevronDown, ChevronUp, ChevronLeft } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { NUMBER_CANDLE_ID, NUMBER_CANDLE_PRICE, NUMBER_CANDLE_DIGITS, priceCandleSelection, getSimpleCandleQty, changeSimpleCandleQty, upsertCandleSelection, removeCandleSelection } from "@/lib/candleCartHelpers";
import type { CandleSelection } from "@/context/CartContext";
import { ColorFamilyCandleCard, FAMILY_CANDLE_COLORS } from "@/components/ColorFamilyCandleCard";
import { GlutenFreeToggle } from "@/components/GlutenFreeToggle";
import { RequiredFieldsLegend } from "@/components/RequiredFieldsLegend";
import { PriceSummaryBar, PriceSummaryPanel, type PriceLine } from "@/components/PriceSummary";
import { useNavigate } from "react-router-dom";
import { allergenMap, AllergenNotice } from "@/data/allergens";
import { toast } from "sonner";
import { useLang } from "@/context/LanguageContext";
import { MULTI_DATE_FULFILLMENT_ENABLED } from "@/lib/featureFlags";
import { isOrderDateDisabled, expressCalendarNotice } from "@/lib/orderDates";
import { OrderCalendar } from "@/components/ExpressDateNotice";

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

// Candle images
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
import diyKitBox from "@/assets/diy-kit-box.jpg";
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
import { useSeo } from "@/hooks/useSeo";
import { isRetiredColour } from "@/lib/retiredColours";
export const NUMBER_CANDLE_IMAGES_KIT: Record<string, string> = {"0":candleNum0,"1":candleNum1,"2":candleNum2,"3":candleNum3,"4":candleNum4,"5":candleNum5,"6":candleNum6,"7":candleNum7,"8":candleNum8,"9":candleNum9};

const BASE_PRICE = 40;

const shapes = [
  { id: "round", name: "Round", nameFr: "Rond", extraPrice: 0 },
  { id: "heart", name: "Heart", nameFr: "Cœur", extraPrice: 3 },
];

export const flavorCategories = [
  {
    name: "Standard Flavors",
    nameFr: "Parfums Standard",
    extraPrice: 0,
    flavors: [
      { id: "vanilla", name: "Vanilla", nameFr: "Vanilla", description: "Fluffy vanilla sponge with whipped cream", descriptionFr: "Génoise vanille moelleuse et crème fouettée", image: flavorVanilla },
      { id: "red-velvet", name: "Red Velvet", nameFr: "Red Velvet", description: "Fluffy vanilla and chocolate sponge with whipped cream", descriptionFr: "Génoise vanille et chocolat moelleuse et crème fouettée", image: flavorRedVelvet },
      { id: "chocolate", name: "Chocolate", nameFr: "Chocolate", description: "Fluffy chocolate sponge with whipped cream", descriptionFr: "Génoise chocolat moelleuse et crème fouettée", image: flavorChocolate },
    ],
  },
  {
    name: "Premium Flavors",
    nameFr: "Parfums Premium",
    extraPrice: 2,
    flavors: [
      { id: "chocolate-lovers", name: "Chocolate Lovers", nameFr: "Chocolate Lovers", description: "Moist chocolate sponge with rich chocolate ganache", descriptionFr: "Génoise chocolat moelleuse et riche ganache au chocolat", image: flavorChocolateLovers },
      { id: "dark-berrylicious", name: "Dark Berrylicious", nameFr: "Dark Berrylicious", description: "Fluffy chocolate sponge filled with a generous raspberry coulis and whipped cream", descriptionFr: "Génoise chocolat moelleuse garnie d'un généreux coulis de framboise et de crème fouettée", image: flavorDarkBerrylicious },
      { id: "white-berrylicious", name: "White Berrylicious", nameFr: "White Berrylicious", description: "Fluffy vanilla sponge filled with a generous raspberry coulis and whipped cream", descriptionFr: "Génoise vanille moelleuse garnie d'un généreux coulis de framboise et de crème fouettée", image: flavorWhiteBerrylicious },
      { id: "salted-caramel", name: "Salted Butter Caramel", nameFr: "Salted Butter Caramel", description: "Fluffy vanilla sponge filled with caramel and whipped cream", descriptionFr: "Génoise vanille moelleuse garnie de caramel et de crème fouettée", image: flavorSaltedCaramel },
      { id: "lemon-curd", name: "Lemon Curd", nameFr: "Lemon Curd", description: "Fluffy vanilla sponge filled with lemon curd and whipped cream", descriptionFr: "Génoise vanille moelleuse garnie de lemon curd et de crème fouettée", image: flavorLemonCurd },
    ],
  },
  {
    name: "Deluxe Flavors",
    nameFr: "Parfums Deluxe",
    extraPrice: 4,
    flavors: [
      { id: "chocolate-lover-berrylicious", name: "Chocolate Lover x Berrylicious", nameFr: "Chocolate Lover x Berrylicious", description: "Chocolate sponge with raspberry coulis and chocolate ganache", descriptionFr: "Génoise chocolat, coulis de framboise et ganache au chocolat", image: flavorChocolateLoverBerrylicious },
      { id: "tiramisu", name: "Tiramisu", nameFr: "Tiramisu", description: "Fluffy vanilla sponge filled with fresh coffee and whipped cream", descriptionFr: "Génoise vanille moelleuse garnie de café frais et de crème fouettée", image: flavorTiramisu },
      { id: "praline", name: "Praline Obsession", nameFr: "Praline Obsession", description: "Fluffy vanilla sponge filled with caramelised almond, hazelnut and whipped cream", descriptionFr: "Génoise vanille moelleuse garnie d'amandes et de noisettes caramélisées et de crème fouettée", image: flavorPraline },
      { id: "passion-fruit", name: "Passion Fruit", nameFr: "Passion Fruit", description: "Fluffy vanilla sponge filled with fresh passion fruit curd and whipped cream", descriptionFr: "Génoise vanille moelleuse garnie de curd de fruit de la passion et de crème fouettée", image: flavorPassionFruit },
    ],
  },
];

// Separate export, NOT merged into `flavorCategories` — DotCakes.tsx imports
// that array directly with no filtering, so adding categories to it would
// silently make these new flavours selectable (and free, via its
// tierByCategory fallback) on Dot Cakes too.
export const glutenFreeFlavorCategories = [
  {
    name: "Gluten-Free Standard",
    nameFr: "Sans Gluten Standard",
    extraPrice: 0,
    flavors: [
      { id: "vanilla-gf", name: "Vanilla Gluten-Free", nameFr: "Vanilla Gluten-Free", description: "Fluffy gluten-free vanilla sponge with whipped cream", descriptionFr: "Génoise vanille sans gluten, moelleuse et crème fouettée", image: flavorVanilla },
      { id: "red-velvet-gf", name: "Red Velvet Gluten-Free", nameFr: "Red Velvet Gluten-Free", description: "Fluffy gluten-free vanilla and chocolate sponge with whipped cream", descriptionFr: "Génoise vanille et chocolat sans gluten, moelleuse et crème fouettée", image: flavorRedVelvet },
      { id: "chocolate-gf", name: "Chocolate Gluten-Free", nameFr: "Chocolate Gluten-Free", description: "Fluffy gluten-free chocolate sponge with whipped cream", descriptionFr: "Génoise chocolat sans gluten, moelleuse et crème fouettée", image: flavorChocolate },
    ],
  },

  {
    name: "Gluten-Free Premium",
    nameFr: "Sans Gluten Premium",
    extraPrice: 6,
    flavors: [
      { id: "chocolate-gf-berrylicious", name: "Chocolate GF × Berrylicious", nameFr: "Chocolate GF × Berrylicious", image: flavorDarkBerrylicious },
      { id: "vanilla-gf-berrylicious", name: "Vanilla GF × Berrylicious", nameFr: "Vanilla GF × Berrylicious", image: flavorWhiteBerrylicious },
      { id: "lemon-curd-gf", name: "Lemon Curd Gluten-free", nameFr: "Lemon Curd Gluten-free", image: flavorLemonCurd },
      { id: "chocolate-lovers-gf", name: "Chocolate Lovers Gluten-free", nameFr: "Chocolate Lovers Gluten-free", image: flavorChocolateLovers },
    ],
  },
  {
    name: "Gluten-Free Deluxe",
    nameFr: "Sans Gluten Deluxe",
    extraPrice: 8,
    flavors: [
      // { id: "orange-blossom-gf", name: "Orange Blossom Gluten-free", nameFr: "Orange Blossom Gluten-free", image: flavorVanilla }, // hidden
      { id: "tiramisu-gf", name: "Tiramisu Gluten-free", nameFr: "Tiramisu Gluten-free", image: flavorTiramisu },
      { id: "passion-fruit-gf", name: "Passion Fruit Gluten-free", nameFr: "Passion Fruit Gluten-free", image: flavorPassionFruit },
      { id: "praline-gf", name: "Praline Gluten-free", nameFr: "Praline Gluten-free", image: flavorPraline },
    ],
  },
];

const allBaseColorsList = [
  { id: "white", name: "White", nameFr: "Blanc", color: "#FFFFFF" },
  { id: "cream", name: "Cream", nameFr: "Crème", color: "#FFF8E7" },
  { id: "pastel-pink", name: "Pastel Pink", nameFr: "Rose Pastel", color: "#FFE4EC" },
  { id: "pink", name: "Pink", nameFr: "Rose", color: "#FFC0CB" },
  { id: "dark-pink", name: "Dark Pink", nameFr: "Rose Foncé", color: "#DE4489" },
  { id: "dark-red", name: "Red", nameFr: "Rouge", color: "#CB2A1D" },
  { id: "burgundy", name: "Burgundy", nameFr: "Bordeaux", color: "#800020" },
  { id: "pastel-yellow", name: "Pastel Yellow", nameFr: "Jaune Pastel", color: "#FDFD96" },
  { id: "yellow", name: "Yellow", nameFr: "Jaune", color: "#FFD700" },
  { id: "pastel-orange", name: "Pastel Orange", nameFr: "Orange Pastel", color: "#F5BE6A" },
  { id: "orange", name: "Orange", nameFr: "Orange", color: "#EE7C3A" },
  { id: "mint-green", name: "Pastel Green", nameFr: "Vert Pastel", color: "#87C895" },
  { id: "green", name: "Green", nameFr: "Vert", color: "#429356" },
  { id: "forest-green", name: "Forest Green", nameFr: "Vert Forêt", color: "#14532D" },
  { id: "baby-blue", name: "Pastel Blue", nameFr: "Bleu Pastel", color: "#C7E4F8" },
  { id: "sky-blue", name: "Sky Blue", nameFr: "Bleu Ciel", color: "#70B8EC" },
  { id: "blue", name: "Blue", nameFr: "Bleu", color: "#3C88C9" },
  { id: "midnight-blue", name: "Midnight Blue", nameFr: "Bleu Nuit", color: "#122B6D" },
  { id: "lavender", name: "Lavender", nameFr: "Lavande", color: "#E6E6FA" },
  { id: "plum", name: "Plum", nameFr: "Prune", color: "#8E4585" },
  { id: "light-brown", name: "Light Brown", nameFr: "Brun Clair", color: "#C4A484" },
  { id: "dark-brown", name: "Dark Brown", nameFr: "Brun Foncé", color: "#654321" },
  { id: "black", name: "Black", nameFr: "Noir", color: "#000000" },
];
// Couleurs retirées (10.12.2026) : plus proposées.
const baseColors = allBaseColorsList.filter((c) => !isRetiredColour(c.id));

const pipingBagOptions = [
  { id: "2-bags", name: "2 Piping Bags", nameFr: "2 Poches à douille", count: 2, price: 0 },
  { id: "3-bags", name: "3 Piping Bags", nameFr: "3 Poches à douille", count: 3, price: 2 },
];

export const candles = [
  { id: "silver-spiral", name: "Silver Spiral", nameFr: "Spirale Argent", image: candleSilverSpiral, imageClassName: "h-40 w-40 scale-[1.6]", unitPrice: 1, hasPack: true, packPrice: 5, packSize: 6 },
  // Single ordered list (Blue Ombré, Thick Spiral, Shiny Spiral, Pastel Spiral, Rainbow, Pink Ombré, Daisy, Red Heart, then the rest)
  { id: "blue-ombre", name: "Blue Ombré", nameFr: "Ombré Bleu", image: candleBlueOmbre, unitPrice: 1, hasPack: true, packPrice: 5, packSize: 6 },
  { id: "thick-spiral", name: "Thick Spiral", nameFr: "Spirale Épaisse", image: candleThickSpiral, unitPrice: 2, hasPack: true, packPrice: 10, packSize: 6 },
  { id: "pink-gold-spiral", name: "Pink Gold Spiral", nameFr: "Spirale Or Rose", image: candlePinkGoldSpiral, imageClassName: "h-40 w-40 scale-[1.6]", unitPrice: 1, hasPack: true, packPrice: 5, packSize: 6 },
  { id: "gold-spiral", name: "Gold Spiral", nameFr: "Spirale Or", image: candleGoldSpiral, imageClassName: "h-40 w-40 scale-[1.6]", unitPrice: 1, hasPack: true, packPrice: 5, packSize: 6 },
  { id: "spiral-champagne", name: "Spiral Champagne", nameFr: "Spirale Champagne", image: candleChampagneSpiral, imageClassName: "h-40 w-40 scale-[1.6]", unitPrice: 1, hasPack: true, packPrice: 5, packSize: 6 },
  { id: "shiny-spiral", name: "Shiny Spiral", nameFr: "Spirale Brillante", image: candleShinySpiral, unitPrice: 1, hasPack: true, packPrice: 5, packSize: 6 },
  { id: "spiral-pastel", name: "Pastel Spiral", nameFr: "Spirale Pastel", image: candleSpiralPastel, unitPrice: 1, hasPack: true, packPrice: 5, packSize: 6 },
  { id: "rainbow", name: "Rainbow", nameFr: "Arc-en-ciel", image: candleRainbow, imageClassName: "h-40 w-40 scale-[1.6]", unitPrice: 1, hasPack: true, packPrice: 5, packSize: 6 },
  { id: "pink-ombre", name: "Pink Ombré", nameFr: "Ombré Rose", image: candlePinkOmbre, unitPrice: 1, hasPack: true, packPrice: 5, packSize: 6 },
  { id: "daisy", name: "Daisy", nameFr: "Marguerite", image: candleDaisy, unitPrice: 2, hasPack: false },
  { id: "heart", name: "Red Heart", nameFr: "Cœur Rouge", image: candleHeart, unitPrice: 2, hasPack: false },
  { id: "puppy", name: "Puppy", nameFr: "Chiot", image: candlePuppy, unitPrice: 2, hasPack: false },
  { id: "teddy-bear", name: "Teddy Bear", nameFr: "Ours en Peluche", image: candleTeddyBear, unitPrice: 2, hasPack: false },
  { id: "cherry", name: "Cherry", nameFr: "Cerise", image: candleCherry, unitPrice: 2, hasPack: false },
  { id: "ribbon", name: "Ribbon", nameFr: "Ruban", image: candleRibbon, unitPrice: 2, hasPack: false },
  { id: "soccer", name: "Footy Flame", nameFr: "Ballon de Foot", image: candleSoccer, unitPrice: 2, hasPack: false },
  { id: "pink-car", name: "Pink Car", nameFr: "Voiture Rose", image: candlePinkCar, unitPrice: 2, hasPack: false },
  { id: "red-car", name: "Red Car", nameFr: "Voiture Rouge", image: candleRedCar, unitPrice: 2, hasPack: false },
  { id: "blue-car", name: "Blue Car", nameFr: "Voiture Bleue", image: candleBlueCar, unitPrice: 2, hasPack: false },
  { id: "yellow-car", name: "Yellow Car", nameFr: "Voiture Jaune", image: candleYellowCar, unitPrice: 2, hasPack: false },
];

const tooltipTexts: Record<string, string> = {
  date: "Choose your pick-up date (minimum 2 days in advance).",
  shape: "Choose the shape of your cake.",
  flavor: "Choose the flavour of your cake.",
  baseColor: "Choose the main colour of your cake.",
  piping: "Choose the number of piping bags you would like with your cake.",
};

const tooltipTextsFr: Record<string, string> = {
  date: "Choisissez votre date de retrait (minimum 2 jours à l'avance).",
  shape: "Choisissez la forme de votre gâteau.",
  flavor: "Choisissez le parfum de votre gâteau.",
  baseColor: "Choisissez la couleur principale de votre gâteau.",
  piping: "Choisissez le nombre de poches à douille que vous souhaitez avec votre gâteau.",
};

const KitBentoCake = () => {
  useSeo({
    title: "Kit Bento Cake DIY Genève | Décorez votre gâteau à la maison",
    description: "Commandez notre kit bento cake DIY à Genève. Tout le matériel pour décorer votre propre gâteau chez vous — idéal comme cadeau ou activité créative.",
    canonical: "https://bentocakestudio.ch/kit-bento-cake",
  });

  const { t, lang } = useLang();
  const { addItem, cartOrderDate } = useCart();
  const navigate = useNavigate();

  // While MULTI_DATE_FULFILLMENT_ENABLED is off, pre-filling with the cart's
  // existing date matches the single-date-per-cart rule enforced by
  // CartContext.addItem. Once it's on, start blank so a new item added from
  // this page doesn't silently inherit whatever date is already in the cart.
  const [orderDate, setOrderDate] = useState<Date | undefined>(() =>
    MULTI_DATE_FULFILLMENT_ENABLED ? undefined : (cartOrderDate ? new Date(cartOrderDate) : undefined)
  );
  const [calOpen, setCalOpen] = useState(false);
  const [selectedShape, setSelectedShape] = useState("");
  const [selectedFlavor, setSelectedFlavor] = useState("");
  const [selectedPipingOption, setSelectedPipingOption] = useState("");
  const [pipingColors, setPipingColors] = useState<string[]>([]);
  const [candleSelections, setCandleSelections] = useState<CandleSelection[]>([]);
  const [numberCandleDigits, setNumberCandleDigits] = useState<string[]>([]);
  const [numberCandlePreview, setNumberCandlePreview] = useState("0");
  const [showCartSheet, setShowCartSheet] = useState(false);
  const [showAllCandles, setShowAllCandles] = useState(false);
  // Bumped when a candle is removed from the price recap, to remount the
  // colour-family candle cards (they keep their own pack/piece counters).
  const [candleCardResetKey, setCandleCardResetKey] = useState(0);

  // Sync candleSelections quantity for number candle with numberCandleDigits array
  useEffect(() => {
    setCandleSelections((prev) => {
      const others = prev.filter((c) => c.id !== NUMBER_CANDLE_ID);
      if (numberCandleDigits.length === 0) return others;
      return [...others, { id: NUMBER_CANDLE_ID, quantity: numberCandleDigits.length, hasPack: false }];
    });
  }, [numberCandleDigits]);
  const [showGlutenFreeFlavors, setShowGlutenFreeFlavors] = useState(false);
  const [step, setStep] = useState(1);
  const [configuratorVisible, setConfiguratorVisible] = useState(false);
  const configuratorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const option = pipingBagOptions.find(p => p.id === selectedPipingOption);
    if (option && pipingColors.length === option.count) {
    }
  }, [pipingColors, selectedPipingOption]);

  // Visibility flags
  const pipingComplete = (() => {
    const option = pipingBagOptions.find(p => p.id === selectedPipingOption);
    return !!selectedPipingOption && pipingColors.length === (option?.count || 0);
  })();

  const getFlavorCategoryPrice = () => {
    for (const category of flavorCategories) {
      if (category.flavors.some(f => f.id === selectedFlavor)) return category.extraPrice;
    }
    for (const category of glutenFreeFlavorCategories) {
      if (category.flavors.some(f => f.id === selectedFlavor)) return category.extraPrice;
    }
    return 0;
  };

  const getFlavorName = () => {
    for (const category of flavorCategories) {
      const flavor = category.flavors.find(f => f.id === selectedFlavor);
      if (flavor) return flavor.name;
    }
    for (const category of glutenFreeFlavorCategories) {
      const flavor = category.flavors.find(f => f.id === selectedFlavor);
      if (flavor) return flavor.name;
    }
    return "";
  };

  const getFlavorNameFr = () => {
    for (const category of flavorCategories) {
      const flavor = category.flavors.find(f => f.id === selectedFlavor);
      if (flavor) return flavor.nameFr;
    }
    for (const category of glutenFreeFlavorCategories) {
      const flavor = category.flavors.find(f => f.id === selectedFlavor);
      if (flavor) return flavor.nameFr;
    }
    return "";
  };

  const getShapePrice = () => shapes.find(s => s.id === selectedShape)?.extraPrice || 0;
  const getPipingPrice = () => pipingBagOptions.find(p => p.id === selectedPipingOption)?.price || 0;

  const getCandlePrice = (candleId: string) => {
    const entry = candleSelections.find(c => c.id === candleId);
    if (!entry) return 0;
    return priceCandleSelection(entry, candles.find(c => c.id === candleId), candleId === NUMBER_CANDLE_ID);
  };

  const getCandlesTotal = () => candleSelections.reduce((sum, entry) => sum + getCandlePrice(entry.id), 0);

  const totalPrice = useMemo(() => {
    return BASE_PRICE + getShapePrice() + getFlavorCategoryPrice() + getPipingPrice() + getCandlesTotal();
  }, [selectedShape, selectedFlavor, selectedPipingOption, candleSelections]);

  const handleCandleQtyChange = (candleId: string, delta: number) =>
    setCandleSelections(prev => changeSimpleCandleQty(prev, candleId, delta));

  const handlePipingColorToggle = (colorId: string) => {
    const option = pipingBagOptions.find(p => p.id === selectedPipingOption);
    const maxColors = option?.count || 0;

    setPipingColors(prev => {
      if (prev.includes(colorId)) return prev.filter(c => c !== colorId);
      if (prev.length < maxColors) return [...prev, colorId];
      return prev;
    });
  };

  const isFormComplete = () => {
    return !!orderDate && !!selectedShape && !!selectedFlavor && pipingComplete;
  };

  const handleAddToCart = () => {
    /* Champ obligatoire manquant : message precis et retour au bon endroit */
    if (!orderDate) {
      toast.error(t("Please choose your pick-up date.", "Veuillez choisir votre date de retrait."));
      return;
    }
    // Bougies chiffres épuisées (03.12.2026) pour une commande de ce mois-ci.
    if (numberCandleDigits.some((d) => digitSoldOut(d, orderDate))) { toast.error(t("Number candle sold out for this date: choose another digit or a later date.", "Bougie chiffre épuisée pour cette date : choisissez un autre chiffre ou une date plus tardive.")); return; }
    if (!selectedShape) {
      toast.error(t("Please choose a shape.", "Veuillez choisir une forme."));
      return;
    }
    if (!selectedFlavor) {
      toast.error(t("Please choose a flavour.", "Veuillez choisir un parfum."));
      return;
    }
    if (!pipingComplete) {
      toast.error(t("Please choose your piping bags and their colours.", "Veuillez choisir vos poches à douille et leurs couleurs."));
      return;
    }
    if (!isFormComplete()) {
      toast.error(t("Please complete all required selections before proceeding.", "Veuillez compléter toutes les sélections requises avant de continuer."));
      return;
    }

    const pipingColorNames = pipingColors.map(id => baseColors.find(c => c.id === id)?.name || "").join(", ");
    const selectedCandles = candleSelections.map((c) =>
      c.id === NUMBER_CANDLE_ID ? { ...c, digits: numberCandleDigits } : c
    );

    const cartItem = {
      id: "",
      product: "diy_kit",
      orderDate: orderDate ? format(orderDate, "yyyy-MM-dd") : "",
      orderTime: "",
      size: "kit-bento",
      sizeName: "Bento Kit",
      shape: selectedShape,
      shapeName: shapes.find(s => s.id === selectedShape)?.name || "",
      flavor: selectedFlavor,
      flavorName: getFlavorName(),
      style: "diy-kit",
      styleName: "Bento Kit",
      baseColor: "",
      baseColorName: "",
      decorationColor: "",
      decorationColorName: "",
      cakeText: "",
      textColor: "",
      textColorName: "",
      extras: [`piping-${selectedPipingOption}`],
      extrasNames: [
        `${pipingBagOptions.find(p => p.id === selectedPipingOption)?.name}: ${pipingColorNames}`,
      ].filter(Boolean),
      ribbonColor: "",
      ribbonColorName: "",
      butterflyColor: "",
      butterflyColorName: "",
      candles: selectedCandles,
      comment: "",
      imageUrls: [],
      imageFiles: [],
      textStyle: "normal",
      total: totalPrice,
      // The DIY Kit has no per-order design choice (shape is round/heart
      // with no photo of its own; flavour is a single pick but only has a
      // small icon, not a real product photo) — same situation as Dot
      // Cakes. Reuses the exact same designImageUrl field and absolute-URL
      // construction as Catalog.tsx's chosenDesignImage, pointed at this
      // page's own hero photo (diyKitBox, already shown twice on this page)
      // so Cart/checkout/the confirmation email show the actual kit photo
      // instead of nothing, via the same mechanism as Bento Cake end to end.
      designImageUrl: new URL(diyKitBox, window.location.origin).href,
    };

    const added = addItem(cartItem);
    if (!added.ok) {
      toast.error(t("This item's date doesn't match the rest of your cart. Please place a separate order.", "La date de cet article ne correspond pas au reste de votre panier. Merci de passer une commande séparée."));
      return;
    }
    setShowCartSheet(true);
  };

  const RequiredAsterisk = ({ tooltipKey }: { tooltipKey: string }) => (
    <TooltipProvider delayDuration={0}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="text-destructive ml-1 cursor-help">*</span>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-xs text-xs">
          {t(tooltipTexts[tooltipKey], tooltipTextsFr[tooltipKey])}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );

  // Candles split: packs first, then individual
  const packCandles = candles.filter(c => c.hasPack);
  const individualCandles = candles.filter(c => !c.hasPack);
  const INITIAL_CANDLES_SHOWN = 4;

  const goNext = () => {
    if (step === 1 && !orderDate) { toast.error(t("Please choose your pick-up date.", "Veuillez choisir votre date de retrait.")); return; }
    if (step === 2 && !selectedShape) { toast.error(t("Please choose a shape.", "Veuillez choisir une forme.")); return; }
    if (step === 3 && !selectedFlavor) { toast.error(t("Please choose a flavour.", "Veuillez choisir un parfum.")); return; }
    if (step === 4 && !pipingComplete) { toast.error(t("Please choose your piping bags and their colours.", "Veuillez choisir vos poches à douille et leurs couleurs.")); return; }
    setStep((s) => Math.min(s + 1, 6));
  };
  const goBack = () => { setStep((s) => Math.max(s - 1, 1)); };
  useEffect(() => {
    if (configuratorVisible) window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [step, configuratorVisible]);

  // Every line making up totalPrice, for the live price recap. Candles can be
  // dropped from the recap itself; shape, flavour and piping are choices,
  // changed in their own step.
  const priceLines: PriceLine[] = [{ key: "base", label: t("Bento Kit", "Bento Kit"), price: BASE_PRICE, isBase: true }];
  const shapeObj = shapes.find((s) => s.id === selectedShape);
  if (shapeObj && shapeObj.extraPrice > 0) {
    priceLines.push({ key: "shape", label: `${t("Shape", "Forme")} : ${t(shapeObj.name, shapeObj.nameFr)}`, price: shapeObj.extraPrice });
  }
  if (getFlavorCategoryPrice() > 0) {
    priceLines.push({ key: "flavor", label: `${t("Flavour", "Parfum")} : ${t(getFlavorName(), getFlavorNameFr())}`, price: getFlavorCategoryPrice() });
  }
  const pipingObj = pipingBagOptions.find((p) => p.id === selectedPipingOption);
  if (pipingObj && pipingObj.price > 0) {
    priceLines.push({ key: "piping", label: t(pipingObj.name, pipingObj.nameFr), price: pipingObj.price });
  }
  candleSelections.forEach((entry) => {
    const price = getCandlePrice(entry.id);
    if (price <= 0) return;
    if (entry.id === NUMBER_CANDLE_ID) {
      priceLines.push({
        key: "candle-number",
        label: `${t("Number Candle", "Bougie chiffre")} (${numberCandleDigits.join(", ")})`,
        price,
        // The digit list is the source of truth — the effect above drops the
        // candle entry once it's empty.
        onRemove: () => setNumberCandleDigits([]),
      });
      return;
    }
    const candle = candles.find((c) => c.id === entry.id);
    if (!candle) return;
    const name = t(candle.name, candle.nameFr);
    priceLines.push({
      key: `candle-${entry.id}`,
      label: entry.quantity > 1 ? `${name} ×${entry.quantity}` : name,
      price,
      onRemove: () => {
        setCandleSelections((prev) => removeCandleSelection(prev, entry.id));
        setCandleCardResetKey((k) => k + 1);
      },
    });
  });

  const stepLabels = [t("Date","Date"), t("Shape","Forme"), t("Flavour","Parfum"), t("Piping","Poches"), t("Candles","Bougies"), t("Confirm","Confirmer")];

  return (
    <Layout>
      <div className="container mx-auto px-4 pt-12">
        <h1 className="font-sans text-4xl md:text-5xl text-center tracking-[0.105em] uppercase text-foreground mb-6 font-semibold">
          {t("BENTO KIT", "BENTO KIT")}
        </h1>
        <p className="text-center text-muted-foreground mb-8 max-w-2xl mx-auto text-sm md:text-base">
          {t("A bento cake ready to decorate at home.", "Un bento cake prêt à décorer à la maison.")}
          <br />
          {t("Choose the flavour, shape and colours to create your own bento cake.", "Choisissez le parfum, la forme et les couleurs pour créer votre propre bento cake.")}
        </p>
        <p className="text-center text-muted-foreground mb-10 max-w-2xl mx-auto text-sm">
          {t("Starting from", "À partir de")} <span className="font-semibold text-foreground">CHF {BASE_PRICE}</span>
        </p>

        {/* CTA — visible only before configurator opens */}
        {!configuratorVisible && (
          <div className="flex flex-col items-center gap-8 mb-12">
            <button
              onClick={() => {
                setConfiguratorVisible(true);
                }}
              className="bg-primary hover:bg-primary/90 text-primary-foreground text-[11px] font-semibold uppercase tracking-[0.18em] rounded-none px-10 py-3.5 transition-colors"
            >
              {t("Create your Bento Kit →", "Créer mon Bento Kit →")}
            </button>
            {/* DIY Kit image – shown on landing screen */}
            <img src={diyKitBox} alt={t("Bento Cake Studio DIY kit","Kit DIY Bento Cake Studio")} loading="lazy" className="w-full max-w-md mx-auto" />
          </div>
        )}

        <div className="flex justify-center lg:gap-10">
        {/* Configurator – hidden until CTA is clicked */}
        <div
          ref={configuratorRef}
          className={configuratorVisible ? "w-full max-w-2xl mx-auto py-4 px-4 transition-all duration-500 ease-out opacity-100 translate-y-0" : "max-w-2xl mx-auto py-4 px-4 pointer-events-none select-none opacity-0 translate-y-4 h-0 overflow-hidden"}
          aria-hidden={!configuratorVisible}
        >
          {/* Stepper */}
          <div className="flex items-start mb-10">
            {stepLabels.map((label, i) => {
              const num = i + 1;
              const isActive = step === num;
              const isDone = step > num;
              return (
                <div key={label} className="flex-1 flex flex-col items-center relative">
                  {i < stepLabels.length - 1 && (
                    <div className={cn("absolute top-[14px] left-1/2 w-full h-px transition-colors", isDone ? "bg-primary" : "bg-border")} />
                  )}
                  <div className={cn(
                    "w-7 h-7 flex items-center justify-center border transition-all relative z-10 text-xs font-semibold",
                    isActive && "bg-primary border-primary text-primary-foreground",
                    isDone && "bg-primary border-primary text-primary-foreground",
                    !isActive && !isDone && "bg-background border-border text-muted-foreground"
                  )}>
                    {isDone ? "✓" : num}
                  </div>
                  <span className={cn("text-[8px] font-semibold uppercase tracking-[0.06em] mt-1 text-center", (isActive || isDone) ? "text-primary" : "text-muted-foreground")}>
                    {label}
                  </span>
                </div>
              );
            })}
          </div>
          <RequiredFieldsLegend className="max-w-2xl mx-auto -mt-6 mb-8" />

          {/* STEP 1: DATE */}
          {step === 1 && (
            <div className="space-y-6 max-w-2xl mx-auto">
              <h2 className="font-sans text-sm font-semibold uppercase tracking-[0.14em] text-foreground">
                {t("Choose Your Pickup Date", "Choisir votre date de retrait")}<span className="text-destructive ml-1">*</span>
              </h2>
              <p className="text-sm text-muted-foreground">{t("Minimum 2 days notice required.", "Un délai minimum de 2 jours est requis.")}</p>
              <Popover open={calOpen} onOpenChange={setCalOpen}>
                <PopoverTrigger asChild>
                  <Button variant="outline" disabled={!MULTI_DATE_FULFILLMENT_ENABLED && !!cartOrderDate}
                    className={cn("w-full max-w-xs justify-start text-left font-normal rounded-none px-3 text-sm", !orderDate && "text-muted-foreground", !MULTI_DATE_FULFILLMENT_ENABLED && cartOrderDate && "opacity-60 cursor-not-allowed")}>
                    <CalendarIcon className="mr-2 h-4 w-4 flex-shrink-0" />
                    <span className="truncate">{orderDate ? format(orderDate, "PPP") : t("Select a date", "Choisir une date")}</span>
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  {/* Food-order lead time: J0/J+1 blocked, J+2+ selectable
                      (was wrongly hardcoded to J+4 here — see
                      src/lib/orderDates.ts, the single shared source of
                      truth for this rule, which also carries the J+2/J+3
                      and J+4/J+5 express-surcharge tiers). */}
                  <OrderCalendar selected={orderDate} onSelect={(d) => { setOrderDate(d); setCalOpen(false); }} disabled={(date) => isOrderDateDisabled(date)} initialFocus />
                </PopoverContent>
              </Popover>
              {/* Outside the Popover on purpose: PopoverContent unmounts the
                  instant a date is picked (onSelect above closes it), so a
                  notice placed inside it can never survive past that same
                  tap/click on mobile OR desktop — it would only ever flash
                  for an instant. Placed here, keyed off orderDate directly,
                  it stays visible once a date is chosen, which is exactly
                  what a touch device (no hover) needs to actually see it. */}
              {expressCalendarNotice(orderDate, lang) && (
                <p className="text-[10px] italic text-muted-foreground">ⓘ {expressCalendarNotice(orderDate, lang)}</p>
              )}
              {!MULTI_DATE_FULFILLMENT_ENABLED && cartOrderDate && (
                <p className="text-xs text-muted-foreground">
                  {t(`All items in this order will be prepared for ${format(new Date(cartOrderDate), "dd.MM.yyyy")}. To order for another date, please place a separate order.`,
                    `Tous les articles de cette commande seront préparés pour le ${format(new Date(cartOrderDate), "dd.MM.yyyy")}. Pour commander pour une autre date, veuillez passer une commande séparée.`)}
                </p>
              )}
              <div className="flex gap-3 pt-4">
                <Button onClick={goNext} className="bg-primary hover:bg-primary/90 text-primary-foreground text-[11px] font-semibold uppercase tracking-[0.12em] rounded-none px-8 py-2.5">
                  {t("Next", "Suivant")} →
                </Button>
              </div>
            </div>
          )}

          {/* STEP 2: SHAPE */}
          {step === 2 && (
            <div className="space-y-6 max-w-2xl mx-auto">
              <h2 className="font-sans text-sm font-semibold uppercase tracking-[0.14em] text-foreground">
                {t("Choose Shape", "Choisir la forme")}<span className="text-destructive ml-1">*</span>
              </h2>
              <RadioGroup value={selectedShape} onValueChange={setSelectedShape} className="flex gap-6">
                {shapes.map((shape) => (
                  <div key={shape.id} className="flex items-center space-x-2">
                    <RadioGroupItem value={shape.id} id={`shape-${shape.id}`} />
                    <Label htmlFor={`shape-${shape.id}`} className="cursor-pointer">
                      {t(shape.name, shape.nameFr)} {shape.extraPrice > 0 && <span className="text-muted-foreground">(+CHF {shape.extraPrice})</span>}
                    </Label>
                  </div>
                ))}
              </RadioGroup>
              <div className="flex gap-3 pt-2">
                <Button variant="outline" onClick={goBack} className="rounded-none border-border text-[11px] font-semibold uppercase tracking-[0.12em] px-6 py-2.5">← {t("Back","Retour")}</Button>
                <Button onClick={goNext} className="bg-primary hover:bg-primary/90 text-primary-foreground text-[11px] font-semibold uppercase tracking-[0.12em] rounded-none px-8 py-2.5">{t("Next","Suivant")} →</Button>
              </div>
            </div>
          )}

          {/* STEP 3: FLAVOUR */}
          {step === 3 && (
            <div className="space-y-4 max-w-2xl mx-auto">
              <h2 className="font-sans text-sm font-semibold uppercase tracking-[0.14em] text-foreground">
                {t("Choose Flavour", "Choisir le parfum")}<span className="text-destructive ml-1">*</span>
              </h2>
              {(() => {
                const renderFlavorOption = (flavor: { id: string; name: string; nameFr: string; description?: string; descriptionFr?: string; image: string }, extraPrice: number) => {
                  const info = allergenMap[flavor.id];
                  return (
                    <SelectItem
                      key={flavor.id}
                      value={flavor.id}
                      itemText={`${t(flavor.name, flavor.nameFr)}${extraPrice > 0 ? ` (+CHF ${extraPrice})` : ""}`}
                    >
                      <div className="flex items-start gap-2 w-full">
                        <img src={flavor.image} alt={flavor.name} className="w-12 h-12 object-contain flex-shrink-0" />
                        <div className="min-w-0 flex-1">
                          <span className="block whitespace-normal leading-snug">{t(flavor.name, flavor.nameFr)}{extraPrice > 0 ? ` (+CHF ${extraPrice})` : ""}</span>
                          {(flavor.description || flavor.descriptionFr) && (
                            <div className="text-[10px] text-foreground/70 leading-tight mt-0.5 whitespace-normal">
                              {t(flavor.description ?? "", flavor.descriptionFr ?? "")}
                            </div>
                          )}
                        </div>
                      </div>
                    </SelectItem>
                  );
                };
                const visibleCategories = showGlutenFreeFlavors ? glutenFreeFlavorCategories : flavorCategories;
                return (
                  <>
                  <GlutenFreeToggle
                    value={showGlutenFreeFlavors}
                    onChange={(gf) => {
                      setShowGlutenFreeFlavors(gf);
                      // A flavour from the other family no longer fits: fall back
                      // to the new family's base flavour (none if none was chosen).
                      if (selectedFlavor) setSelectedFlavor((gf ? glutenFreeFlavorCategories : flavorCategories)[0].flavors[0].id);
                    }}
                  />
                  <Select value={selectedFlavor} onValueChange={setSelectedFlavor}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder={t("Select a flavour", "Choisir un parfum")} />
                    </SelectTrigger>
                    <SelectContent nativeScroll className="w-[min(90vw,420px)]">
                      {visibleCategories.map((cat) => (
                        <SelectGroup key={cat.name}>
                          <SelectLabel>
                            {t(cat.name.replace("Flavors", "Flavours"), cat.nameFr)}
                            {cat.extraPrice > 0 ? ` (+CHF ${cat.extraPrice})` : ""}
                          </SelectLabel>
                          {cat.flavors.map((fl) => renderFlavorOption(fl, cat.extraPrice))}
                        </SelectGroup>
                      ))}
                    </SelectContent>
                  </Select>
                  </>
                );
              })()}

              <AllergenNotice className="pt-1" />
              <div className="flex gap-3 pt-2">
                <Button variant="outline" onClick={goBack} className="rounded-none border-border text-[11px] font-semibold uppercase tracking-[0.12em] px-6 py-2.5">← {t("Back","Retour")}</Button>
                <Button onClick={goNext} className="bg-primary hover:bg-primary/90 text-primary-foreground text-[11px] font-semibold uppercase tracking-[0.12em] rounded-none px-8 py-2.5">{t("Next","Suivant")} →</Button>
              </div>
            </div>
          )}

          {/* STEP 4: PIPING */}
          {step === 4 && (
            <div className="space-y-6 max-w-2xl mx-auto">
              <div>
                <h2 className="font-sans text-sm font-semibold uppercase tracking-[0.14em] text-foreground mb-1">
                  {t("Choose Piping Bags","Choisir les poches à douille")}<span className="text-destructive ml-1">*</span>
                </h2>
                <p className="text-sm text-muted-foreground">{t("The piping bag is a pastry bag filled with buttercream, used to decorate your cake.","La poche à douille est une poche remplie de crème au beurre, utilisée pour décorer votre gâteau.")}</p>
              </div>
              <RadioGroup value={selectedPipingOption} onValueChange={(val) => { setSelectedPipingOption(val); setPipingColors([]); }} className="flex gap-6">
                {pipingBagOptions.map((option) => (
                  <div key={option.id} className="flex items-start space-x-2 pt-0.5">
                    <RadioGroupItem value={option.id} id={option.id} />
                    <Label htmlFor={option.id} className="cursor-pointer">
                      <span className="block">{t(option.name, option.nameFr)}</span><span className="block text-muted-foreground text-xs">(CHF {option.price})</span>
                    </Label>
                  </div>
                ))}
              </RadioGroup>
              {selectedPipingOption && (
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    {t("Select","Sélectionnez")} {pipingBagOptions.find(p => p.id === selectedPipingOption)?.count} {t("colours for your piping bags","couleurs pour vos poches à douille")}
                    {" "}({pipingColors.length}/{pipingBagOptions.find(p => p.id === selectedPipingOption)?.count})
                  </p>
                  <div className="grid grid-cols-4 md:grid-cols-6 gap-3">
                    {baseColors.map((color) => (
                      <button key={color.id} onClick={() => handlePipingColorToggle(color.id)}
                        className={cn("flex flex-col items-center gap-2 p-2 transition-all relative", pipingColors.includes(color.id) && "ring-2 ring-primary bg-secondary")}>
                        <div className="w-10 h-10 rounded-full border-2 border-border shadow-sm relative" style={{ backgroundColor: color.color }}>
                          {pipingColors.includes(color.id) && (
                            <div className="absolute inset-0 flex items-center justify-center">
                              <Check className={cn("w-5 h-5", color.id === "white" || color.id === "cream" || color.id === "pastel-yellow" ? "text-foreground" : "text-white")} />
                            </div>
                          )}
                        </div>
                        <span className="text-xs text-center">{t(color.name, color.nameFr)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex gap-3 pt-2">
                <Button variant="outline" onClick={goBack} className="rounded-none border-border text-[11px] font-semibold uppercase tracking-[0.12em] px-6 py-2.5">← {t("Back","Retour")}</Button>
                <Button onClick={goNext} className="bg-primary hover:bg-primary/90 text-primary-foreground text-[11px] font-semibold uppercase tracking-[0.12em] rounded-none px-8 py-2.5">{t("Next","Suivant")} →</Button>
              </div>
            </div>
          )}

          {/* STEP 5: CANDLES */}
          {step === 5 && (
            <div className="space-y-6 max-w-2xl mx-auto">
              <h2 className="font-sans text-sm font-semibold uppercase tracking-[0.14em] text-foreground">
                {t("Add Candles (Optional)","Ajouter des bougies (optionnel)")}
              </h2>
              <div className="grid grid-cols-2 gap-4">

                {/* Number Candle card */}
                <Card className={cn("flex flex-col overflow-hidden bg-white/60 hover:bg-white/80 transition-all border border-foreground/20 rounded-none", numberCandleDigits.length > 0 && "ring-2 ring-primary")}>
                  <div className="flex items-center justify-center bg-secondary/20 p-2 h-28">
                    <img key={numberCandlePreview} src={NUMBER_CANDLE_IMAGES_KIT[numberCandlePreview]} alt={`${t("Number Candle","Bougie chiffre")} ${numberCandlePreview}`} className="h-24 w-24 object-contain transition-all duration-200" />
                  </div>
                  <CardContent className="p-2 text-center space-y-1.5">
                    <h3 className="font-sans tracking-[0.105em] font-semibold uppercase text-foreground text-[11px]">{t("Number Candle","Bougie chiffre")}</h3>
                    <p className="text-[10px] text-muted-foreground">CHF {NUMBER_CANDLE_PRICE} / {t("piece","pièce")}</p>
                    {soldOutDigitsNotice(lang === "fr" ? "fr" : "en") && <p className="text-[9px] text-amber-800 leading-tight" data-testid="number-candle-sold-out">{soldOutDigitsNotice(lang === "fr" ? "fr" : "en")}</p>}
                    {numberCandleDigits.length > 0 && (
                      <div className="space-y-1 text-left">
                        {numberCandleDigits.map((d, i) => (
                          <div key={i} className="flex items-center gap-1">
                            <span className="text-[9px] text-muted-foreground shrink-0 w-12">{t(`Candle ${i+1}`,`Bougie ${i+1}`)}</span>
                            <Select value={d} onValueChange={(v) => { const next=[...numberCandleDigits]; next[i]=v; setNumberCandleDigits(next); setNumberCandlePreview(v); }}>
                              <SelectTrigger className="h-5 text-xs flex-1 px-1"><SelectValue /></SelectTrigger>
                              <SelectContent>{NUMBER_CANDLE_DIGITS.map((digit) => <SelectItem key={digit} value={digit} disabled={digitSoldOut(digit, orderDate)}>{digitOptionLabel(digit, orderDate, lang === "fr" ? "fr" : "en")}</SelectItem>)}</SelectContent>
                            </Select>
                            <button onClick={() => { const next=numberCandleDigits.filter((_,idx)=>idx!==i); setNumberCandleDigits(next); }} className="text-muted-foreground hover:text-foreground text-xs leading-none px-0.5 shrink-0">×</button>
                          </div>
                        ))}
                      </div>
                    )}
                    <button
                      onClick={() => { const next=[...numberCandleDigits,"0"]; setNumberCandleDigits(next); setNumberCandlePreview("0"); }}
                      className="text-[9px] uppercase tracking-wider text-primary hover:underline font-medium"
                    >+ {t("Add candle","Ajouter")}</button>
                    {numberCandleDigits.length > 0 && (
                      <p className="text-[10px] text-primary font-medium">CHF {numberCandleDigits.length * NUMBER_CANDLE_PRICE}</p>
                    )}
                  </CardContent>
                </Card>

                {/* Other candle cards */}
                {candles.slice(0, showAllCandles ? undefined : INITIAL_CANDLES_SHOWN).map((candle) => {
                  const family = FAMILY_CANDLE_COLORS[candle.id];
                  if (family) {
                    return (
                      <ColorFamilyCandleCard key={`${candle.id}-${candleCardResetKey}`} candle={candle} colors={family}
                        existing={candleSelections.find((c) => c.id === candle.id)}
                        onCommit={(entry) => setCandleSelections((prev) => upsertCandleSelection(prev, entry))}
                        onRemove={() => setCandleSelections((prev) => removeCandleSelection(prev, candle.id))}
                        imageClassName="h-20 w-20" compact />
                    );
                  }
                  const qty = getSimpleCandleQty(candleSelections, candle.id);
                  const price = getCandlePrice(candle.id);
                  const hasPackApplied = candle.packSize && qty >= candle.packSize;
                  return (
                    <Card key={candle.id} className={cn("flex flex-col overflow-hidden bg-white/60 hover:bg-white/80 transition-all border border-foreground/20 rounded-none", qty > 0 && "ring-2 ring-primary")}>
                      <div className="flex items-center justify-center bg-secondary/20 p-2 h-28">
                        <img src={candle.image} alt={t(candle.name, candle.nameFr)} className="h-20 w-20 object-contain" />
                      </div>
                      <CardContent className="p-2 text-center space-y-1.5">
                        <h3 className="font-sans tracking-[0.105em] font-semibold uppercase text-foreground text-[11px]">{t(candle.name, candle.nameFr)}</h3>
                        {candle.hasPack ? (
                          <p className="text-[10px] text-muted-foreground">CHF {candle.unitPrice}/pièce · Pack {candle.packSize}: CHF {candle.packPrice}</p>
                        ) : (
                          <p className="text-[10px] text-muted-foreground">CHF {candle.unitPrice} / pièce</p>
                        )}
                        <div className="flex items-center justify-center gap-1.5">
                          <button onClick={() => handleCandleQtyChange(candle.id, -1)} disabled={qty === 0}
                            className={cn("w-6 h-6 rounded-none flex items-center justify-center text-xs font-bold transition-all", qty === 0 ? "bg-muted text-muted-foreground cursor-not-allowed" : "bg-primary text-primary-foreground hover:bg-primary/90")}>−</button>
                          <span className="w-5 text-center font-medium text-foreground text-sm">{qty}</span>
                          <button onClick={() => handleCandleQtyChange(candle.id, 1)}
                            className="w-6 h-6 rounded-none bg-primary text-primary-foreground flex items-center justify-center text-xs font-bold hover:bg-primary/90 transition-all">+</button>
                        </div>
                        {qty > 0 && candle.hasPack && (
                          <p className={cn("text-[10px] font-medium", hasPackApplied ? "text-green-700" : "text-muted-foreground")}>
                            {hasPackApplied ? `✓ ${t("Pack price applied","Prix pack appliqué")}, CHF ${price}` : `CHF ${price}`}
                          </p>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
              <button onClick={() => setShowAllCandles(!showAllCandles)}
                className="w-full flex items-center justify-center gap-1 text-sm text-primary font-medium py-2 hover:underline">
                {showAllCandles ? <>{t("See less","Voir moins")} <ChevronUp className="w-4 h-4" /></> : <>{t("See more candles","Voir plus de bougies")} <ChevronDown className="w-4 h-4" /></>}
              </button>
              <div className="flex gap-3 pt-2">
                <Button variant="outline" onClick={goBack} className="rounded-none border-border text-[11px] font-semibold uppercase tracking-[0.12em] px-6 py-2.5">← {t("Back","Retour")}</Button>
                <Button onClick={goNext} className="bg-primary hover:bg-primary/90 text-primary-foreground text-[11px] font-semibold uppercase tracking-[0.12em] rounded-none px-8 py-2.5">{t("Review order","Vérifier la commande")} →</Button>
              </div>
            </div>
          )}

          {/* STEP 6: CONFIRM */}
          {step === 6 && orderDate && (
            <div className="space-y-6 max-w-2xl mx-auto">
              <h2 className="font-sans text-sm font-semibold uppercase tracking-[0.14em] text-foreground">
                {t("Review & Confirm","Vérifier et confirmer")}
              </h2>
              <div className="border border-border divide-y divide-border">
                <div className="grid grid-cols-[100px_1fr] gap-3 px-4 py-3 text-sm">
                  <span className="text-muted-foreground">{t("Date","Date")}</span>
                  <span className="font-medium text-right">{format(orderDate, "PPP")}</span>
                </div>
                <div className="grid grid-cols-[100px_1fr] gap-3 px-4 py-3 text-sm">
                  <span className="text-muted-foreground">{t("Shape","Forme")}</span>
                  <span className="font-medium text-right">{t(shapes.find(s => s.id === selectedShape)?.name || "", shapes.find(s => s.id === selectedShape)?.nameFr || "")}</span>
                </div>
                <div className="grid grid-cols-[100px_1fr] gap-3 px-4 py-3 text-sm">
                  <span className="text-muted-foreground">{t("Flavour","Parfum")}</span>
                  <span className="font-medium text-right">{t(getFlavorName(), getFlavorNameFr())}</span>
                </div>
                <div className="grid grid-cols-[100px_1fr] gap-3 px-4 py-3 text-sm">
                  <span className="text-muted-foreground">{t("Piping","Poches à douille")}</span>
                  <span className="font-medium text-right">{t(pipingBagOptions.find(p => p.id === selectedPipingOption)?.name || "", pipingBagOptions.find(p => p.id === selectedPipingOption)?.nameFr || "")} · {pipingColors.map(id => { const c = baseColors.find(c => c.id === id); return c ? t(c.name, c.nameFr) : ""; }).join(", ")}</span>
                </div>
                {getCandlesTotal() > 0 && (
                  <div className="grid grid-cols-[100px_1fr] gap-3 px-4 py-3 text-sm">
                    <span className="text-muted-foreground">{t("Candles","Bougies")}</span>
                    <span className="font-medium text-right">CHF {getCandlesTotal().toFixed(2)}</span>
                  </div>
                )}
                <div className="grid grid-cols-[100px_1fr] gap-3 px-4 py-3">
                  <span className="text-sm font-semibold uppercase tracking-[0.08em]">{t("Total","Total")}</span>
                  <span className="font-semibold text-right">CHF {totalPrice}</span>
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <Button variant="outline" onClick={goBack} className="rounded-none border-border text-[11px] font-semibold uppercase tracking-[0.12em] px-6 py-2.5">← {t("Edit","Modifier")}</Button>
                <Button onClick={handleAddToCart} className="flex-1 bg-primary hover:bg-primary/90 text-primary-foreground py-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] rounded-none">
                  {t("ADD TO BASKET","AJOUTER AU PANIER")}
                </Button>
              </div>
            </div>
          )}

          {/* DIY Kit image – shown below configurator */}
          <div className="pt-12 pb-8">
            <img src={diyKitBox} alt={t("Bento Cake Studio DIY kit","Kit DIY Bento Cake Studio")} loading="lazy" className="w-full max-w-md mx-auto" />
          </div>
        </div> {/* end configurator div */}

        {/* Desktop: live price recap beside the steps, follows the scroll */}
        {configuratorVisible && (
          <aside className="hidden lg:block w-[300px] shrink-0 self-start sticky top-28 mt-4">
            <PriceSummaryPanel lines={priceLines} total={totalPrice} />
          </aside>
        )}
        </div>
      </div>

      {/* Mobile / tablet: live total pinned to the bottom of the screen,
          detail expands upwards. The spacer keeps the end of the page
          reachable above the bar. */}
      {configuratorVisible && (
        <>
          <div className="h-20 lg:hidden" aria-hidden />
          <PriceSummaryBar className="lg:hidden fixed inset-x-0 bottom-0 z-40" lines={priceLines} total={totalPrice} />
        </>
      )}

      {/* Cart Confirmation Sheet */}
      <Sheet open={showCartSheet} onOpenChange={setShowCartSheet}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>{t("Your order has been added to the cart!","Votre commande a été ajoutée au panier !")}</SheetTitle>
          </SheetHeader>
          <div className="mt-6 space-y-4">
            <div className="bg-secondary/50 p-4 space-y-2">
              <p><strong>{t("Bento Kit","Bento Kit")}</strong></p>
              <p className="text-sm text-muted-foreground">{t("Date:","Date :")} {orderDate ? format(orderDate, "dd.MM.yyyy") : ""}</p>
              <p className="text-sm text-muted-foreground">{t("Shape:","Forme :")} {t(shapes.find(s => s.id === selectedShape)?.name || "", shapes.find(s => s.id === selectedShape)?.nameFr || "")}</p>
              <p className="text-sm text-muted-foreground">{t("Flavour:","Parfum :")} {t(getFlavorName(), getFlavorNameFr())}</p>
              <p className="text-sm text-muted-foreground">
                {t("Piping:","Poches à douille :")} {t(pipingBagOptions.find(p => p.id === selectedPipingOption)?.name || "", pipingBagOptions.find(p => p.id === selectedPipingOption)?.nameFr || "")} - {pipingColors.map(id => { const c = baseColors.find(c => c.id === id); return c ? t(c.name, c.nameFr) : ""; }).join(", ")}
              </p>
              <p className="text-lg font-semibold mt-4">{t("Total:","Total :")} CHF {totalPrice}</p>
            </div>
            <div className="flex flex-col gap-3">
              <Button onClick={() => navigate("/cart")}>{t("View Cart","Voir le panier")}</Button>
              <Button variant="outline" onClick={() => { setShowCartSheet(false); navigate("/"); }}>{t("Continue Shopping","Continuer vos achats")}</Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </Layout>
  );
};

export default KitBentoCake;
