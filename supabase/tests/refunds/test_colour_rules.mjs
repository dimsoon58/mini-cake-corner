// Règles de couleurs (10.12.2026, Mel). Vrai code du site
// (src/lib/colourRules.ts) et vrai code serveur (_shared/pricing.ts).
//   • Prix d'une couleur en plus : Bento/Retro 2, Medium 3, Large 4, Rectangle M 5, L 6.
//   • Shag : 3 / 4 / 5 incluses (Rectangles 5), une seule en plus (max 4 / 5 / 6).
//   • Designs à palette (Retro, Drawing, Rectangles…) : base incluse ; décor
//     1 / 2 / 3 inclus ; 5 couleurs au total base comprise.
//   • Écriture offerte si elle reprend la base ou le décor ; sinon une couleur en plus.
//   cd supabase/tests/refunds && node test_colour_rules.mjs   (esbuild)
import { build } from "esbuild";
import fs from "fs";
import path from "path";
import os from "os";

const ROOT = path.resolve(import.meta.dirname, "../..");
const SRC = path.resolve(ROOT, "../src");
let fails = 0, passes = 0;
const check = (name, cond, extra) => { if (cond) { passes++; console.log("PASS", name); } else { fails++; console.log("FAIL", name, extra !== undefined ? JSON.stringify(extra).slice(0, 400) : ""); } };
globalThis.fetch = async () => { throw new Error("réseau interdit dans ce test"); };
globalThis.Deno = { env: { get: () => undefined } };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "colours-"));
async function load(entry, name) {
  const out = path.join(tmp, `${name}.mjs`);
  await build({ entryPoints: [entry], bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "error",
    plugins: [{ name: "m", setup(b) { b.onResolve({ filter: /^(https:|npm:)/ }, () => ({ path: path.join(tmp, "empty.mjs") })); } }] });
  return import(out);
}
fs.writeFileSync(path.join(tmp, "empty.mjs"), "export default {}; export const serve = () => {}; export const createClient = () => ({});");
const server = await load(path.join(ROOT, "functions/_shared/pricing.ts"), "pricing");
const site = await load(path.join(SRC, "lib/colourRules.ts"), "rules");
const read = (p) => fs.readFileSync(p, "utf8");

const C = ["pink", "cream", "lavender", "mint-green", "yellow", "orange", "blue", "black"];
const cols = (n) => C.slice(0, n).join(", ");
const SIZES = ["bento", "retro", "medium", "large", "rectangle-40", "rectangle"];

// 1. Mêmes règles des deux côtés
check("Prix par taille : 2 / 2 / 3 / 4 / 5 / 6", JSON.stringify(site.EXTRA_COLOUR_PRICE) === JSON.stringify({ bento: 2, retro: 2, medium: 3, large: 4, "rectangle-40": 5, rectangle: 6 })
  && JSON.stringify(site.EXTRA_COLOUR_PRICE) === JSON.stringify(server.EXTRA_COLOUR_PRICE));
check("Mêmes designs à palette des deux côtés (Retro, Drawing, Rectangles…)", JSON.stringify(site.PALETTE_STYLES) === JSON.stringify(server.PALETTE_STYLES)
  && ["retro-vintage", "pearl-border-retro", "retro-ribbons-glitter", "custom-drawing", "rectangle-signature"].every((d) => site.PALETTE_STYLES.includes(d))
  && !site.PALETTE_STYLES.includes("heart-bomb") && !site.PALETTE_STYLES.includes("shag-cake"));
check("Ids : extra-colours-1 et -2 (2 en plus au maximum)", site.EXTRA_COLOUR_IDS.join() === "extra-colours-1,extra-colours-2" && server.EXTRA_COLOUR_IDS.join() === site.EXTRA_COLOUR_IDS.join());

// 2. Règles par taille
const r = (d, s) => site.colourRuleFor(d, s);
check("Shag : incluses 3/4/5/5, maximum 4/5/6/6", [["retro", 3, 4], ["medium", 4, 5], ["large", 5, 6], ["rectangle-40", 5, 6]].every(([s, i, m]) => r("shag-cake", s)?.included === i && r("shag-cake", s)?.max === m));
check("Retro : décor inclus 1/2/3, maximum 3/4/4 (5 au total avec la base)", [["retro", 1, 3], ["medium", 2, 4], ["large", 3, 4], ["rectangle", 3, 4]].every(([s, i, m]) => r("retro-vintage", s)?.included === i && r("retro-vintage", s)?.max === m));
check("Drawing en Bento : 1 incluse, 3 au maximum, CHF 2", r("custom-drawing", "bento")?.included === 1 && r("custom-drawing", "bento")?.max === 3 && r("custom-drawing", "bento")?.price === 2);
check("Heart Bomb, Normal : pas de règle", r("heart-bomb", "retro") === undefined && r("normal-with-border", "medium") === undefined);

