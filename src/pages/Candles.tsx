import { soldOutDigitsNotice } from "@/lib/numberCandleStock";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import Layout from "@/components/Layout";
import { useCart } from "@/context/CartContext";
import type { CandleSelection } from "@/context/CartContext";
import { ColorFamilyCandleCard, FAMILY_CANDLE_COLORS } from "@/components/ColorFamilyCandleCard";
import { candles } from "@/pages/KitBentoCake";
import { getCandleTotalPrice } from "@/data/customization";
import { NUMBER_CANDLE_ID, NUMBER_CANDLE_PRICE, NUMBER_CANDLE_DIGITS, priceCandleSelection, composeCandleName } from "@/lib/candleCartHelpers";
import { useLang } from "@/context/LanguageContext";
import candleNumber0 from "@/assets/candle-number-0.png";
import candleNumber1 from "@/assets/candle-number-1.png";
import candleNumber2 from "@/assets/candle-number-2.png";
import candleNumber3 from "@/assets/candle-number-3.png";
import candleNumber4 from "@/assets/candle-number-4.png";
import candleNumber5 from "@/assets/candle-number-5.png";
import candleNumber6 from "@/assets/candle-number-6.png";
import candleNumber7 from "@/assets/candle-number-7.png";
import candleNumber8 from "@/assets/candle-number-8.png";
import candleNumber9 from "@/assets/candle-number-9.png";
import { useSeo } from "@/hooks/useSeo";

const NUMBER_CANDLE_IMAGES: Record<string, string> = {
  "0": candleNumber0, "1": candleNumber1, "2": candleNumber2,
  "3": candleNumber3, "4": candleNumber4, "5": candleNumber5,
  "6": candleNumber6, "7": candleNumber7, "8": candleNumber8,
  "9": candleNumber9,
};

// A single "Number Candle" card with a 0–9 picker, kept entirely local to
// this page — never 10 separate candle products. The chosen digit is
// stored structured (candleProductVariant) AND composed into
// candleProductName ("Number Candle – 7") for every existing display
// consumer (Cart.tsx, order_items.candle_name, admin view, confirmation
// email) — see the audit note on candleProductVariant in CartContext.tsx.
// ID/price/digit-list are shared with Catalog.tsx, DotCakes.tsx and
// KitBentoCake.tsx, which also offer Number Candle as an embedded extra —
// imported from KitBentoCake.tsx instead of redeclared here.
//
// The 4 colour families' colour lists and swatch hex values, and the
// Pack/Piece selection logic itself, live in ColorFamilyCandleCard — the
// same component Catalog.tsx, DotCakes.tsx, KitBentoCake.tsx and Cart.tsx
// use, so there is exactly one implementation of that logic in the app.

