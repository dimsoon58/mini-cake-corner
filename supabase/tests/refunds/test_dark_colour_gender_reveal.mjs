// Supplément couleur foncée + Gender Reveal avec un style de déco (10.12.2026, Mel).
// Vrai code du site (src/lib/colourRules.ts) et du serveur (_shared/pricing.ts).
//   cd supabase/tests/refunds && node test_dark_colour_gender_reveal.mjs   (esbuild)
import { build } from "esbuild";
import fs from "fs";
import path from "path";
import os from "os";

const ROOT = path.resolve(import.meta.dirname, "../..");
const SRC = path.resolve(ROOT, "../src");
let fails = 0, passes = 0;
const check = (name, cond, extra) => { if (cond) { passes++; console.log("PASS", name); } else { fails++; console.log("FAIL", name, extra !== undefined ? JSON.stringify(extra).slice(0, 400) : ""); } };
globalThis.Deno = { env: { get: () => undefined } };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dark-"));
async function load(entry, name) {
  const out = path.join(tmp, `${name}.mjs`);
  await build({ entryPoints: [entry], bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "error",
    plugins: [{ name: "m", setup(b) { b.onResolve({ filter: /^(https:|npm:)/ }, () => ({ path: path.join(tmp, "empty.mjs") })); } }] });
  return import(out);
}
fs.writeFileSync(path.join(tmp, "empty.mjs"), "export default {};");
const server = await load(path.join(ROOT, "functions/_shared/pricing.ts"), "pricing");
const site = await load(path.join(SRC, "lib/colourRules.ts"), "rules");
const read = (p) => fs.readFileSync(p, "utf8");

// 1. Prix
check("Prix : 1.50 / 1.50 / 2.50 / 3.50 / 4.50, rien en Rectangle L",
  JSON.stringify(site.DARK_COLOUR_PRICE) === JSON.stringify({ bento: 1.5, retro: 1.5, medium: 2.5, large: 3.5, "rectangle-40": 4.5 })
  && JSON.stringify(site.DARK_COLOUR_PRICE) === JSON.stringify(server.DARK_COLOUR_PRICE) && site.DARK_COLOUR_PRICE.rectangle === undefined);
check("Nom affiché : Supplément couleur foncée (noir / bordeaux)", site.darkColourName("fr") === "Supplément couleur foncée (noir / bordeaux)");

// 2. Quand
const D = (o) => ({ size: "retro", baseColor: "pink", decorationColor: "", ...o });
check("Base noire → supplément", site.darkColourExtrasFor(D({ baseColor: "black" })).join() === "dark-colour");
check("Décor bordeaux → supplément", site.darkColourExtrasFor(D({ decorationColor: "cream, burgundy" })).join() === "dark-colour");
check("Base ET décor foncés → une seule fois", site.darkColourExtrasFor(D({ baseColor: "black", decorationColor: "burgundy, black" })).length === 1);
check("Bordure du Heart Bomb noire → supplément", site.darkColourExtrasFor(D({ decorationColor: "pink, border-black" })).join() === "dark-colour");
check("Roses bordeaux → supplément", site.darkColourExtrasFor(D({ decorationColor: "roses-burgundy" })).join() === "dark-colour");
check("Rouge (dark-red), rose foncé → pas de supplément", site.darkColourExtrasFor(D({ baseColor: "dark-red", decorationColor: "dark-pink" })).length === 0);
check("Rectangle L noir → pas de supplément", site.darkColourExtrasFor(D({ size: "rectangle", baseColor: "black" })).length === 0);

// 3. Site = serveur
let same = true;
for (const size of ["bento", "retro", "medium", "large", "rectangle-40", "rectangle"]) for (const base of ["", "pink", "black", "burgundy"]) for (const deco of ["", "pink", "black", "cream, burgundy", "border-black", "roses-burgundy"]) {
  const a = site.darkColourExtrasFor({ size, baseColor: base, decorationColor: deco }).join();
  const b = server.darkColourExpected({ size, base_color: base, decoration_color: deco }).join();
  if (a !== b) { same = false; check(`site = serveur ${size}/${base}/${deco}`, false, { a, b }); }
}
check("Site = serveur sur 6 tailles × 4 bases × 6 décors", same);