// 3. Écriture
const ctx = (o) => ({ style: "retro-vintage", size: "retro", baseColor: "blue", decorationColor: "pink", textColor: "", cakeText: "Mila", ...o });
check("Écriture = base → offerte", !site.textColourIsNew(ctx({ textColor: "blue" })));
check("Écriture = une couleur du décor → offerte", !site.textColourIsNew(ctx({ textColor: "pink" })));
check("Écriture d'une autre couleur → une couleur en plus", site.textColourIsNew(ctx({ textColor: "black" })) && site.colourExtrasFor(ctx({ textColor: "black" })).join() === "extra-colours-1");
check("Écriture dorée : jamais comptée ici (supplément Gold à part)", !site.textColourIsNew(ctx({ textColor: "gold" })));
check("Sans texte : la couleur d'écriture ne compte pas", !site.textColourIsNew(ctx({ textColor: "black", cakeText: "" })));
check("Petit Retro, 3 couleurs de décor : nouvelle écriture refusée, écriture du gâteau permise",
  !site.textColourAllowed(ctx({ decorationColor: cols(3) }), "black") && site.textColourAllowed(ctx({ decorationColor: cols(3) }), "pink"));

// 4. Supplément et dépassement, site = serveur
const S = (d, s, k, text = "", base = "blue") => ({ style: d, size: s, baseColor: base, decorationColor: cols(k), textColor: text, cakeText: "Mila" });
const V = (o) => ({ design: o.style, size: o.size, base_color: o.baseColor, decoration_color: o.decorationColor, text_color: o.textColor, cake_text: o.cakeText });
check("Petit Retro : 1 → rien ; 3 → 2 en plus", site.colourExtrasFor(S("retro-vintage", "retro", 1)).length === 0 && site.colourExtrasFor(S("retro-vintage", "retro", 3)).join() === "extra-colours-2");
check("Large Retro : 4 couleurs → 1 en plus ; 5 → trop", site.colourExtrasFor(S("retro-vintage", "large", 4)).join() === "extra-colours-1" && site.colourUsage(S("retro-vintage", "large", 5)).over);
check("Shag Retro : 4 → 1 en plus ; 5 → trop", site.colourExtrasFor(S("shag-cake", "retro", 4, "", "")).join() === "extra-colours-1" && site.colourUsage(S("shag-cake", "retro", 5, "", "")).over);
let same = true;
for (const d of ["retro-vintage", "shag-cake", "custom-drawing", "rectangle-flowers"]) for (const s of SIZES) for (let k = 0; k <= 7; k++) for (const text of ["", "pink", "black", "gold"]) {
  const c = S(d, s, k, text, d === "shag-cake" ? "" : "blue");
  const want = server.colourExtrasExpected(V(c)).join(), got = site.colourExtrasFor(c).join();
  const sOver = !!site.colourUsage(c)?.over, vOver = /too many/.test(server.colourExtrasMismatch(site.colourExtrasFor(c), V(c)) ?? "");
  if (want !== got || sOver !== vOver) { same = false; check(`Site = serveur (${d}, ${s}, ${k}, ${text})`, false, { want, got, sOver, vOver }); }
}
check("Site = serveur pour 4 designs × 6 tailles × 0 à 7 couleurs × écriture", same);