const Candles = () => {
  useSeo({
    title: "Bougies Anniversaire Genève | Cake Candles — Bento Cake Studio",
    description: "Bougies d'anniversaire pour gâteaux disponibles chez Bento Cake Studio Genève. Commandez vos bougies personnalisées en ligne avec votre gâteau.",
    canonical: "https://bentocakestudio.ch/candles",
  });

  const navigate = useNavigate();
  const { t, lang } = useLang();
  const { addItem } = useCart();
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [numberCandleDigits, setNumberCandleDigits] = useState<string[]>(["0"]);
  const [numberCandlePreview, setNumberCandlePreview] = useState("0");

  // Forces ColorFamilyCandleCard to remount (fresh draft) after each
  // successful add — a standalone purchase here is always a brand-new cart
  // line, never an edit of a persistent selection, so `existing` is always
  // undefined and the card must reset itself between purchases.
  const [familyResetKeys, setFamilyResetKeys] = useState<Record<string, number>>({});

  useEffect(() => {
    document.title = t("Candles – Bento Cake Studio", "Bougies – Bento Cake Studio");
    return () => {
      document.title = "Bento Cake Studio Geneva";
    };
  }, [t]);

  const getQty = (id: string) => quantities[id] ?? 1;

  const changeQty = (id: string, delta: number) => {
    setQuantities((prev) => {
      const next = Math.max(1, (prev[id] ?? 1) + delta);
      return { ...prev, [id]: next };
    });
  };

  const handleAddToCart = (candle: (typeof candles)[number]) => {
    const qty = getQty(candle.id);
    const price = getCandleTotalPrice(candle.id, [
      { id: candle.id, quantity: qty, hasPack: false },
    ]);

    addItem({
      id: "",
      product: "candles",
      orderDate: "",
      orderTime: "",
      size: "candles",
      sizeName: `${qty}× ${candle.name}`,
      shape: "",
      shapeName: "",
      flavor: "",
      flavorName: "",
      style: "candles",
      styleName: "Candle Order",
      baseColor: "",
      baseColorName: "",
      decorationColor: "",
      decorationColorName: "",
      cakeText: "",
      textColor: "",
      textColorName: "",
      textStyle: "normal",
      extras: [],
      // Candle name/quantity is carried via candleProductName/candleProductQty
      // below and lands in order_items.candle_name/candle_quantity — kept out
      // of extrasNames so it isn't duplicated into order_items.extra too.
      extrasNames: [],
      ribbonColor: "",
      ribbonColorName: "",
      butterflyColor: "",
      butterflyColorName: "",
      // Raw structured selection travels with the cart item — this is what
      // create-postfinance-payment recomputes the price from server-side.
      candles: [{ id: candle.id, quantity: qty, hasPack: false }],
      comment: "",
      imageUrls: [],
      imageFiles: [],
      total: price,
      isCandleProduct: true,
      candleProductId: candle.id,
      candleProductName: candle.name,
      candleProductImage: candle.image,
      candleProductQty: qty,
      candleProductHasPack: candle.hasPack,
    });

    toast.success(
      t(
        `${candle.name} added to your cart!`,
        `${candle.name} ajouté à votre panier !`
      ),
      {
        action: {
          label: t("View cart", "Voir le panier"),
          onClick: () => navigate("/cart"),
        },
      }
    );
    setQuantities((prev) => ({ ...prev, [candle.id]: 1 }));
  };

  // Single handler for both Pack and Piece — ColorFamilyCandleCard already
  // validated and built the CandleSelection (colours never duplicated,
  // count matching quantity for piece mode, quantity always packSize-
  // aligned for pack mode); this only converts it into the standalone
  // CartItem fields and adds it.
  const handleFamilyCommit = (candle: (typeof candles)[number]) => (entry: CandleSelection) => {
    const familyColors = FAMILY_CANDLE_COLORS[candle.id];
    const price = priceCandleSelection(entry, candle, false);
    // Standalone purchases persist candleProductName directly as
    // candle_name (Checkout.tsx never re-derives it for isCandleProduct
    // items), so — unlike the embedded path, which stays English-only per
    // Pass 1 — this base name is localized to the customer's current
    // language at add time.
    const localizedName = t(candle.name, candle.nameFr || candle.name);

    const baseFields = {
      id: "", product: "candles", orderDate: "", orderTime: "", size: "candles",
      shape: "", shapeName: "", flavor: "", flavorName: "",
      style: "candles", styleName: "Candle Order",
      baseColor: "", baseColorName: "", decorationColor: "", decorationColorName: "",
      cakeText: "", textColor: "", textColorName: "", textStyle: "normal",
      extras: [], extrasNames: [], ribbonColor: "", ribbonColorName: "",
      butterflyColor: "", butterflyColorName: "",
      // Raw structured selection travels with the cart item now — this is
      // what create-postfinance-payment recomputes the price from. Never
      // parsed back out of candleProductId, which is display-only.
      candles: [entry],
      comment: "", imageUrls: [], imageFiles: [],
    };

    if (entry.colors) {
      const resolveColorLabel = (colorId: string) => {
        const color = familyColors.find((c) => c.id === colorId)!;
        return t(color.en, color.fr);
      };
      const label = composeCandleName(entry, localizedName, resolveColorLabel);
      const variantLabel = entry.colors.map(resolveColorLabel).join(", ");
      addItem({
        ...baseFields,
        sizeName: `${entry.quantity}× ${label}`,
        total: price,
        isCandleProduct: true,
        candleProductId: `${candle.id}-${entry.colors.slice().sort().join("-")}`,
        candleProductName: label,
        candleProductVariant: variantLabel,
        candleProductQty: entry.quantity,
        candleProductHasPack: false,
        // Base model's real per-piece price — never pack-eligible here, so
        // Cart.tsx can recompute on quantity change without needing to
        // look this composite id up in the candle catalogue.
        candleProductUnitPrice: candle.unitPrice,
        // Duplicate colours are forbidden by construction, so this exact
        // combination can't be "topped up" with +/- from the cart — the
        // customer removes the line and re-selects from this page instead.
        candleProductQtyLocked: true,
      });
      toast.success(t(`${label} added to your cart!`, `${label} ajouté à votre panier !`), {
        action: { label: t("View cart", "Voir le panier"), onClick: () => navigate("/cart") },
      });
    } else {
      // Pack mode — fixed assortment, no colour, stays quantity-adjustable in cart.
      addItem({
        ...baseFields,
        sizeName: `${entry.quantity}× ${localizedName}`,
        total: price,
        isCandleProduct: true,
        candleProductId: candle.id,
        candleProductName: localizedName,
        candleProductQty: entry.quantity,
        candleProductHasPack: true,
      });
      toast.success(t(`${localizedName} added to your cart!`, `${localizedName} ajouté à votre panier !`), {
        action: { label: t("View cart", "Voir le panier"), onClick: () => navigate("/cart") },
      });
    }

    setFamilyResetKeys((prev) => ({ ...prev, [candle.id]: (prev[candle.id] ?? 0) + 1 }));
  };

  const handleAddNumberCandleToCart = () => {
    if (numberCandleDigits.length === 0) return;
    const qty = numberCandleDigits.length;
    const price = qty * NUMBER_CANDLE_PRICE;
    // English literal, never t(...) — every other candle model persists (and
    // displays in the cart) its plain English .name, never .nameFr (see
    // handleAddToCart above: `${qty}× ${candle.name}`); Checkout.tsx reads
    // candleProductName verbatim into order_items.candle_name for a
    // standalone candle purchase, so a localized label here would both show
    // inconsistently (this one candle in French, every other in English) AND
    // break candleImageFromName's "Number Candle" match in
    // src/lib/itemDisplayImage.ts (admin/MyOrders order photo resolution),
    // which is exactly what was showing the wrong candle photo.
    const label = composeCandleName({ digits: numberCandleDigits }, "Number Candle");

    addItem({
      id: "",
      product: "candles",
      orderDate: "",
      orderTime: "",
      size: "candles",
      sizeName: `${qty}× Number Candle`,
      shape: "",
      shapeName: "",
      flavor: "",
      flavorName: "",
      style: "candles",
      styleName: "Candle Order",
      baseColor: "",
      baseColorName: "",
      decorationColor: "",
      decorationColorName: "",
      cakeText: "",
      textColor: "",
      textColorName: "",
      textStyle: "normal",
      extras: [],
      extrasNames: [],
      ribbonColor: "",
      ribbonColorName: "",
      butterflyColor: "",
      butterflyColorName: "",
      candles: [{ id: NUMBER_CANDLE_ID, quantity: qty, hasPack: false, digits: numberCandleDigits }],
      comment: "",
      imageUrls: [],
      imageFiles: [],
      total: price,
      isCandleProduct: true,
      candleProductId: NUMBER_CANDLE_ID,
      candleProductName: label,
      candleProductImage: NUMBER_CANDLE_IMAGES[numberCandleDigits[0]],
      candleProductVariant: numberCandleDigits.join(", "),
      candleProductQty: qty,
      candleProductHasPack: false,
      candleProductUnitPrice: NUMBER_CANDLE_PRICE,
    });

    toast.success(
      t(`${label} added to your cart!`, `${label} ajouté à votre panier !`),
      {
        action: {
          label: t("View cart", "Voir le panier"),
          onClick: () => navigate("/cart"),
        },
      }
    );
    setNumberCandleDigits(["0"]);
    setNumberCandlePreview("0");
  };

  return (
    <Layout>
      <div className="container mx-auto px-4 py-12">
        <h1 className="font-sans text-4xl md:text-5xl text-center tracking-[0.105em] uppercase text-foreground mb-6 font-semibold">
          {t("CANDLES", "BOUGIES")}
        </h1>
        <p className="text-center text-muted-foreground mb-8 max-w-2xl mx-auto text-sm md:text-base">
          {t(
            "Add the perfect finishing touch to your cake with our selection of fun and colourful candles.",
            "Complétez votre création avec notre sélection de bougies originales et colorées."
          )}
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-6 max-w-6xl mx-auto">
          {/* Number Candle – multi-digit picker */}
          <Card className="flex flex-col overflow-hidden bg-white/60 hover:bg-white/80 transition-all border border-foreground/20 rounded-none">
            <div className="aspect-square flex items-center justify-center pr-4 pt-2 pb-2 bg-secondary/20">
              <img
                key={numberCandlePreview}
                src={NUMBER_CANDLE_IMAGES[numberCandlePreview]}
                alt={`${t("Number Candle", "Bougie chiffre")} ${numberCandlePreview}`}
                className="w-full h-full object-contain object-left transition-all duration-200"
              />
            </div>
            <CardContent className="p-4 text-center flex flex-col flex-1">
              <h3 className="font-sans text-[13px] tracking-[0.105em] font-semibold uppercase text-foreground mb-1">
                {t("Number Candle", "Bougie chiffre")}
              </h3>
              <p className="text-[11px] text-muted-foreground mb-3">
                CHF {NUMBER_CANDLE_PRICE} / {t("piece", "pièce")}
              </p>
              {/* Pas de date sur cette page : chiffres épuisés vérifiés au paiement selon la date choisie. */}
              {soldOutDigitsNotice(lang === "fr" ? "fr" : "en") && <p className="text-[10px] text-amber-800 leading-tight mb-2" data-testid="number-candle-sold-out">{soldOutDigitsNotice(lang === "fr" ? "fr" : "en")}</p>}
              <div className="mt-auto space-y-2">
                {/* Per-candle digit rows */}
                <div className="space-y-1.5">
                  {numberCandleDigits.map((d, i) => (
                    <div key={i} className="flex items-center justify-center gap-1.5">
                      <span className="text-[10px] text-muted-foreground shrink-0 w-14">{t(`Candle ${i+1}`, `Bougie ${i+1}`)}</span>
                      <Select value={d} onValueChange={(v) => { const next=[...numberCandleDigits]; next[i]=v; setNumberCandleDigits(next); setNumberCandlePreview(v); }}>
                        <SelectTrigger className="h-7 text-sm flex-1"><SelectValue /></SelectTrigger>
                        <SelectContent>{NUMBER_CANDLE_DIGITS.map((digit) => <SelectItem key={digit} value={digit} >{digit}</SelectItem>)}</SelectContent>
                      </Select>
                      {numberCandleDigits.length > 1 && (
                        <button onClick={() => setNumberCandleDigits(numberCandleDigits.filter((_,idx)=>idx!==i))} className="text-muted-foreground hover:text-foreground text-sm leading-none px-1 shrink-0">×</button>
                      )}
                    </div>
                  ))}
                </div>
                <button
                  onClick={() => { const next=[...numberCandleDigits,"0"]; setNumberCandleDigits(next); setNumberCandlePreview("0"); }}
                  className="text-[11px] uppercase tracking-wider text-primary hover:underline font-medium w-full text-center py-0.5"
                >+ {t("Add another candle", "Ajouter une bougie")}</button>
                {numberCandleDigits.length > 0 && (
                  <p className="text-[11px] text-muted-foreground">
                    {numberCandleDigits.length} {t("candle(s)", "bougie(s)")} · CHF {numberCandleDigits.length * NUMBER_CANDLE_PRICE}
                  </p>
                )}
                <Button
                  onClick={handleAddNumberCandleToCart}
                  disabled={numberCandleDigits.length === 0}
                  className="w-full rounded-none bg-primary hover:bg-primary/90 text-primary-foreground text-[12px] tracking-[0.105em] uppercase"
                >
                  {t("Add to Cart", "Ajouter au panier")} — CHF {numberCandleDigits.length * NUMBER_CANDLE_PRICE}
                </Button>
              </div>
            </CardContent>
          </Card>
          {candles.map((candle) => {
            const familyColors = FAMILY_CANDLE_COLORS[candle.id];
            if (familyColors) {
              return (
                <ColorFamilyCandleCard
                  key={`${candle.id}-${familyResetKeys[candle.id] ?? 0}`}
                  candle={candle}
                  colors={familyColors}
                  existing={undefined}
                  onCommit={handleFamilyCommit(candle)}
                  onRemove={() => {}}
                />
              );
            }

            const qty = getQty(candle.id);
            return (
              <Card
                key={candle.id}
                className="flex flex-col overflow-hidden bg-white/60 hover:bg-white/80 transition-all border border-foreground/20 rounded-none"
              >
                <div className="aspect-square flex items-center justify-center pr-4 pt-2 pb-2 bg-secondary/20">
                  <img
                    src={candle.image}
                    alt={candle.name}
                    className="h-40 w-40 object-contain"
                  />
                </div>
                <CardContent className="p-4 text-center flex flex-col flex-1">
                  <h3 className="font-sans text-[13px] tracking-[0.105em] font-semibold uppercase text-foreground mb-1">
                    {candle.name}
                  </h3>
                  {candle.hasPack ? (
                    <p className="text-[11px] text-muted-foreground mb-4 leading-relaxed">
                      CHF {candle.unitPrice}/pièce<br />Pack {candle.packSize} = CHF {candle.packPrice}
                    </p>
                  ) : (
                    <p className="text-[11px] text-muted-foreground mb-4">
                      CHF {candle.unitPrice} / pièce
                    </p>
                  )}

                  <div className="mt-auto space-y-3">
                    <div className="flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => changeQty(candle.id, -1)}
                        disabled={qty <= 1}
                        className={cn(
                          "w-7 h-7 rounded-none flex items-center justify-center text-sm font-bold transition-all",
                          qty <= 1
                            ? "bg-muted text-muted-foreground cursor-not-allowed"
                            : "bg-primary text-primary-foreground hover:bg-primary/90"
                        )}
                        aria-label={t(
                          `Decrease ${candle.name} quantity`,
                          `Diminuer la quantité de ${candle.name}`
                        )}
                      >
                        −
                      </button>
                      <span className="w-6 text-center font-medium text-foreground text-sm">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => changeQty(candle.id, 1)}
                        className="w-7 h-7 rounded-none bg-primary text-primary-foreground flex items-center justify-center text-sm font-bold hover:bg-primary/90 transition-all"
                        aria-label={t(
                          `Increase ${candle.name} quantity`,
                          `Augmenter la quantité de ${candle.name}`
                        )}
                      >
                        +
                      </button>
                    </div>
                    <Button
                      onClick={() => handleAddToCart(candle)}
                      className="w-full rounded-none bg-primary hover:bg-primary/90 text-primary-foreground text-[12px] tracking-[0.105em] uppercase"
                    >
                      {t("Add to Cart", "Ajouter au panier")}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </Layout>
  );
};

export default Candles;