// 4. Prix serveur et contrôle
const price = (design, size, extras, product = "bento_cake") => server.priceOrderItem({ product, size, shape: "round", flavors: ["vanilla"], design, extras, candles: [] });
const base = (d, s, p) => price(d, s, [], p).total;
check("Retro : + CHF 1.50", price("retro-vintage", "retro", ["dark-colour"]).total === base("retro-vintage", "retro") + 1.5);
check("Medium : + CHF 2.50", price("heart-bomb", "medium", ["dark-colour"]).total === base("heart-bomb", "medium") + 2.5);
check("Large : + CHF 3.50", price("normal-with-border", "large", ["dark-colour"]).total === base("normal-with-border", "large") + 3.5);
check("Rectangle M : + CHF 4.50", price("shag-cake", "rectangle-40", ["dark-colour"], "rectangle_cake").total === base("shag-cake", "rectangle-40", "rectangle_cake") + 4.5);
check("Rectangle L : supplément refusé", !price("rectangle-flowers", "rectangle", ["dark-colour"], "rectangle_cake").ok);
const mm = (extras, c) => server.darkColourMismatch(extras, c);
check("Contrôle : noir sans supplément → refusé", /does not match/.test(mm([], { size: "retro", base_color: "black", decoration_color: "" }) ?? ""));
check("Contrôle : supplément sans noir → refusé", /does not match/.test(mm(["dark-colour"], { size: "retro", base_color: "pink", decoration_color: "cream" }) ?? ""));
check("Contrôle : bon supplément → OK", mm(["dark-colour"], { size: "retro", base_color: "pink", decoration_color: "burgundy" }) === null);

// 5. Gender Reveal avec un style
check("Intérieur Gender Reveal en supplément : 5 / 7 / 10 / 15, Rectangle M 15",
  ["bento", "retro", "medium", "large"].every((s, i) => price("heart-bomb", s, ["gender-reveal"]).total === base("heart-bomb", s) + [5, 7, 10, 15][i])
  && price("shag-cake", "rectangle-40", ["gender-reveal"], "rectangle_cake").total === base("shag-cake", "rectangle-40", "rectangle_cake") + 15);
const cpp = read(path.join(ROOT, "functions/create-postfinance-payment/index.ts"));
check("Paiement : contrôle couleur foncée + Gender Reveal (une fois, couleur intérieure obligatoire)",
  cpp.includes("darkColourMismatch(pricingItems[i].extras") && cpp.includes("Gender Reveal inside colour is required") && cpp.includes("Gender Reveal can only be added once"));
const quote = read(path.join(ROOT, "functions/_shared/manual-order-quote.ts"));
check("Commandes manuelles : contrôle couleur foncée", quote.includes("darkColourMismatch(Array.isArray(it.extras)"));
const catalog = read(path.join(SRC, "pages/Catalog.tsx"));
check("Catalogue : 6 styles (Simple, Retro, Heart Bomb, Shag, Bordure, Butterfly)",
  catalog.includes('const GENDER_REVEAL_STYLE_IDS = ["gender-reveal", "retro-vintage", "heart-bomb", "shag-cake", "normal-with-border", "butterfly-garden"]'));
check("Catalogue : supplément GR + couleur intérieure + parfums pour un style",
  catalog.includes("extras: [...selections.extras, ...goldExtras, ...shagExtras, ...darkExtras, ...grExtras]")
  && catalog.includes("const insideColorFr = isGenderReveal") && catalog.includes("if (isGenderReveal && !selections.genderColor)")
  && catalog.includes("flavourAllowedForDesign(f.id, selectedCake?.styleId, grExtras)"));
check("Catalogue : supplément foncé affiché", catalog.includes('data-testid="dark-colour-note"') && catalog.includes("label: darkColourName("));
const custom = read(path.join(SRC, "data/customization.ts"));
check("Même prix Gender Reveal site / serveur", /"gender-reveal", name: "Gender Reveal", price: \{ bento: 5, retro: 7, medium: 10, large: 15, rectangle: 40, "rectangle-40": 15 \}/.test(custom)
  && catalog.includes('GENDER_REVEAL_EXTRA_PRICE: Record<string, number> = { bento: 5, retro: 7, medium: 10, large: 15, rectangle: 40, "rectangle-40": 15 }'));
const cart = read(path.join(SRC, "pages/Cart.tsx"));
check("Panier : supplément foncé resynchronisé, Gender Reveal jamais décochable",
  cart.includes("...darkColourExtrasFor({ size: it.size") && cart.includes(".filter(extra => !ADMIN_ONLY_EXTRAS.includes(extra.id))"));
const editor = read(path.join(SRC, "components/admin/manual-order/ItemEditor.tsx"));
check("Admin : supplément foncé automatique", editor.includes("...darkColourExtrasFor({ size: next.size"));

console.log(`\n${passes} PASS, ${fails} FAIL`);
process.exit(fails ? 1 : 0);
