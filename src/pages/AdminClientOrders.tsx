import { useMemo, useState } from "react";
import { Check } from "lucide-react";
import AdminLayout from "@/components/admin/AdminLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

import bentoGallery from "@/assets/bento-gallery-1.jpg";
import dotGallery from "@/assets/dot-gallery-1.jpg";
import rectangleRaspberries from "@/assets/rectangle-raspberries.jpg";
import boxBento from "@/assets/box-bento.jpg";
import boxRetro from "@/assets/box-retro.jpg";
import boxMedium from "@/assets/box-medium.jpg";
import boxLarge from "@/assets/box-large.jpg";
import catHeartBomb from "@/assets/catalog-heart-bomb.png";
import catRoses from "@/assets/catalog-roses.png";
import catButterfly from "@/assets/catalog-butterfly.png";
import catRetro from "@/assets/catalog-retro-vintage.png";
import catRainbow from "@/assets/catalog-rainbow.png";
import catShag from "@/assets/catalog-shag-cake.png";
import printedPicture from "@/assets/printed-picture-1.jpg";
import candleHeart from "@/assets/candle-heart.jpg";
import candleCherry from "@/assets/candle-cherry.jpg";
import candleGold from "@/assets/candle-gold-spiral.png";
import candleBlueOmbre from "@/assets/candle-blue-ombre.jpg";
import candlePinkOmbre from "@/assets/candle-pink-ombre.jpg";
import candleRainbow from "@/assets/candle-rainbow.png";
import candleDaisy from "@/assets/candle-daisy.png";
import candleChampagne from "@/assets/candle-champagne-spiral.png";
import candleBlueCar from "@/assets/candle-blue-car.jpg";
import candlePinkCar from "@/assets/candle-pink-car.png";
import candlePuppy from "@/assets/candle-puppy.jpg";

// « Menu pour client » : parcours de commande guidé en 10 étapes, affiché
// dans l'admin avec le style du site (couleurs, typo, boutons).
// Maquette pour l'instant : rien n'est enregistré ni envoyé.

const STEPS = ["Produit", "Taille", "Forme", "Goût", "Design", "Couleurs", "Bougies", "Date", "Contact", "Résumé"];

const PRODUCTS = [
  { id: "bento", name: "Bento / Medium / Large", sub: "Gâteau classique individuel ou groupe", price: "dès CHF 40", img: bentoGallery },
  { id: "rectangle", name: "Gâteau Rectangle", sub: "Grand format événement / entreprise", price: "dès CHF 450", img: rectangleRaspberries },
  { id: "dot_cakes", name: "Dot Cakes", sub: "Petits gâteaux assortis en pack", price: "dès CHF 48", img: dotGallery },
];

const SIZES = [
  { id: "bento", name: "Bento", desc: "Jusqu'à 4 personnes · Format individuel", price: 40, img: boxBento },
  { id: "retro", name: "Retro Box", desc: "Jusqu'à 4 personnes · Boîte rétro", price: 40, img: boxRetro },
  { id: "medium", name: "Medium", desc: "Jusqu'à 8 personnes", price: 85, img: boxMedium },
  { id: "large", name: "Large", desc: "Jusqu'à 16 personnes · Idéal pour fêtes", price: 165, img: boxLarge },
];
const HEART_PRICE: Record<string, number> = { bento: 3, retro: 3, medium: 5, large: 5 };

const FLAVOURS: { group: string; items: string[] }[] = [
  { group: "Classiques", items: ["Vanille", "Red Velvet", "Chocolat"] },
  { group: "Spéciaux", items: ["Chocolate Lovers", "Dark Berrylicious", "White Berrylicious", "Caramel Beurre Salé", "Lemon Curd"] },
  { group: "Deluxe", items: ["Tiramisu", "Praline Obsession", "Pistachio Lovers", "Passion Fruit", "Choco × Berrylicious"] },
  { group: "Sans gluten", items: ["Vanille GF", "Chocolat GF", "Pistache GF"] },
];

