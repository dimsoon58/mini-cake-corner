// Shag Cake (10.12.2026, Mel) : couleurs incluses selon la taille (Retro 3,
// Medium 4, Large 5, Rectangle M/L 5), puis CHF 2 par couleur en plus,
// 8 couleurs au maximum, l'écriture ne compte pas. Vrai code du site
// (src/lib/shagColours.ts) et vrai code serveur (_shared/pricing.ts).
//   cd supabase/tests/refunds && node test_shag_colours.mjs   (esbuild)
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
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "shag-"));
async function load(entry, name) {
  const out = path.join(tmp, `${name}.mjs`);
  await build({ entryPoints: [entry], bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "error",
    plugins: [{ name: "m", setup(b) { b.onResolve({ filter: /^(https:|npm:)/ }, () => ({ path: path.join(tmp, "empty.mjs") })); } }] });
  return import(out);
}
fs.writeFileSync(path.join(tmp, "empty.mjs"), "export default {}; export const serve = () => {}; export const createClient = () => ({});");
const server = await load(path.join(ROOT, "functions/_shared/pricing.ts"), "pricing");
const site = await load(path.join(SRC, "lib/shagColours.ts"), "shag");
const read = (p) => fs.readFileSync(p, "utf8");

const C = ["pink", "cream", "plum", "lavender", "mint-green", "yellow", "orange", "blue", "black"];
const cols = (n) => C.slice(0, n).join(", ");

// Règles identiques site / serveur
check("Couleurs incluses : Retro 3, Medium 4, Large 5, Rectangle M et L 5",
  JSON.stringify(site.SHAG_INCLUDED_COLOURS) === JSON.stringify({ retro: 3, medium: 4, large: 5, rectangle: 5, "rectangle-40": 5 }));
check("Mêmes règles sur le site et le serveur", JSON.stringify(site.SHAG_INCLUDED_COLOURS) === JSON.stringify(server.SHAG_INCLUDED_COLOURS)
  && site.SHAG_MAX_COLOURS === 8 && server.SHAG_MAX_COLOURS === 8 && site.EXTRA_COLOUR_PRICE === 2 && server.EXTRA_COLOUR_PRICE === 2
  && JSON.stringify(site.SHAG_EXTRA_IDS) === JSON.stringify(server.SHAG_EXTRA_IDS));
check("5 ids au plus (8 − 3 en Retro)", site.SHAG_EXTRA_IDS.join() === "extra-colours-1,extra-colours-2,extra-colours-3,extra-colours-4,extra-colours-5");

// Site : nombre de couleurs en plus
const n = (size, k, style = "shag-cake") => site.shagExtraColourCount({ style, size, decorationColor: cols(k) });
check("Retro : 3 couleurs → 0 en plus ; 5 → 2", n("retro", 3) === 0 && n("retro", 5) === 2);
check("Medium : 4 → 0 ; 6 → 2", n("medium", 4) === 0 && n("medium", 6) === 2);
check("Large : 5 → 0 ; 8 → 3", n("large", 5) === 0 && n("large", 8) === 3);
check("Rectangle M : 5 incluses", n("rectangle-40", 5) === 0 && n("rectangle-40", 7) === 2);
check("Autre design : jamais de supplément", n("retro", 6, "retro-vintage") === 0 && site.shagExtrasFor({ style: "heart-bomb", size: "retro", decorationColor: cols(4) }).length === 0);
check("Tableau ou texte, même résultat", site.shagExtraColourCount({ style: "shag-cake", size: "retro", decorationColor: C.slice(0, 5) }) === 2);
check("Site : 6 couleurs en Retro → [extra-colours-3]", site.shagExtrasFor({ style: "shag-cake", size: "retro", decorationColor: cols(6) }).join() === "extra-colours-3");
check("Libellés", site.extraColoursName(2) === "Extra colours × 2" && site.extraColoursName(2, "fr") === "Couleurs supplémentaires × 2");
check("Prix de l'extra : N × CHF 2 dans chaque taille", JSON.stringify(site.extraColoursPrice(3)) === JSON.stringify({ retro: 6, medium: 6, large: 6, rectangle: 6, "rectangle-40": 6 }));

// Serveur : prix
const price = (size, extras, product = "bento_cake") => server.priceOrderItem({ product, size, shape: "round", flavors: ["vanilla"], design: "shag-cake", extras, candles: [] });
const base = price("retro", []);
check("Serveur : Shag Retro sans supplément = 40 + 12", base.ok && base.total === 52, base);
check("Serveur : + 2 couleurs = + CHF 4", price("retro", ["extra-colours-2"]).total === 56);
check("Serveur : Large + 3 couleurs = + CHF 6", price("large", ["extra-colours-3"]).total === price("large", []).total + 6);
check("Serveur : Rectangle M + 1 couleur = + CHF 2", price("rectangle-40", ["extra-colours-1"], "rectangle_cake").total === price("rectangle-40", [], "rectangle_cake").total + 2);

