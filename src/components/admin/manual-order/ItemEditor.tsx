import { NUMBER_CANDLE_SOLD_OUT_UNTIL, SOLD_OUT_NUMBER_DIGITS } from "@/lib/numberCandleStock";
import { flavourAllowedForDesign } from "@/lib/genderReveal";
import { useRef, useState } from "react";
import { DARK_COLOUR_EXTRA, EXTRA_COLOUR_IDS, SHAG_STYLE, darkColourExtrasFor, colourExtrasFor, colourUsage, type ColourContext } from "@/lib/colourRules";
import { GOLD_COLOUR, GOLD_EXTRA_IDS, GOLD_HEARTS_EXTRA, GOLD_TEXT_EXTRA, HEART_BOMB_STYLE, goldAvailableFor, goldExtraPrice, withGoldExtras } from "@/lib/goldOptions";
import { RECTANGLE_L_SIZE, RECTANGLE_M_SIZE, isRectangleSize } from "@/lib/rectangleM";
import { AlertTriangle, ImagePlus, Loader2, Plus, Trash2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useLang } from "@/context/LanguageContext";
import { cn } from "@/lib/utils";
import { ROSES_STYLE, rosesColourOf, withRosesColour } from "@/lib/rosesColour";
import { colourFr } from "@/data/catalogLabelsFr";
import { CHRISTMAS_CAKES, CHRISTMAS_LOGS } from "@/data/christmas";
import {
  BUTTERFLY_COLOURS,
  coloursWithPicked,
  type ColourOption,
  colourNeeds,
  GLITTER_CHERRIES_COLOURS,
  glitterChoices,
  INSIDE_COLOURS,
  MAX_CUSTOM_EXTRAS,
  type CustomExtraEntry,
  RIBBON_COLOURS,
  type DateGroup,
  type EditorItem,
  emptyItem,
  friendlyMessage,
  isChristmasCake,
  joinColours,
  labelCandle,
  labelDesign,
  labelExtra,
  labelPiping,
  labelShape,
  labelSize,
  type ManualOrderCatalog,
  MAX_EXTRA_QUANTITY,
  OFFERED_SEAT_REASONS,
  offeredSeatsOf,
  parseColours,
  PRODUCT_OPTIONS,
  type ProductId,
  QUANTITY_EXTRAS,
  type QuoteResult,
  withOfferedSeats,
} from "@/lib/manualOrders";

// One product of an Admin manual order. Only the fields that apply to the
// chosen product are shown; every option list comes from the server's
// pricing engine (catalog), so nothing can be chosen that the engine would
// refuse.

const field = "w-full border border-input bg-background px-2 py-1.5 text-sm rounded-none";
const label = "block text-xs font-bold uppercase tracking-[0.08em] text-foreground mb-1.5";

type Props = {
  index: number;
  item: EditorItem;
  catalog: ManualOrderCatalog;
  dateGroups: DateGroup[];
  quote: QuoteResult["items"][number] | undefined;
  onChange: (next: EditorItem) => void;
  onRemove: () => void;
};

// Règles de couleurs (10.12.2026) : pas de couleur de base sur un Shag.
const adminColourCtx = (it: EditorItem): ColourContext => ({
  style: it.design, size: it.size,
  baseColor: it.design === SHAG_STYLE ? "" : it.base_color,
  decorationColor: it.decoration_color, textColor: it.text_color, cakeText: it.cake_text,
});