const DESIGNS = [
  { id: "normal-no-border", name: "Normal sans bordure", price: 0, img: bentoGallery, contain: false },
  { id: "normal-border", name: "Normal avec bordure", price: 0, img: dotGallery, contain: false },
  { id: "heart-bomb", name: "Heart Bomb", price: 3, img: catHeartBomb, contain: true },
  { id: "roses-please", name: "Roses Please", price: 3, img: catRoses, contain: true },
  { id: "butterfly", name: "Butterfly", price: 8, img: catButterfly, contain: true },
  { id: "retro-vintage", name: "Rétro / Vintage", price: 6, img: catRetro, contain: true },
  { id: "rainbow", name: "Rainbow", price: 5, img: catRainbow, contain: true },
  { id: "shag-cake", name: "Shag Cake", price: 5, img: catShag, contain: true },
  { id: "printed-picture", name: "Photo imprimée", price: 15, img: printedPicture, contain: false },
];

const COLORS = [
  { n: "Blanc", c: "#FFFFFF" }, { n: "Crème", c: "#FFF8E7" }, { n: "Rose pastel", c: "#FFE4EC" },
  { n: "Rose", c: "#FFC0CB" }, { n: "Rose foncé", c: "#DE4489" }, { n: "Rouge", c: "#CB2A1D" },
  { n: "Jaune pastel", c: "#FDFD96" }, { n: "Jaune", c: "#FFD700" }, { n: "Vert pastel", c: "#87C895" },
  { n: "Vert", c: "#429356" }, { n: "Bleu pastel", c: "#C7E4F8" }, { n: "Bleu ciel", c: "#70B8EC" },
  { n: "Bleu", c: "#3C88C9" }, { n: "Lavande", c: "#E6E6FA" }, { n: "Prune", c: "#8E4585" },
  { n: "Marron", c: "#C4A484" }, { n: "Noir", c: "#000000" },
];

const CANDLES = [
  { n: "Cœur", img: candleHeart }, { n: "Cerise", img: candleCherry }, { n: "Spirale or", img: candleGold },
  { n: "Bleu ombré", img: candleBlueOmbre }, { n: "Rose ombré", img: candlePinkOmbre }, { n: "Arc-en-ciel", img: candleRainbow },
  { n: "Marguerite", img: candleDaisy }, { n: "Champagne", img: candleChampagne }, { n: "Voiture bleue", img: candleBlueCar },
  { n: "Voiture rose", img: candlePinkCar }, { n: "Chiot", img: candlePuppy },
];
const CANDLE_PRICE = 4;
const NUMBER_PRICE = 2;
const FRUIT_PRICE = 5;

const SLOTS = ["10:00", "11:00", "12:00", "14:00", "15:00", "16:00", "17:00"];
const DOW = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];
const MON = ["jan", "fév", "mar", "avr", "mai", "jun", "jul", "aoû", "sep", "oct", "nov", "déc"];

const selectedBox = "border-primary ring-1 ring-primary/30";
const idleBox = "border-border hover:border-primary/60";

const Choice = ({ selected, onClick, className, children }: { selected: boolean; onClick: () => void; className?: string; children: React.ReactNode }) => (
  <button type="button" onClick={onClick} aria-pressed={selected}
    className={cn("relative border bg-background text-left transition-colors", selected ? selectedBox : idleBox, className)}>
    {children}
  </button>
);

const Tick = () => (
  <span className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
    <Check className="h-3 w-3" strokeWidth={3} />
  </span>
);

const Label = ({ children }: { children: React.ReactNode }) => (
  <p className="mb-2 text-xs font-semibold uppercase tracking-[0.09em] text-muted-foreground">{children}</p>
);