// Serveur : contrôle supplément / couleurs
const mm = (extras, size, k, design = "shag-cake") => server.shagExtrasMismatch(extras, { design, size, decoration_color: cols(k) });
check("Contrôle : 5 couleurs en Retro avec extra-colours-2 → OK", mm(["extra-colours-2"], "retro", 5) === null);
check("Contrôle : 5 couleurs en Retro sans supplément → refusé", /does not match/.test(mm([], "retro", 5) ?? ""));
check("Contrôle : mauvais nombre → refusé", mm(["extra-colours-1"], "retro", 5) !== null);
check("Contrôle : 4 couleurs en Medium, rien à payer", mm([], "medium", 4) === null && mm(["extra-colours-1"], "medium", 4) !== null);
check("Contrôle : 9 couleurs → refusé (8 au maximum)", /at most 8/.test(mm(["extra-colours-5"], "retro", 9) ?? ""));
check("Contrôle : supplément sur un autre design → refusé", mm(["extra-colours-1"], "retro", 5, "retro-vintage") !== null && mm([], "retro", 5, "retro-vintage") === null);
check("Contrôle : la couleur d'écriture n'entre pas en compte (seule decoration_color)", !/text_color/.test(server.shagExtrasMismatch.toString() + server.shagExtrasExpected.toString()));
for (const size of ["retro", "medium", "large", "rectangle-40"]) {
  for (let k = 1; k <= 8; k++) {
    const want = server.shagExtrasExpected({ design: "shag-cake", size, decoration_color: cols(k) }).join();
    const got = site.shagExtrasFor({ style: "shag-cake", size, decorationColor: cols(k) }).join();
    if (want !== got) check(`Site = serveur (${size}, ${k} couleurs)`, false, { want, got });
  }
}
check("Site = serveur pour toutes les tailles et 1 à 8 couleurs", true);

// Branchements
const cpp = read(path.join(ROOT, "functions/create-postfinance-payment/index.ts"));
const quote = read(path.join(ROOT, "functions/_shared/manual-order-quote.ts"));
check("Paiement du site : contrôle shagExtrasMismatch avant le prix", /shagExtrasMismatch\(pricingItems\[i\]\.extras/.test(cpp) && cpp.indexOf("shagExtrasMismatch(pricingItems") < cpp.indexOf("const result = priceOrderItem(pricingItems[i])"));
check("Commandes manuelles : même contrôle", /shagExtrasMismatch\(Array\.isArray\(it\.extras\)/.test(quote));
const catalog = read(path.join(SRC, "pages/Catalog.tsx"));
check("Catalogue : 8 cases au maximum pour le Shag", /"shag-cake": \{ showBase: false, secondaryLabel: "Choose your colours", secondaryMax: SHAG_MAX_COLOURS \}/.test(catalog));
check("Catalogue : encadré « couleurs incluses » + compteur", catalog.includes("couleurs incluses`") && catalog.includes('data-testid="shag-colour-count"'));
check("Catalogue : le supplément part avec le gâteau (extras + noms + prix)", catalog.includes("extras: [...selections.extras, ...goldExtras, ...shagExtras]")
  && catalog.includes("...shagExtras.map((id) => extraColoursName(extraColoursCount(id)))") && catalog.includes("getShagExtraCount(sizeId) * EXTRA_COLOUR_PRICE"));
const cart = read(path.join(SRC, "pages/Cart.tsx"));
check("Panier : supplément resynchronisé (taille), couleurs du Shag en lecture seule", cart.includes("...shagExtrasFor({ style: merged.style, size: merged.size, decorationColor: merged.decorationColor })")
  && cart.includes("showDecoColor && item.style !== SHAG_STYLE"));
const editor = read(path.join(SRC, "components/admin/manual-order/ItemEditor.tsx"));
check("Admin : supplément automatique, jamais en case à cocher", editor.includes("...shagExtrasFor({ style: next.design, size: next.size, decorationColor: next.decoration_color })") && editor.includes("!SHAG_EXTRA_IDS.includes(e)) : []"));
const custom = read(path.join(SRC, "data/customization.ts"));
check("Liste des extras du site : ids + noms + prix, et AUTO_EXTRAS", custom.includes("...SHAG_EXTRA_IDS.map((id) => ({ id, name: extraColoursName(extraColoursCount(id)), price: extraColoursPrice(extraColoursCount(id)) }))") && custom.includes("AUTO_EXTRAS = [...GOLD_EXTRA_IDS, ...SHAG_EXTRA_IDS]"));
const shagSrc = read(path.join(SRC, "lib/shagColours.ts"));
check("Textes client sans tiret long", !/—/.test(site.extraColoursName(3, "fr") + site.extraColoursName(3))
  && !/—/.test((catalog.match(/couleurs incluses[^\n]*/g) ?? []).join("") + (catalog.match(/Chaque couleur en plus[^\n]*/g) ?? []).join("")), shagSrc.length);

console.log(`\n${passes} PASS, ${fails} FAIL`);
process.exit(fails ? 1 : 0);