export const ItemEditor = ({ index, item, catalog, dateGroups, quote, onChange, onRemove }: Props) => {
  const { t, lang } = useLang();
  const l = lang === "en" ? "en" : "fr";
  // Option Gold (01.12.2026) : les suppléments dorés suivent toujours le texte,
  // sa couleur et les cœurs du Heart Bomb (jamais cochés à la main).
  const set = (patch: Partial<EditorItem>) => {
    const next = { ...item, ...patch };
    // Autre design que Roses Please : la couleur des roses n'a plus lieu d'être.
    if (next.design !== ROSES_STYLE && rosesColourOf(next.decoration_color)) next.decoration_color = withRosesColour(next.decoration_color, "");
    if (next.product === "bento_cake" || next.product === "rectangle_cake") {
      next.extras = [
        ...withGoldExtras(next.extras.filter((e) => !EXTRA_COLOUR_IDS.includes(e) && e !== DARK_COLOUR_EXTRA), { style: next.design, textColor: next.text_color, cakeText: next.cake_text, decorationColor: next.decoration_color }),
        // Règles de couleurs (10.12.2026) : couleurs au-delà des incluses, prix selon la taille.
        ...colourExtrasFor(adminColourCtx(next)),
        // Supplément couleur foncée (10.12.2026) : noir ou bordeaux en base ou en décor.
        ...darkColourExtrasFor({ size: next.size, baseColor: next.base_color, decorationColor: next.decoration_color }),
      ];
    }
    onChange(next);
  };
  // F49 — extras libres.
  const setCustomExtra = (ci: number, patch: Partial<CustomExtraEntry>) =>
    set({ custom_extras: item.custom_extras.map((e, i) => (i === ci ? { ...e, ...patch } : e)) });
  // Les clés « Offert » d'un extra libre suivent sa position : on les retire
  // toutes quand un extra est supprimé (à recocher si besoin).
  const removeCustomExtra = (ci: number) =>
    set({
      custom_extras: item.custom_extras.filter((_, i) => i !== ci),
      free_options: item.free_options.filter((k) => !k.startsWith("custom:")),
    });
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const changeProduct = (product: ProductId) => {
    const fresh = emptyItem(product);
    onChange({ ...fresh, key: item.key, dateKey: product === "workshop" ? null : item.dateKey, item_comment: item.item_comment, internal_notes: item.internal_notes, reference_images: item.reference_images });
  };

  // Noël : gâteau Bento/Retro/Medium/Large dont le design est un gâteau de
  // Noël (menu Design, groupe « Noël ») → tailles du modèle, un goût « Nos
  // classiques » OU « Christmas Edition ». Bûche = produit à part (Christmas
  // Edition seulement). Ni forme, ni extras, ni bougies, ni couleurs, ni texte.
  const noelCake = isChristmasCake(item);
  const noelLog = item.product === "christmas_log";
  const noel = catalog.christmas;
  const noelName = (id: string) => {
    const m = CHRISTMAS_CAKES.find((c) => c.id === id) ?? CHRISTMAS_LOGS.find((b) => b.id === id);
    return m ? (l === "fr" ? m.nameFr : m.nameEn) : id;
  };
  const noelPrices = noelCake ? noel?.cakes.find((c) => c.id === item.design)?.prices ?? {} : {};
  const noelSizes = (["bento", "retro", "medium", "large"] as const).filter((s) => noelPrices[s] !== undefined);
  const plus = (n: number | null | undefined) => (n ? ` (+${n} CHF)` : "");
  const noelFlavourIds = new Set([...(noel?.classicFlavours ?? []), ...(noel?.editionFlavours ?? [])].map((f) => f.id));
  // Menu Design : passer d'un design normal à un gâteau de Noël (ou l'inverse)
  // remet la taille et le goût sur des choix possibles et retire ce que le
  // gâteau de Noël ne prend pas.
  const changeDesign = (design: string) => {
    if (!design.startsWith("noel-")) {
      // Design Gender Reveal : l'extra « Gender Reveal » est retiré (déjà compris).
      const nextExtras = design === "gender-reveal" ? item.extras.filter((e) => e !== "gender-reveal") : item.extras;
      const keepExtras = design === "gender-reveal" ? { extras: nextExtras } : {};
      // Gender Reveal : goût hors Vanille / Red Velvet / Chocolat (± sans gluten) retiré.
      const grOk = (f: string) => flavourAllowedForDesign(f, design, nextExtras);
      if (!noelCake) { set({ design, flavors: item.flavors.filter(grOk), ...keepExtras }); return; }
      const s = item.size ?? "bento";
      const okFlavours = (catalog.cake.flavours[s] ?? []).map((f) => f.id);
      set({ design, shape: "round", flavors: item.flavors.filter((f) => okFlavours.includes(f) && grOk(f)), ...keepExtras });
      return;
    }
    const prices = noel?.cakes.find((c) => c.id === design)?.prices ?? {};
    const okSize = item.size && prices[item.size as keyof typeof prices] !== undefined;
    const firstSize = (["bento", "retro", "medium", "large"] as const).find((s) => prices[s] !== undefined) ?? null;
    set({
      design, size: okSize ? item.size : firstSize, shape: "round",
      flavors: item.flavors.filter((f) => noelFlavourIds.has(f)),
      extras: [], candles: [], fruit_supplement: null,
      base_color: "", decoration_color: "", cake_text: "", text_color: "", text_style: "normal",
      ribbon_color: "", butterfly_color: "", glitter_color: "", glitter_cherries_color: "", inside_color: "",
    });
  };
  const renderDesignSelect = () => (
    <div>
      <label className={label}>{t("Design", "Design")}</label>
      <select value={item.design ?? ""} onChange={(e) => changeDesign(e.target.value)} className={field} data-testid="design-select">
        {noelCake && !designs.includes(item.design ?? "") && <option value={item.design ?? ""} hidden>{noelName(item.design ?? "")}</option>}
        <optgroup label={t("Designs", "Designs")}>
          {(noelCake ? [...(catalog.cake.designs[size] ?? []), ...(catalog.cake.inspirationDesigns[size] ?? [])] : designs).map((d) => <option key={d} value={d}>{labelDesign(d, l)}</option>)}
        </optgroup>
        {item.product === "bento_cake" && noel && (
          <optgroup label={t("Christmas", "Noël")}>
            {noel.cakes.map((c) => <option key={c.id} value={c.id}>{noelName(c.id)}</option>)}
          </optgroup>
        )}
      </select>
    </div>
  );

  const isCake = (item.product === "bento_cake" || item.product === "rectangle_cake") && !noelCake;
  const size = item.size ?? "";
  const shapes = isCake ? catalog.cake.shapes[size] ?? [] : item.product === "diy_kit" ? catalog.kit.shapes : [];
  // Gender Reveal (design ou extra) : Vanille, Red Velvet, Chocolat (± sans gluten) seulement.
  const flavours = isCake ? (catalog.cake.flavours[size] ?? []).filter((f) => flavourAllowedForDesign(f.id, item.design, item.extras)) : item.product === "diy_kit" ? catalog.kit.flavours : catalog.dotCakes.flavours;
  const designs = isCake ? [...(catalog.cake.designs[size] ?? []), ...(catalog.cake.inspirationDesigns[size] ?? [])] : [];
  // L'extra « Gender Reveal » n'a pas de sens sur le design Gender Reveal (déjà compris).
  const extras = isCake ? (catalog.cake.extras[size] ?? []).filter((e) => !(e === "gender-reveal" && item.design === "gender-reveal") && !GOLD_EXTRA_IDS.includes(e) && !EXTRA_COLOUR_IDS.includes(e) && e !== DARK_COLOUR_EXTRA) : [];
  const pack = item.product === "dot_cakes" ? catalog.dotCakes.packs.find((p) => p.id === item.size) : undefined;
  const session = item.product === "workshop" ? catalog.workshops.find((s) => s.id === item.workshop_session_id) : undefined;

  // When the size changes, drop choices the engine doesn't offer for it.
  const changeCakeSize = (s: string) => {
    const okShapes = catalog.cake.shapes[s] ?? [];
    const okFlavours = (catalog.cake.flavours[s] ?? []).map((f) => f.id);
    const okDesigns = [...(catalog.cake.designs[s] ?? []), ...(catalog.cake.inspirationDesigns[s] ?? [])];
    const okExtras = catalog.cake.extras[s] ?? [];
    set({
      size: s,
      shape: item.shape && okShapes.includes(item.shape) ? item.shape : okShapes[0] ?? null,
      flavors: item.flavors.filter((f) => okFlavours.includes(f)),
      design: item.design && okDesigns.includes(item.design) ? item.design : okDesigns[0] ?? null,
      extras: item.extras.filter((e) => okExtras.includes(e)),
      // Rectangle M : pas de doré (tarif non validé) → couleur dorée retirée.
      ...(item.text_color === GOLD_COLOUR.id && !goldAvailableFor(GOLD_TEXT_EXTRA, s) ? { text_color: "" } : {}),
      ...(!goldAvailableFor(GOLD_HEARTS_EXTRA, s) && parseColours(item.decoration_color).includes(GOLD_COLOUR.id)
        ? { decoration_color: joinColours(parseColours(item.decoration_color).filter((c) => c !== GOLD_COLOUR.id)) } : {}),
    });
  };

  const setParticipants = (n: number) => {
    const count = Math.max(1, Math.min(n || 1, session?.maxCapacity ?? 20));
    const choices = Array.from({ length: count }, (_, i) => item.workshop_sponge_choices[i] ?? "vanilla");
    const colours = session?.type === "piping" ? Array.from({ length: count }, (_, i) => item.workshop_base_colors?.[i] ?? "") : [];
    set({ workshop_participants: count, workshop_sponge_choices: choices, workshop_base_colors: colours });
  };

  const upload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setUploadError(null);
    const urls: string[] = [];
    for (const file of Array.from(files).slice(0, 5)) {
      const { data, error } = await supabase.functions.invoke("manage-manual-order", { body: { action: "upload_url", fileName: file.name } });
      if (error || data?.error) { setUploadError(t("An image could not be uploaded.", "Une image n'a pas pu être envoyée.")); continue; }
      const { error: upErr } = await supabase.storage.from("order-images").uploadToSignedUrl(data.path, data.token, file, { contentType: file.type });
      if (upErr) { setUploadError(t("An image could not be uploaded.", "Une image n'a pas pu être envoyée.")); continue; }
      urls.push(data.publicUrl);
    }
    set({ reference_images: [...item.reference_images, ...urls] });
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  // Plain render helpers (not components), so typing never remounts inputs.
  const renderCandles = () => (
    <div className="space-y-2">
      {item.candles.map((c, ci) => {
        const isNumber = c.id === catalog.candles.numberCandleId;
        return (
          <div key={ci} className="flex flex-wrap items-center gap-2">
            <select
              value={c.id}
              onChange={(e) => {
                const id = e.target.value;
                const next = [...item.candles];
                next[ci] = id === catalog.candles.numberCandleId ? { id, quantity: 1, hasPack: false, digits: ["0"] } : { id, quantity: 1, hasPack: false };
                set({ candles: next });
              }}
              className={cn(field, "w-auto")}
            >
              <option value={catalog.candles.numberCandleId}>{labelCandle(catalog.candles.numberCandleId, l)}</option>
              {catalog.candles.catalogue.map((cc) => <option key={cc.id} value={cc.id}>{labelCandle(cc.id, l)}</option>)}
            </select>
            {isNumber ? (
              <>
              <input
                value={(c.digits ?? []).join("")}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, "").slice(0, 4).split("");
                  const next = [...item.candles];
                  next[ci] = { ...c, digits, quantity: Math.max(digits.length, 1) };
                  set({ candles: next });
                }}
                placeholder={t("Digits, e.g. 30", "Chiffres, ex. 30")}
                className={cn(field, "w-28")}
              />
              {/* Bougies chiffres épuisées (03.12.2026) : avertissement seulement en commande manuelle. */}
              {(c.digits ?? []).some((d) => SOLD_OUT_NUMBER_DIGITS.includes(d)) && (
                <span className="text-xs text-amber-800" data-testid="number-candle-sold-out-warning">
                  {t(`Sold out until ${NUMBER_CANDLE_SOLD_OUT_UNTIL.split("-").reverse().join(".")}: ${(c.digits ?? []).filter((d) => SOLD_OUT_NUMBER_DIGITS.includes(d)).join(", ")}`,
                    `Épuisé jusqu'au ${NUMBER_CANDLE_SOLD_OUT_UNTIL.split("-").reverse().join(".")} : ${(c.digits ?? []).filter((d) => SOLD_OUT_NUMBER_DIGITS.includes(d)).join(", ")}`)}
                </span>
              )}
              </>
            ) : (
              <input
                type="number"
                min={1}
                value={c.quantity}
                onChange={(e) => {
                  const next = [...item.candles];
                  next[ci] = { ...c, quantity: Math.max(1, Number(e.target.value) || 1) };
                  set({ candles: next });
                }}
                className={cn(field, "w-20")}
                aria-label={t("Quantity", "Quantité")}
              />
            )}
            <button type="button" onClick={() => set({ candles: item.candles.filter((_, j) => j !== ci) })} className="text-muted-foreground hover:text-destructive" aria-label={t("Remove", "Retirer")}>
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
      <button
        type="button"
        onClick={() => set({ candles: [...item.candles, { id: catalog.candles.catalogue[0]?.id ?? catalog.candles.numberCandleId, quantity: 1, hasPack: false }] })}
        className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
      >
        <Plus className="w-3 h-3" /> {t("Add a candle", "Ajouter une bougie")}
      </button>
    </div>
  );

  // Decoration: several colours can be ticked (stored as "pink, gold").
  const renderColourChips = () => {
    const picked = parseColours(item.decoration_color);
    // Règles de couleurs (10.12.2026) : couleurs incluses selon la taille,
    // puis payantes (écriture d'une autre couleur comprise), maximum par taille.
    const u = colourUsage(adminColourCtx(item));
    const shagNote = u && (
      <p className={cn("basis-full text-xs mt-1", u.over ? "text-destructive font-medium" : "text-muted-foreground")} data-testid="shag-colour-note">
        {u.over
          ? t(`Too many colours: at most ${u.rule.max} in this size (text colour included if it isn't on the cake).`,
              `Trop de couleurs : ${u.rule.max} au maximum dans cette taille (écriture comprise si elle n'est pas une couleur du gâteau).`)
          : u.extra > 0
            ? t(`${u.used} colours${u.textNew ? " (text included)" : ""}: ${u.rule.included} included + ${u.extra} × CHF ${u.rule.price} = CHF ${u.extra * u.rule.price} (added automatically)`,
                `${u.used} couleurs${u.textNew ? " (écriture comprise)" : ""} : ${u.rule.included} incluse(s) + ${u.extra} × CHF ${u.rule.price} = CHF ${u.extra * u.rule.price} (ajouté automatiquement)`)
            : t(`${u.rule.included} included, then + CHF ${u.rule.price} per colour (max ${u.rule.max}).`,
                `${u.rule.included} incluse(s), puis + CHF ${u.rule.price} par couleur (${u.rule.max} au maximum).`)}
      </p>
    );
    return (
      <>
      <div className="flex flex-wrap gap-1.5">
        {/* Option Gold : cœurs dorés, Heart Bomb seulement. */}
        {[...coloursWithPicked(picked), ...(item.design === HEART_BOMB_STYLE && goldAvailableFor(GOLD_HEARTS_EXTRA, size) ? [{ ...GOLD_COLOUR, name: `Or (peinture dorée)${goldExtraPrice(GOLD_HEARTS_EXTRA, size) > 0 ? ` + ${goldExtraPrice(GOLD_HEARTS_EXTRA, size)} CHF` : ""}` }] : [])].map((c) => {
          const on = picked.includes(c.id);
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={on}
              onClick={() => set({ decoration_color: joinColours(on ? picked.filter((x) => x !== c.id) : [...picked, c.id]) })}
              className={cn(
                "inline-flex items-center gap-1.5 border px-2 py-1 text-xs",
                on ? "border-primary bg-primary/10 font-semibold" : "border-input bg-background hover:border-primary/50",
              )}
            >
              <span className="w-3.5 h-3.5 rounded-full border border-border/70 shrink-0" style={{ backgroundColor: c.color }} />
              {c.name}
            </button>
          );
        })}
      </div>
      {shagNote}
      </>
    );
  };

  // Couleur d'une option ou d'un design : mêmes listes que le site, une seule
  // couleur ; valeur = nom du catalogue (comme le checkout). Recliquer efface.
  const needs = colourNeeds(item);
  const renderOptionColours = (title: string, options: ColourOption[], value: string, onPick: (v: string) => void, required: boolean, valueOf: (c: ColourOption) => string = (c) => c.name) => (
    <div className="md:col-span-2" data-testid="option-colour">
      <label className={label}>{title}{required && <span className="text-destructive"> *</span>}</label>
      <div className="flex flex-wrap gap-1.5">
        {options.map((c) => {
          const v = valueOf(c);
          const on = value === v;
          return (
            <button key={c.id} type="button" aria-pressed={on} onClick={() => onPick(on ? "" : v)}
              className={cn("inline-flex items-center gap-1.5 border px-2 py-1 text-xs", on ? "border-primary bg-primary/10 font-semibold" : "border-input bg-background hover:border-primary/50")}>
              <span className="w-3.5 h-3.5 rounded-full border border-border/70 shrink-0" style={{ backgroundColor: c.color }} />
              {l === "fr" ? colourFr[c.name] ?? c.name : c.name}
            </button>
          );
        })}
      </div>
      {required && !value && <p className="text-[11px] text-amber-800 mt-1">{t("Choose a colour (required, as on the website).", "Choisissez une couleur (obligatoire, comme sur le site).")}</p>}
    </div>
  );

  const renderColourSelect = (id: string, value: string, onPick: (v: string) => void, gold?: string) => (
    <select id={id} value={value} onChange={(e) => onPick(e.target.value)} className={field}>
      <option value="">{t("—", "—")}</option>
      {coloursWithPicked([value]).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      {gold && goldAvailableFor(gold, size) && <option value={GOLD_COLOUR.id}>{t("Gold (gold paint)", "Or (peinture dorée)")}{goldExtraPrice(gold, size) > 0 ? ` + ${goldExtraPrice(gold, size)} CHF` : ""}</option>}
    </select>
  );

  return (
    <div className="border border-border/60 bg-background">
      <div className="flex items-center justify-between gap-2 px-4 py-2 border-b border-border/60 bg-secondary/30">
        <span className="text-sm font-bold uppercase tracking-[0.1em]">{t("Product", "Produit")} {index + 1}</span>
        <span className="flex items-center gap-3 text-sm">
          {quote?.error ? (
            <span className="inline-flex items-center gap-1 text-xs text-amber-800"><AlertTriangle className="w-3.5 h-3.5" />{friendlyMessage(quote.error, l)}</span>
          ) : quote?.total != null ? (
            <span className="font-semibold">CHF {quote.total.toFixed(2)}</span>
          ) : null}
          <button type="button" onClick={onRemove} className="text-muted-foreground hover:text-destructive" aria-label={t("Remove this product", "Retirer ce produit")}>
            <Trash2 className="w-4 h-4" />
          </button>
        </span>
      </div>

      <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="md:col-span-2">
          <label className={label}>{t("Product type", "Type de produit")}</label>
          <select value={item.product} onChange={(e) => changeProduct(e.target.value as ProductId)} className={field}>
            {PRODUCT_OPTIONS.map((p) => <option key={p.id} value={p.id}>{t(p.en, p.fr)}</option>)}
          </select>
        </div>

        {/* Noël */}
        {(noelCake || noelLog) && !noel && (
          <p className="md:col-span-2 text-xs text-amber-800">{t("Christmas products need the latest version of the server function.", "Les produits de Noël demandent la dernière version de la fonction serveur.")}</p>
        )}
        {(noelCake || noelLog) && noel && (
          <>
            {noelCake ? renderDesignSelect() : (
              <div>
                <label className={label}>{t("Log", "Bûche")}</label>
                <select value={item.design ?? ""} onChange={(e) => set({ design: e.target.value })} className={field} data-testid="noel-model">
                  {noel.logs.map((b) => <option key={b.id} value={b.id}>{noelName(b.id)}</option>)}
                </select>
              </div>
            )}
            {noelCake ? (
              <div>
                <label className={label}>{t("Size", "Taille")}</label>
                <select value={item.size ?? ""} onChange={(e) => set({ size: e.target.value, shape: "round" })} className={field} data-testid="noel-size">
                  {noelSizes.map((s) => <option key={s} value={s}>{labelSize(s, l)} — CHF {noelPrices[s]}</option>)}
                </select>
              </div>
            ) : (
              <div>
                <label className={label}>{t("Price", "Prix")}</label>
                <div className={cn(field, "flex items-center text-muted-foreground")}>CHF {noel.logs[0]?.price ?? 65} + {t("flavour", "goût")}</div>
              </div>
            )}
            {noelCake && (
              <div>
                <label className={label}>{t("Our classics", "Nos classiques")}</label>
                <select value={noel.classicFlavours.some((f) => f.id === item.flavors[0]) ? item.flavors[0] : ""} onChange={(e) => set({ flavors: e.target.value ? [e.target.value] : [] })} className={field} data-testid="noel-classic">
                  <option value="">{t("Choose…", "Choisir…")}</option>
                  {noel.classicFlavours.filter((f) => f.surcharge[item.size ?? ""] != null).map((f) => <option key={f.id} value={f.id}>{f.name}{plus(f.surcharge[item.size ?? ""])}</option>)}
                </select>
              </div>
            )}
            <div>
              <label className={label}>{noelCake ? `${t("or", "ou")} Christmas Edition` : "Christmas Edition"}</label>
              <select value={noel.editionFlavours.some((f) => f.id === item.flavors[0]) ? item.flavors[0] : ""} onChange={(e) => set({ flavors: e.target.value ? [e.target.value] : [] })} className={field} data-testid="noel-edition">
                <option value="">{t("Choose…", "Choisir…")}</option>
                {noel.editionFlavours.map((f) => <option key={f.id} value={f.id}>{f.name}{plus(noelLog ? f.logSurcharge : f.surcharge[item.size ?? ""])}</option>)}
              </select>
            </div>
            <p className="md:col-span-2 text-[11px] text-muted-foreground">
              {t(`Like the Christmas page: no shape, extras, candles or text; last date ${noel.lastDate.split("-").reverse().join(".")}.`,
                `Comme la page Noël : ni forme, ni extras, ni bougies, ni texte ; dernière date le ${noel.lastDate.split("-").reverse().join(".")}.`)}
            </p>
          </>
        )}

        {/* Cakes */}
        {item.product === "bento_cake" && !noelCake && (
          <div>
            <label className={label}>{t("Size", "Taille")}</label>
            <select value={size} onChange={(e) => changeCakeSize(e.target.value)} className={field}>
              {catalog.cake.sizes.filter((s) => !isRectangleSize(s.id)).map((s) => <option key={s.id} value={s.id}>{labelSize(s.id, l)}</option>)}
            </select>
          </div>
        )}
        {item.product === "rectangle_cake" && (
          <div>
            <label className={label}>{t("Size", "Taille")}</label>
            <select value={size} onChange={(e) => changeCakeSize(e.target.value)} className={field} data-testid="rectangle-size">
              {[RECTANGLE_M_SIZE, RECTANGLE_L_SIZE].filter((id) => catalog.cake.sizes.some((s) => s.id === id)).map((id) => (
                <option key={id} value={id}>{id === RECTANGLE_M_SIZE ? t("Rectangle M · 40 servings", "Rectangle M · 40 parts") : t("Rectangle L · 60 servings", "Rectangle L · 60 parts")}</option>
              ))}
            </select>
          </div>
        )}
        {item.product === "rectangle_cake" && (
          <div>
            <label className={label}>{t("Shape", "Forme")}</label>
            <div className={cn(field, "flex items-center text-muted-foreground")} data-testid="shape-rectangle">Rectangle</div>
          </div>
        )}
        {(isCake || item.product === "diy_kit") && item.product !== "rectangle_cake" && shapes.length > 0 && (
          <div>
            <label className={label}>{t("Shape", "Forme")}</label>
            <select value={item.shape ?? ""} onChange={(e) => set({ shape: e.target.value })} className={field}>
              {shapes.map((s) => <option key={s} value={s}>{labelShape(s, l)}</option>)}
            </select>
          </div>
        )}
        {(isCake || item.product === "diy_kit") && (
          <div>
            <label className={label}>{t("Flavour", "Parfum")}</label>
            <select value={item.flavors[0] ?? ""} onChange={(e) => set({ flavors: e.target.value ? [e.target.value] : [] })} className={field}>
              <option value="">{t("Choose…", "Choisir…")}</option>
              {flavours.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </div>
        )}
        {isCake && renderDesignSelect()}
        {item.product === "diy_kit" && (
          <div>
            <label className={label}>{t("Piping bags", "Poches à douille")}</label>
            <select value={item.extras[0] ?? catalog.kit.piping[0]} onChange={(e) => set({ extras: [e.target.value] })} className={field}>
              {catalog.kit.piping.map((p) => <option key={p} value={p}>{labelPiping(p, l)}</option>)}
            </select>
          </div>
        )}
        {isCake && extras.length > 0 && (
          <div className="md:col-span-2">
            <label className={label}>{t("Extras", "Extras")}</label>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {extras.map((e) => {
                const count = item.extras.filter((x) => x === e).length;
                return (
                  <span key={e} className="inline-flex items-center gap-1.5 text-sm">
                    <label className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={count > 0}
                        onChange={(ev) => {
                          const next = ev.target.checked ? [...item.extras, e] : item.extras.filter((x) => x !== e);
                          set({ extras: next, flavors: item.flavors.filter((f) => flavourAllowedForDesign(f, item.design, next)) });
                        }}
                      />
                      {labelExtra(e)}
                    </label>
                    {/* Scattered Pearls can be taken several times: the id is repeated, each one is charged. */}
                    {count > 0 && QUANTITY_EXTRAS.includes(e) && (
                      <input
                        type="number"
                        min={1}
                        max={MAX_EXTRA_QUANTITY}
                        value={count}
                        onChange={(ev) => {
                          const n = Math.max(1, Math.min(MAX_EXTRA_QUANTITY, Math.floor(Number(ev.target.value)) || 1));
                          set({ extras: [...item.extras.filter((x) => x !== e), ...Array.from({ length: n }, () => e)] });
                        }}
                        className={cn(field, "w-14 py-0.5")}
                        aria-label={`${labelExtra(e)} — ${t("quantity", "quantité")}`}
                      />
                    )}
                  </span>
                );
              })}
            </div>
          </div>
        )}
        {isCake && (
          <div className="md:col-span-2">
            <label className={label}>{t("Fruit supplement", "Supplément fruits")}</label>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={item.fruit_supplement !== null}
                  onChange={(ev) => set({ fruit_supplement: ev.target.checked ? "" : null })}
                />
                {t("Fruits as decoration", "Fruits en décoration")}
              </label>
              {/* No fixed price: the amount is chosen for each cake. */}
              {item.fruit_supplement !== null && (
                <span className="inline-flex items-center gap-1.5">
                  CHF
                  <input
                    type="text"
                    inputMode="decimal"
                    value={item.fruit_supplement}
                    onChange={(ev) => set({ fruit_supplement: ev.target.value })}
                    placeholder="0.00"
                    className={cn(field, "w-24 py-0.5")}
                    aria-label={t("Fruit supplement amount (CHF)", "Montant du supplément fruits (CHF)")}
                  />
                </span>
              )}
            </div>
          </div>
        )}
        {/* F49 — extras libres : l'admin écrit ce que c'est et le prix ; ajoutés au
            prix de l'article (calculé par le serveur) et à la facture, une ligne chacun. */}
        {item.product !== "workshop" && (
          <div className="md:col-span-2">
            <label className={label}>{t("Custom extras", "Extras libres")}</label>
            <div className="space-y-2 text-sm">
              {item.custom_extras.map((e, ci) => (
                <div key={ci} className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={e.label}
                    maxLength={80}
                    onChange={(ev) => setCustomExtra(ci, { label: ev.target.value })}
                    placeholder={t("What it is (e.g. Gold topper)", "Ce que c'est (ex. Topper doré)")}
                    className={cn(field, "flex-1 min-w-[12rem] py-0.5")}
                    aria-label={t(`Custom extra ${ci + 1} — name`, `Extra libre ${ci + 1} — nom`)}
                  />
                  <span className="inline-flex items-center gap-1.5">
                    CHF
                    <input
                      type="text"
                      inputMode="decimal"
                      value={e.amount}
                      onChange={(ev) => setCustomExtra(ci, { amount: ev.target.value })}
                      placeholder="0.00"
                      className={cn(field, "w-24 py-0.5")}
                      aria-label={t(`Custom extra ${ci + 1} — price (CHF)`, `Extra libre ${ci + 1} — prix (CHF)`)}
                    />
                  </span>
                  <button
                    type="button"
                    onClick={() => removeCustomExtra(ci)}
                    className="text-muted-foreground hover:text-destructive"
                    aria-label={t(`Remove custom extra ${ci + 1}`, `Retirer l'extra libre ${ci + 1}`)}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
              {item.custom_extras.length < MAX_CUSTOM_EXTRAS && (
                <button
                  type="button"
                  onClick={() => set({ custom_extras: [...item.custom_extras, { label: "", amount: "" }] })}
                  className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" /> {t("Add an extra", "Ajouter un extra")}
                </button>
              )}
            </div>
          </div>
        )}
        {isCake && needs.ribbon && renderOptionColours(t("Ribbon colour", "Couleur des rubans"), RIBBON_COLOURS, item.ribbon_color, (v) => set({ ribbon_color: v }), true)}
        {isCake && needs.butterfly && renderOptionColours(t("Butterfly colour", "Couleur du papillon"), BUTTERFLY_COLOURS, item.butterfly_color, (v) => set({ butterfly_color: v }), true)}
        {isCake && needs.glitter && renderOptionColours(t("Glitter colour", "Couleur des paillettes"), glitterChoices(needs), item.glitter_color, (v) => set({ glitter_color: v }), true)}
        {isCake && needs.glitterCherries && renderOptionColours(t("Glitter cherries colour", "Couleur des cerises pailletées"), GLITTER_CHERRIES_COLOURS, item.glitter_cherries_color, (v) => set({ glitter_cherries_color: v }), false)}
        {isCake && needs.inside && renderOptionColours(t("Inside colour", "Couleur intérieure"), INSIDE_COLOURS, item.inside_color, (v) => set({ inside_color: v }), true, (c) => c.id)}
        {isCake && (
          <>
            <div>
              <label className={label} htmlFor={`${item.key}-base`}>{t("Base colour", "Couleur de base")}</label>
              {renderColourSelect(`${item.key}-base`, item.base_color, (v) => set({ base_color: v }))}
            </div>
            <div className="md:col-span-2">
              <label className={label}>{t("Decoration colours (several possible)", "Couleurs de décoration (plusieurs possibles)")}</label>
              {renderColourChips()}
            </div>
            {item.design === ROSES_STYLE && renderOptionColours(t("Roses colour", "Couleur des roses"), coloursWithPicked([rosesColourOf(item.decoration_color)]), rosesColourOf(item.decoration_color), (v) => set({ decoration_color: withRosesColour(item.decoration_color, v) }), true, (c) => c.id)}
            <div>
              <label className={label}>{t("Text on the cake", "Texte sur le gâteau")}</label>
              <input value={item.cake_text} onChange={(e) => set({ cake_text: e.target.value })} className={field} maxLength={60} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={label} htmlFor={`${item.key}-tc`}>{t("Text colour", "Couleur du texte")}</label>
                {renderColourSelect(`${item.key}-tc`, item.text_color, (v) => set({ text_color: v }), GOLD_TEXT_EXTRA)}
              </div>
              <div>
                <label className={label}>{t("Text style", "Style du texte")}</label>
                <select value={item.text_style} onChange={(e) => set({ text_style: e.target.value })} className={field}>
                  <option value="normal">{t("Normal", "Normal")}</option>
                  <option value="uppercase">{t("Capitals", "Majuscules")}</option>
                  <option value="cursive">{t("Cursive", "Cursive")}</option>
                </select>
              </div>
            </div>
          </>
        )}

        {/* Dot Cakes */}
        {item.product === "dot_cakes" && (
          <>
            <div>
              <label className={label}>{t("Pack", "Pack")}</label>
              <select
                value={item.size ?? ""}
                onChange={(e) => {
                  const p = catalog.dotCakes.packs.find((x) => x.id === e.target.value);
                  set({ size: e.target.value, flavors: item.flavors.slice(0, p?.flavours ?? 0) });
                }}
                className={field}
              >
                <option value="">{t("Choose…", "Choisir…")}</option>
                {catalog.dotCakes.packs.map((p) => <option key={p.id} value={p.id}>{labelSize(p.id, l)} — {p.flavours} {t("flavours", "parfums")}</option>)}
              </select>
            </div>
            {pack && (
              <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {Array.from({ length: pack.flavours }, (_, fi) => (
                  <select
                    key={fi}
                    value={item.flavors[fi] ?? ""}
                    onChange={(e) => {
                      const next = Array.from({ length: pack.flavours }, (_, j) => item.flavors[j] ?? "");
                      next[fi] = e.target.value;
                      set({ flavors: next.filter(Boolean) });
                    }}
                    className={field}
                    aria-label={`${t("Flavour", "Parfum")} ${fi + 1}`}
                  >
                    <option value="">{t("Flavour", "Parfum")} {fi + 1}…</option>
                    {flavours.map((f) => <option key={f.id} value={f.id} disabled={item.flavors.includes(f.id) && item.flavors[fi] !== f.id}>{f.name}</option>)}
                  </select>
                ))}
              </div>
            )}
          </>
        )}

        {/* Workshop */}
        {item.product === "workshop" && (
          <>
            <div className="md:col-span-2">
              <label className={label}>{t("Session", "Session")}</label>
              <select value={item.workshop_session_id ?? ""} onChange={(e) => set({ workshop_session_id: e.target.value || null })} className={field}>
                <option value="">{t("Choose…", "Choisir…")}</option>
                {catalog.workshops.map((s) => (
                  <option key={s.id} value={s.id} disabled={!s.isOpen}>
                    {s.date} {s.time ?? ""} — {s.type === "paint" ? t("Paint", "Peinture") : s.type === "piping" ? t("Piping", "Pochage") : "Signature"} — CHF {s.unitPrice} — {s.remainingSeats} {t("seats left", "places restantes")}{!s.isOpen ? ` (${t("closed", "fermée")})` : ""}
                  </option>
                ))}
              </select>
              {quote?.workshop?.nearlyFull && (
                <p className="mt-1 text-xs text-amber-800 inline-flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {t("Session almost full — seats are only reserved when the order is marked as paid.", "Session presque complète — les places ne sont réservées qu'au moment de « Marquer comme payée ».")}
                </p>
              )}
            </div>
            <div>
              <label className={label}>{t("Seats", "Places")}</label>
              <input type="number" min={1} value={item.workshop_participants ?? 1} onChange={(e) => setParticipants(Number(e.target.value))} className={field} />
            </div>
            {/* 15.12.2026 : places offertes (concours, collaboration…) — comptées dans la session et la Production, à CHF 0. */}
            <div data-testid="offered-seats">
              <label className={label}>{t("Offered seats", "Places offertes")}</label>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={0}
                  max={Number(item.workshop_participants) || 1}
                  value={offeredSeatsOf(item.free_options, item.workshop_participants)}
                  onChange={(e) => {
                    const n = Math.max(0, Math.min(Number(e.target.value) || 0, Number(item.workshop_participants) || 1));
                    set({ free_options: withOfferedSeats(n), offered_reason: n > 0 ? item.offered_reason ?? null : null });
                  }}
                  className={cn(field, "w-20")}
                />
                {offeredSeatsOf(item.free_options, item.workshop_participants) > 0 && (
                  <select value={item.offered_reason ?? ""} onChange={(e) => set({ offered_reason: e.target.value || null })} className={field} aria-label={t("Reason", "Raison")}>
                    <option value="">{t("Reason?", "Raison ?")}</option>
                    {OFFERED_SEAT_REASONS.map((r) => <option key={r.id} value={r.id}>{t(r.en, r.fr)}</option>)}
                  </select>
                )}
              </div>
            </div>
            <div className="md:col-span-2">
              <label className={label}>{t("Sponge per participant", "Génoise par participant")}</label>
              <div className="flex flex-wrap gap-2">
                {item.workshop_sponge_choices.map((c, ci) => (
                  <select
                    key={ci}
                    value={c}
                    onChange={(e) => {
                      const next = [...item.workshop_sponge_choices];
                      next[ci] = e.target.value;
                      set({ workshop_sponge_choices: next });
                    }}
                    className={cn(field, "w-auto")}
                    aria-label={`${t("Participant", "Participant")} ${ci + 1}`}
                  >
                    <option value="vanilla">{ci + 1}. {t("Vanilla", "Vanille")}</option>
                    <option value="chocolate">{ci + 1}. {t("Chocolate", "Chocolat")}</option>
                  </select>
                ))}
              </div>
            </div>
            {session?.type === "piping" && (
              <div className="md:col-span-2" data-testid="piping-colours">
                <label className={label}>{t("Base colour per participant (Piping)", "Couleur de base par participant (Pochage)")}<span className="text-destructive"> *</span></label>
                <div className="flex flex-wrap gap-2">
                  {Array.from({ length: Number(item.workshop_participants) || 1 }, (_, ci) => (
                    <select
                      key={ci}
                      value={item.workshop_base_colors?.[ci] ?? ""}
                      onChange={(e) => {
                        const n = Number(item.workshop_participants) || 1;
                        const next = Array.from({ length: n }, (_, k) => item.workshop_base_colors?.[k] ?? "");
                        next[ci] = e.target.value;
                        set({ workshop_base_colors: next });
                      }}
                      className={cn(field, "w-auto")}
                      aria-label={`${t("Colour", "Couleur")} ${ci + 1}`}
                    >
                      <option value="">{ci + 1}. {t("Colour?", "Couleur ?")}</option>
                      {coloursWithPicked([item.workshop_base_colors?.[ci] ?? ""]).map((c) => <option key={c.id} value={c.id}>{ci + 1}. {c.name}</option>)}
                    </select>
                  ))}
                </div>
              </div>
            )}
            <div className="md:col-span-2 flex flex-wrap gap-4 text-sm">
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={item.workshop_has_minor} onChange={(e) => set({ workshop_has_minor: e.target.checked, workshop_minor_consent_confirmed: e.target.checked && item.workshop_minor_consent_confirmed })} />
                {t("A participant is a minor", "Un participant est mineur")}
              </label>
              {item.workshop_has_minor && (
                <label className="inline-flex items-center gap-1.5">
                  <input type="checkbox" checked={item.workshop_minor_consent_confirmed} onChange={(e) => set({ workshop_minor_consent_confirmed: e.target.checked })} />
                  {t("Legal representative's consent confirmed", "Accord du représentant légal confirmé")}
                </label>
              )}
            </div>
          </>
        )}

        {/* Standalone candle */}
        {item.product === "candles" && (
          <div className="md:col-span-2">
            <label className={label}>{t("Candle", "Bougie")}</label>
            {item.candles.length === 0 ? (
              <button type="button" onClick={() => set({ candles: [{ id: catalog.candles.catalogue[0]?.id ?? catalog.candles.numberCandleId, quantity: 1, hasPack: false }] })} className="text-xs text-primary hover:underline">
                + {t("Choose the candle", "Choisir la bougie")}
              </button>
            ) : renderCandles()}
          </div>
        )}

        {/* Candles on a cake / kit / Dot Cakes */}
        {(isCake || item.product === "diy_kit" || item.product === "dot_cakes") && (
          <div className="md:col-span-2">
            <label className={label}>{t("Candles", "Bougies")}</label>
            {renderCandles()}
          </div>
        )}

        {/* Date group — only needed when the order has several dates; with a
            single date every product is attached to it automatically. */}
        {item.product !== "workshop" && dateGroups.length > 1 && (
          <div className="md:col-span-2">
            <label className={label}>{t("Picked up / delivered on", "Livré / retiré le")}</label>
            <select value={item.dateKey ?? ""} onChange={(e) => set({ dateKey: e.target.value || null })} className={field}>
              <option value="">{t("Choose one of the dates (section 3)…", "Choisir une des dates (section 3)…")}</option>
              {dateGroups.map((g, gi) => (
                <option key={g.key} value={g.key}>
                  {g.date ? g.date.split("-").reverse().join(".") : `${t("Date", "Date")} ${gi + 1} (${t("no day chosen yet", "jour pas encore choisi")})`} · {g.deliveryMethod === "delivery" ? t("Delivery", "Livraison") : t("Pickup", "Retrait")}{g.slot ? ` · ${g.slot}` : ""}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Notes + images */}
        <div>
          <label className={label}>{t("Note visible to the customer", "Note visible par le client")}</label>
          <textarea value={item.item_comment} onChange={(e) => set({ item_comment: e.target.value })} rows={2} className={field} />
        </div>
        <div>
          <label className={cn(label, "text-primary")}>{t("Internal note (never shown to the customer)", "Note interne (jamais montrée au client)")}</label>
          <textarea value={item.internal_notes} onChange={(e) => set({ internal_notes: e.target.value })} rows={2} className={cn(field, "border-primary/40")} />
        </div>
        <div className="md:col-span-2">
          <label className={label}>{t("Reference images", "Images de référence")}</label>
          <div className="flex flex-wrap gap-2 items-center">
            {item.reference_images.map((url, ii) => (
              <div key={url} className="relative w-16 h-16 border border-border overflow-hidden">
                <img src={url} alt="" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => set({ reference_images: item.reference_images.filter((_, j) => j !== ii) })}
                  className="absolute top-0 right-0 bg-background/90 p-0.5"
                  aria-label={t("Remove image", "Retirer l'image")}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
            <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className="w-16 h-16 border border-dashed border-border flex items-center justify-center text-muted-foreground hover:border-primary/50">
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-5 h-5" />}
            </button>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => upload(e.target.files)} />
          </div>
          {uploadError && <p className="text-xs text-destructive mt-1">{uploadError}</p>}
        </div>
      </div>
    </div>
  );
};