const AdminClientOrders = () => {
  const [step, setStep] = useState(1);
  const [done, setDone] = useState(false);

  const [product, setProduct] = useState("");
  const [size, setSize] = useState("");
  const [heart, setHeart] = useState<boolean | null>(null);
  const [flavour, setFlavour] = useState("");
  const [design, setDesign] = useState("");
  const [baseCol, setBaseCol] = useState("");
  const [decoCol, setDecoCol] = useState("");
  const [text, setText] = useState("");
  const [fruit, setFruit] = useState(false);
  const [candle, setCandle] = useState("");
  const [nums, setNums] = useState<string[]>([]);
  const [date, setDate] = useState("");
  const [slot, setSlot] = useState("");
  const [prenom, setPrenom] = useState("");
  const [nom, setNom] = useState("");
  const [tel, setTel] = useState("");
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");

  const days = useMemo(() => {
    const today = new Date();
    return Array.from({ length: 14 }, (_, i) => {
      const d = new Date(today);
      d.setDate(today.getDate() + i + 2);
      const dow = d.getDay();
      return {
        key: d.toISOString().slice(0, 10), dow: DOW[dow], num: d.getDate(), mon: MON[d.getMonth()],
        closed: dow === 1 || dow === 2,
        full: d.toLocaleDateString("fr-CH", { weekday: "long", day: "numeric", month: "long" }),
      };
    });
  }, []);

  const sizeObj = SIZES.find((s) => s.id === size);
  const designObj = DESIGNS.find((d) => d.id === design);
  const heartPrice = heart ? HEART_PRICE[size] ?? 3 : 0;
  const total =
    (sizeObj?.price ?? 0) + heartPrice + (designObj?.price ?? 0) + (candle ? CANDLE_PRICE : 0) +
    nums.length * NUMBER_PRICE + (fruit ? FRUIT_PRICE : 0);
  const totalLabel = total > 0 ? `CHF ${total}` : "CHF —";
  const dayObj = days.find((d) => d.key === date);

  const canContinue: Record<number, boolean> = {
    1: !!product, 2: !!size, 3: heart !== null, 4: !!flavour, 5: !!design, 6: true, 7: true,
    8: !!date && !!slot, 9: !!(prenom.trim() && nom.trim() && tel.trim() && email.trim()), 10: true,
  };

  const reset = () => {
    setProduct(""); setSize(""); setHeart(null); setFlavour(""); setDesign(""); setBaseCol(""); setDecoCol("");
    setText(""); setFruit(false); setCandle(""); setNums([]); setDate(""); setSlot("");
    setPrenom(""); setNom(""); setTel(""); setEmail(""); setNote(""); setDone(false); setStep(1);
  };

  const toggleNum = (n: string) => setNums((p) => (p.includes(n) ? p.filter((x) => x !== n) : [...p, n].sort()));

  const summary: [string, string][] = [
    ["Client", `${prenom} ${nom}`],
    ["Téléphone", tel || "—"],
    ["E-mail", email || "—"],
    ["Produit", PRODUCTS.find((p) => p.id === product)?.name ?? "—"],
    ["Taille", sizeObj ? `${sizeObj.name} · CHF ${sizeObj.price}` : "—"],
    ["Forme", heart === null ? "—" : heart ? `Cœur (+CHF ${heartPrice})` : "Rond"],
    ["Parfum", flavour || "—"],
    ["Design", designObj ? `${designObj.name}${designObj.price ? ` (+CHF ${designObj.price})` : ""}` : "—"],
    ["Couleur base", baseCol || "—"],
    ["Couleur déco", decoCol || "—"],
    ["Texte", text.trim() || "Aucun"],
    ["Fruits frais", fruit ? `Oui (+CHF ${FRUIT_PRICE})` : "Non"],
    ["Bougie", candle ? `${candle} (+CHF ${CANDLE_PRICE})` : "Non"],
    ["Chiffres", nums.length ? `${nums.join(", ")} (+CHF ${nums.length * NUMBER_PRICE})` : "Aucun"],
    ["Retrait", dayObj?.full ?? "—"],
    ["Heure", slot || "—"],
    ...(note.trim() ? ([["Note", note.trim()]] as [string, string][]) : []),
  ];

  const SummaryBlock = () => (
    <div className="border border-border bg-background px-4 py-3">
      {summary.map(([k, v]) => (
        <div key={k} className="flex items-start justify-between gap-3 border-b border-border py-1.5 text-sm last:border-b-0">
          <span className="shrink-0 text-muted-foreground">{k}</span>
          <span className="text-right font-semibold">{v}</span>
        </div>
      ))}
    </div>
  );

  const Nav = ({ next = "Continuer →", ticker = true }: { next?: string; ticker?: boolean }) => (
    <>
      <div className="mt-6 flex gap-2">
        {step > 1 && (
          <Button type="button" variant="outline" onClick={() => setStep(step - 1)}>← Retour</Button>
        )}
        <Button type="button" className="flex-1" disabled={!canContinue[step]} onClick={() => setStep(step + 1)}>{next}</Button>
      </div>
      {ticker && (
        <p className="mt-3 text-center text-sm text-muted-foreground">
          Total en cours : <strong className="font-serif text-lg text-primary">{totalLabel}</strong>
        </p>
      )}
    </>
  );

  const Title = ({ children }: { children: React.ReactNode }) => (
    <>
      <p className="font-serif text-xs font-semibold uppercase tracking-[0.15em] text-primary">Étape {step} sur 10</p>
      <h2 className="mb-4 font-serif text-2xl font-semibold leading-tight">{children}</h2>
    </>
  );

  return (
    <AdminLayout>
      <div className="mx-auto max-w-[660px] px-3 py-4 lg:py-6">
        {/* En-tête */}
        <header className="mb-5 border-b border-border pb-4 text-center">
          <p className="font-serif text-base font-medium uppercase tracking-[0.18em] text-muted-foreground">Mini Cake Corner</p>
          <h1 className="font-serif text-3xl font-semibold leading-tight">Configurer ma commande</h1>
          <p className="mt-1 text-sm text-muted-foreground">Suivez les étapes pour créer votre gâteau sur mesure</p>
        </header>

        {/* Étapes */}
        <nav className="mb-5 flex items-start overflow-x-auto [scrollbar-width:none]" aria-label="Étapes">
          {STEPS.map((label, i) => {
            const n = i + 1;
            const reached = done || n <= step;
            return (
              <div key={label} className="relative flex min-w-[52px] flex-none flex-col items-center gap-1">
                {n < STEPS.length && (
                  <span className={cn("absolute left-1/2 top-[10px] h-0.5 w-full", done || n < step ? "bg-primary" : "bg-border")} />
                )}
                <span className={cn(
                  "relative z-10 flex h-5 w-5 items-center justify-center rounded-full text-[0.65rem] font-bold text-card",
                  reached ? "bg-primary" : "bg-border", !done && n === step && "scale-125",
                )}>{n}</span>
                <span className={cn("whitespace-nowrap text-[0.6rem] font-semibold uppercase tracking-wide", reached ? "text-primary" : "text-border")}>{label}</span>
              </div>
            );
          })}
        </nav>

        <section className="border border-border bg-card p-5 shadow-sm">
          {done ? (
            <div className="text-center">
              <div className="mb-2 text-4xl">🎉</div>
              <h2 className="font-serif text-3xl font-semibold">Commande enregistrée !</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Merci <strong>{prenom}</strong> ! Votre demande a bien été transmise à l'équipe.<br />
                Vous recevrez une confirmation par SMS / e-mail sous peu.
              </p>
              <div className="my-5 text-left"><SummaryBlock /></div>
              <div className="flex items-center justify-between px-1">
                <span className="font-serif text-base font-semibold uppercase tracking-wider text-muted-foreground">Total</span>
                <span className="font-serif text-3xl font-bold text-primary">{totalLabel}</span>
              </div>
              <div className="my-4 border-t border-border" />
              <p className="text-sm font-semibold">💳 Paiement en ligne sécurisé</p>
              <p className="mb-3 text-sm text-muted-foreground">Réglez votre commande facilement via ce lien sécurisé :</p>
              <Button type="button" className="w-full" size="lg" disabled>🔒 Payer ma commande · {totalLabel}</Button>
              <p className="mt-2 text-xs text-muted-foreground">Lien valable 48h · Paiement sécurisé via Stripe · Carte / TWINT / PostFinance</p>
              <Button type="button" variant="outline" className="mt-5 w-full" onClick={reset}>+ Nouvelle commande</Button>
            </div>
          ) : (
            <>
              {step === 1 && (
                <>
                  <Title>Quel type de gâteau ?</Title>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {PRODUCTS.map((p) => (
                      <Choice key={p.id} selected={product === p.id} onClick={() => setProduct(p.id)} className="flex flex-col overflow-hidden">
                        <img src={p.img} alt={p.name} className="h-[140px] w-full object-cover" />
                        <span className="flex flex-col gap-0.5 p-3">
                          <span className="font-serif text-base font-semibold leading-tight">{p.name}</span>
                          <span className="text-xs text-muted-foreground">{p.sub}</span>
                          <span className="mt-0.5 text-xs font-bold text-primary">{p.price}</span>
                        </span>
                        {product === p.id && <Tick />}
                      </Choice>
                    ))}
                  </div>
                  <Nav ticker={false} />
                </>
              )}

              {step === 2 && (
                <>
                  <Title>Quelle taille ?</Title>
                  <div className="flex flex-col gap-2">
                    {SIZES.map((s) => (
                      <Choice key={s.id} selected={size === s.id} onClick={() => setSize(s.id)} className="flex items-stretch overflow-hidden">
                        <img src={s.img} alt={s.name} className="h-[72px] w-[72px] shrink-0 object-cover" />
                        <span className="flex min-w-0 flex-1 flex-col justify-center px-3 py-2">
                          <span className="font-serif text-lg font-semibold leading-tight">{s.name}</span>
                          <span className="text-xs text-muted-foreground">{s.desc}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2 pr-3">
                          <span className="font-bold text-primary">CHF {s.price}</span>
                          <span className={cn("flex h-5 w-5 items-center justify-center rounded-full border-2", size === s.id ? "border-primary bg-primary text-primary-foreground" : "border-border")}>
                            {size === s.id && <Check className="h-3 w-3" strokeWidth={3} />}
                          </span>
                        </span>
                      </Choice>
                    ))}
                  </div>
                  <Nav ticker={false} />
                </>
              )}

              {step === 3 && (
                <>
                  <Title>Quelle forme ?</Title>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { v: false, name: "Rond", sub: "La forme classique", price: "Inclus", icon: "⭕" },
                      { v: true, name: "Cœur", sub: "Parfait pour les occasions spéciales", price: `+ CHF ${HEART_PRICE[size] ?? 3}`, icon: "❤️" },
                    ].map((s) => (
                      <Choice key={s.name} selected={heart === s.v} onClick={() => setHeart(s.v)} className="flex flex-col overflow-hidden">
                        <span className="flex h-[140px] items-center justify-center bg-muted text-6xl">{s.icon}</span>
                        <span className="flex flex-col gap-0.5 p-3">
                          <span className="font-serif text-base font-semibold">{s.name}</span>
                          <span className="text-xs text-muted-foreground">{s.sub}</span>
                          <span className="mt-0.5 text-xs font-bold text-primary">{s.price}</span>
                        </span>
                        {heart === s.v && <Tick />}
                      </Choice>
                    ))}
                  </div>
                  <Nav />
                </>
              )}

              {step === 4 && (
                <>
                  <Title>Quel parfum ?</Title>
                  {FLAVOURS.map((g) => (
                    <div key={g.group}>
                      <p className="mb-2 mt-4 border-b border-border pb-1.5 font-serif text-base italic text-muted-foreground">{g.group}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {g.items.map((f) => (
                          <button key={f} type="button" onClick={() => setFlavour(f)}
                            className={cn("border px-3 py-1.5 text-sm font-medium transition-colors",
                              flavour === f ? "border-primary bg-primary/10 font-semibold text-primary" : "border-border bg-background hover:border-primary/60")}>
                            {f}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                  <Nav />
                </>
              )}

              {step === 5 && (
                <>
                  <Title>Quel design ?</Title>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {DESIGNS.map((d) => (
                      <Choice key={d.id} selected={design === d.id} onClick={() => setDesign(d.id)} className="flex flex-col overflow-hidden">
                        <img src={d.img} alt={d.name} className={cn("h-[120px] w-full bg-muted", d.contain ? "object-contain p-1.5" : "object-cover")} />
                        <span className="flex flex-col gap-0.5 p-3">
                          <span className="font-serif text-base font-semibold leading-tight">{d.name}</span>
                          <span className="text-xs font-bold text-primary">{d.price ? `+ CHF ${d.price}` : "Inclus"}</span>
                        </span>
                        {design === d.id && <Tick />}
                      </Choice>
                    ))}
                  </div>
                  <Nav />
                </>
              )}

              {step === 6 && (
                <>
                  <Title>Couleurs &amp; texte</Title>
                  {([["Couleur de base du gâteau", baseCol, setBaseCol], ["Couleur des décorations", decoCol, setDecoCol]] as const).map(([label, val, set]) => (
                    <div key={label} className="mb-4">
                      <Label>{label}</Label>
                      <div className="flex flex-wrap gap-1.5">
                        {COLORS.map((c) => (
                          <button key={c.n} type="button" onClick={() => set(c.n)}
                            className={cn("flex items-center gap-1.5 border py-1 pl-1.5 pr-2.5 text-xs font-medium transition-colors",
                              val === c.n ? "border-primary bg-muted" : "border-border bg-background hover:border-primary/60")}>
                            <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/10" style={{ background: c.c }} />
                            {c.n}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                  <div className="my-4 border-t border-border" />
                  <div className="mb-4 space-y-1.5">
                    <Label>Texte sur le gâteau <span className="font-normal normal-case tracking-normal">(optionnel)</span></Label>
                    <Input value={text} maxLength={40} onChange={(e) => setText(e.target.value)} placeholder="ex. Joyeux anniversaire Sophie" />
                    <p className="text-xs text-muted-foreground">40 caractères max. Laisser vide si pas de texte.</p>
                  </div>
                  <div>
                    <Label>Supplément fruits frais 🫐</Label>
                    <label className="flex cursor-pointer items-center gap-3 text-sm text-muted-foreground">
                      <input type="checkbox" checked={fruit} onChange={(e) => setFruit(e.target.checked)} className="h-4 w-4 accent-[hsl(var(--primary))]" />
                      <span>Framboises ou myrtilles fraîches · <strong className="text-primary">+ CHF {FRUIT_PRICE}</strong></span>
                    </label>
                  </div>
                  <Nav />
                </>
              )}

              {step === 7 && (
                <>
                  <Title>Bougies 🕯️</Title>
                  <p className="mb-4 text-sm text-muted-foreground">Optionnel — passez cette étape si vous n'en voulez pas.</p>
                  <Label>Type de bougie</Label>
                  <div className="mb-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {CANDLES.map((c) => (
                      <Choice key={c.n} selected={candle === c.n} onClick={() => setCandle(candle === c.n ? "" : c.n)} className="overflow-hidden text-center">
                        <img src={c.img} alt={c.n} className="h-[72px] w-full bg-card object-contain p-1" />
                        <span className="block px-1 pb-1.5 pt-1 text-xs font-medium leading-tight">{c.n}</span>
                        {candle === c.n && <Tick />}
                      </Choice>
                    ))}
                  </div>
                  <div className="my-4 border-t border-border" />
                  <Label>Chiffres à ajouter <span className="font-normal normal-case tracking-normal">(optionnel · CHF {NUMBER_PRICE} par chiffre)</span></Label>
                  <div className="flex flex-wrap gap-1.5">
                    {"0123456789".split("").map((n) => (
                      <button key={n} type="button" onClick={() => toggleNum(n)}
                        className={cn("flex h-10 w-10 items-center justify-center border font-serif text-lg font-bold transition-colors",
                          nums.includes(n) ? "border-primary bg-primary/10 text-primary" : "border-border bg-background hover:border-primary/60")}>
                        {n}
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 min-h-[1.3rem] text-sm text-muted-foreground">
                    {nums.length ? `Chiffres sélectionnés : ${nums.join(", ")} · +CHF ${nums.length * NUMBER_PRICE}` : ""}
                  </p>
                  <Nav />
                </>
              )}

              {step === 8 && (
                <>
                  <Title>Date de retrait</Title>
                  <Label>Choisissez votre jour</Label>
                  <div className="mb-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {days.map((d) => (
                      <button key={d.key} type="button" disabled={d.closed} onClick={() => setDate(d.key)}
                        className={cn("flex flex-col items-center border px-1 py-2 transition-colors disabled:cursor-not-allowed disabled:opacity-35",
                          date === d.key ? selectedBox : idleBox, "bg-background")}>
                        <span className="text-[0.65rem] font-bold uppercase tracking-wide text-muted-foreground">{d.dow}</span>
                        <span className={cn("font-serif text-xl font-semibold", date === d.key && "text-primary")}>{d.num}</span>
                        <span className="text-[0.7rem] text-muted-foreground">{d.mon}</span>
                      </button>
                    ))}
                  </div>
                  <Label>Heure de retrait</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {SLOTS.map((s) => (
                      <button key={s} type="button" onClick={() => setSlot(s)}
                        className={cn("border px-3 py-1.5 text-sm transition-colors",
                          slot === s ? "border-primary bg-primary/10 font-semibold text-primary" : "border-border bg-background hover:border-primary/60")}>
                        {s}
                      </button>
                    ))}
                  </div>
                  <Nav />
                </>
              )}

              {step === 9 && (
                <>
                  <Title>Vos coordonnées</Title>
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5"><Label>Prénom *</Label><Input value={prenom} onChange={(e) => setPrenom(e.target.value)} placeholder="Sophie" /></div>
                      <div className="space-y-1.5"><Label>Nom *</Label><Input value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Dupont" /></div>
                    </div>
                    <div className="space-y-1.5"><Label>Téléphone *</Label><Input type="tel" value={tel} onChange={(e) => setTel(e.target.value)} placeholder="+41 79 000 00 00" /></div>
                    <div className="space-y-1.5"><Label>E-mail *</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="sophie@exemple.ch" /></div>
                    <div className="space-y-1.5">
                      <Label>Note / message <span className="font-normal normal-case tracking-normal">(optionnel)</span></Label>
                      <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Allergies, instructions spéciales, couleurs précises…" />
                    </div>
                  </div>
                  <Nav next="Voir le résumé →" ticker={false} />
                </>
              )}

              {step === 10 && (
                <>
                  <Title>Récapitulatif de votre commande</Title>
                  <SummaryBlock />
                  <div className="flex items-center justify-between px-1 pt-3">
                    <span className="font-serif text-base font-semibold uppercase tracking-wider text-muted-foreground">Total estimé</span>
                    <span className="font-serif text-3xl font-bold text-primary">{totalLabel}</span>
                  </div>
                  <p className="mb-4 mt-1 text-center text-xs text-muted-foreground">Prix exact confirmé par l'équipe Mini Cake Corner.</p>
                  <div className="flex flex-col gap-2">
                    <Button type="button" className="w-full" onClick={() => setDone(true)}>✓ Confirmer ma commande</Button>
                    <Button type="button" variant="outline" className="w-full" onClick={() => setStep(9)}>← Modifier</Button>
                  </div>
                </>
              )}
            </>
          )}
        </section>
      </div>
    </AdminLayout>
  );
};

export default AdminClientOrders;