// 5. Prix serveur
const price = (design, size, extras, product = "bento_cake") => server.priceOrderItem({ product, size, shape: "round", flavors: ["vanilla"], design, extras, candles: [] }).total;
check("Retro : 2 en plus = + CHF 4", price("retro-vintage", "retro", ["extra-colours-2"]) === price("retro-vintage", "retro", []) + 4);
check("Medium : 2 en plus = + CHF 6", price("retro-vintage", "medium", ["extra-colours-2"]) === price("retro-vintage", "medium", []) + 6);
check("Large : 1 en plus = + CHF 4", price("shag-cake", "large", ["extra-colours-1"]) === price("shag-cake", "large", []) + 4);
check("Rectangle M : 1 en plus = + CHF 5", price("shag-cake", "rectangle-40", ["extra-colours-1"], "rectangle_cake") === price("shag-cake", "rectangle-40", [], "rectangle_cake") + 5);
check("Rectangle L : 1 en plus = + CHF 6", price("rectangle-flowers", "rectangle", ["extra-colours-1"], "rectangle_cake") === price("rectangle-flowers", "rectangle", [], "rectangle_cake") + 6);

// 6. Contrôle serveur
const mm = (extras, o) => server.colourExtrasMismatch(extras, V(o));
check("Contrôle : bon supplément → OK", mm(["extra-colours-2"], S("retro-vintage", "retro", 3)) === null);
check("Contrôle : supplément manquant → refusé", /does not match/.test(mm([], S("retro-vintage", "retro", 3)) ?? ""));
check("Contrôle : trop de couleurs → refusé", /too many colours/.test(mm(["extra-colours-2"], S("retro-vintage", "retro", 4)) ?? ""));
check("Contrôle : écriture nouvelle comptée par le serveur", /does not match/.test(mm([], S("retro-vintage", "retro", 1, "black")) ?? "") && mm(["extra-colours-1"], S("retro-vintage", "retro", 1, "black")) === null);
check("Contrôle : supplément sur Heart Bomb → refusé", mm(["extra-colours-1"], S("heart-bomb", "retro", 1)) !== null);

// 7. Branchements
const cpp = read(path.join(ROOT, "functions/create-postfinance-payment/index.ts"));
const quote = read(path.join(ROOT, "functions/_shared/manual-order-quote.ts"));
check("Paiement du site : colourExtrasMismatch avec base, décor, écriture", /colourExtrasMismatch\(pricingItems\[i\]\.extras/.test(cpp) && /base_color: orderItems\[i\]\.base_color/.test(cpp) && /text_color: orderItems\[i\]\.text_color, cake_text: orderItems\[i\]\.cake_text/.test(cpp));
check("Commandes manuelles : même contrôle (base_color dans le devis)", /colourExtrasMismatch\(Array\.isArray\(it\.extras\)/.test(quote) && /base_color\?: string \| null;/.test(quote));
const catalog = read(path.join(SRC, "pages/Catalog.tsx"));
check("Catalogue : palette selon la règle + écriture groupée + contrôle à l'ajout", catalog.includes("const rule = colourRuleFor(selectedCake.styleId, selections.size);")
  && catalog.includes('data-testid="text-colour-on-cake"') && catalog.includes("Couleurs de votre gâteau (offertes)") && catalog.includes("colourCheck?.over"));
check("Catalogue : Drawing passe en palette (couleurs du dessin)", catalog.includes('"custom-drawing": { secondaryLabel: "Drawing colours", secondaryMax: 4 }') && catalog.includes("Les couleurs du dessin se choisissent ici."));
check("Catalogue : changement de taille → couleurs ramenées au maximum", catalog.includes(".slice(0, rule ? rule.max : undefined)"));
const cart = read(path.join(SRC, "pages/Cart.tsx"));
check("Panier : resynchronisation à l'ouverture, lecture seule, tailles et écriture filtrées, blocage", cart.includes("if (want !== have) recalcAndUpdate(it.id, {});")
  && cart.includes("{itemRule && (") && cart.includes("!colourUsage(colourCtxOf(item, id))?.over") && cart.includes("textColourAllowed({ ...colourCtxOf(item)") && cart.includes('data-testid="cart-too-many-colours"'));
const editor = read(path.join(SRC, "components/admin/manual-order/ItemEditor.tsx"));
check("Admin : supplément automatique + note", editor.includes("...colourExtrasFor(adminColourCtx(next))") && editor.includes("!EXTRA_COLOUR_IDS.includes(e) && e !== DARK_COLOUR_EXTRA) : []"));
check("Textes client sans tiret long", !/—/.test((catalog.match(/(couleurs? incluses?|Couleurs de votre gâteau|Autre couleur|couleurs du dessin|Trop de couleurs)[^\n]*/g) ?? []).join("")));

console.log(`\n${passes} PASS, ${fails} FAIL`);
process.exit(fails ? 1 : 0);
