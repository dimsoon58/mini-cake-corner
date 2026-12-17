// The Rectangle Cake M (02.12.2026, Mel) : taille "rectangle-40" du produit
// rectangle_cake, base 350, 18 designs, parfums Standard 0 / Premium 15 /
// Deluxe 20, ni extras, ni doré, ni sans gluten. Le L ("rectangle") inchangé.
// Vérifie : prix serveur (= montant PostFinance), devis manuel, tables du site
// en phase (customization.ts, Catalog.tsx, rectangleM.ts), remises, libellés
// des documents, catégorie de génoise.
//   node test_rectangle_m.mjs   (esbuild installé)
import { build } from "esbuild";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "../../..");
const FN = path.join(REPO, "supabase/functions");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rectm-"));
fs.writeFileSync(path.join(tmp, "client.mjs"), "export const supabase = {};");
const entry = path.join(tmp, "e.ts");
fs.writeFileSync(entry, [
  `export * from ${JSON.stringify(path.join(FN, "_shared/pricing.ts"))};`,
  `export { quoteManualOrder } from ${JSON.stringify(path.join(FN, "_shared/manual-order-quote.ts"))};`,
  `export { productionCategory } from ${JSON.stringify(path.join(FN, "_shared/production-catalog.ts"))};`,
  `export { physicalItemDescription, sizeLabel as emailSizeLabel, designLabel } from ${JSON.stringify(path.join(FN, "_shared/cake-order-confirmation-email.ts"))};`,
  `export * as rm from ${JSON.stringify(path.join(REPO, "src/lib/rectangleM.ts"))};`,
  `export * as cust from ${JSON.stringify(path.join(REPO, "src/data/customization.ts"))};`,
  `export * as labels from ${JSON.stringify(path.join(REPO, "src/lib/orderLabels.ts"))};`,
  `export * as gold from ${JSON.stringify(path.join(REPO, "src/lib/goldOptions.ts"))};`,
  `export { WELCOME_VOUCHER_BASE } from ${JSON.stringify(path.join(REPO, "src/lib/welcomeDiscount.ts"))};`,
].join("\n"));
await build({
  entryPoints: [entry], bundle: true, format: "esm", platform: "node", outfile: path.join(tmp, "b.mjs"), logLevel: "error",
  external: ["npm:*", "https://*", "jsr:*"],
  loader: { ".png": "empty", ".jpg": "empty", ".jpeg": "empty", ".webp": "empty", ".svg": "empty", ".gif": "empty" },
  plugins: [{ name: "alias", setup(b) {
    b.onResolve({ filter: /^@\/integrations\/supabase\/client$/ }, () => ({ path: path.join(tmp, "client.mjs") }));
    b.onResolve({ filter: /^@\// }, (a) => {
      const base = path.join(REPO, "src", a.path.slice(2));
      for (const ext of ["", ".ts", ".tsx"]) if (fs.existsSync(base + ext) && fs.statSync(base + ext).isFile()) return { path: base + ext };
      return { path: base };
    });
  } }],
});
const m = await import(path.join(tmp, "b.mjs"));
let pass = 0, fail = 0;
const ok = (c, msg, extra) => { if (c) { pass++; console.log("PASS", msg); } else { fail++; console.log("FAIL", msg, extra !== undefined ? JSON.stringify(extra) : ""); } };

const M = "rectangle-40";
const cake = (design, flavour = "vanilla", extra = {}) => ({ product: "rectangle_cake", size: M, shape: "round", flavors: [flavour], design, extras: [], candles: [], ...extra });
const total = (it) => { const r = m.priceOrderItem(it); return r.ok ? r.total : r.reason; };

// 1. Les 18 designs, parfum Standard, sans extras ni remise.
const WANT = {
  "normal-without-border": 350, "normal-with-border": 350, "gender-reveal": 365, "printed-picture": 365,
  "custom-drawing": 370, "heart-bomb": 375, "retro-vintage": 380, "butterfly-garden": 380, "roses-please": 385,
  gems: 385, "rainbow-cake": 390, "shag-cake": 395, "golden-cake": 400, "retro-ribbons-glitter": 405,
  "pearl-border-retro": 490, "rectangle-signature": 380, "rectangle-flowers": 395, "rectangle-raspberries": 410,
};
for (const [d, want] of Object.entries(WANT)) ok(total(cake(d)) === want, `M ${d} Vanilla = ${want}`, total(cake(d)));
ok(Object.keys(m.CAKE_DESIGNS).filter((d) => m.CAKE_DESIGNS[d][M] !== undefined).length === 20, "Exactement 20 designs en M (18 + collection Originale)");
ok(m.priceOrderItem(cake("normal-without-border")).baseCakePrice === 350, "Base des remises (partenaire / influenceur) = 350");

// 2. Retro Cake : Red Velvet 380, White Berrylicious 395, Passion Fruit 400.
ok(total(cake("retro-vintage", "red-velvet")) === 380, "Retro M Red Velvet = 380");
ok(total(cake("retro-vintage", "white-berrylicious")) === 395, "Retro M White Berrylicious = 395");
ok(total(cake("retro-vintage", "passion-fruit")) === 400, "Retro M Passion Fruit = 400");
// Normal : 350 / 365 / 370 selon la gamme.
for (const [f, want] of [["chocolate", 350], ["chocolate-lovers", 365], ["salted-caramel", 365], ["lemon-curd", 365], ["dark-berrylicious", 365], ["chocolate-lover-berrylicious", 370], ["tiramisu", 370], ["praline", 370]]) {
  ok(total(cake("normal-with-border", f)) === want, `Normal M ${f} = ${want}`);
}

// 3. Forme cœur, sans gluten, extras, doré : refusés en M.
ok(typeof total(cake("heart-bomb", "vanilla", { shape: "heart" })) === "string", "Forme cœur refusée en M");
for (const f of ["vanilla-gf", "chocolate-gf-berrylicious", "tiramisu-gf", "pistachio-lovers"]) ok(typeof total(cake("normal-with-border", f)) === "string", `Parfum ${f} refusé en M`);
// Sauf « couleurs en plus » (10.12.2026) : en M, CHF 5 la couleur au-delà des
// incluses (contrôlé par colourExtrasMismatch, pas un extra au choix).
// Ni la couleur foncée (CHF 4.50 en M) ni l'intérieur Gender Reveal (CHF 15 en M), 10.12.2026.
for (const e of Object.keys(m.CAKE_EXTRAS).filter((id) => !m.EXTRA_COLOUR_IDS.includes(id) && id !== "dark-colour" && id !== "gender-reveal")) ok(typeof total(cake("heart-bomb", "vanilla", { extras: [e] })) === "string", `Extra ${e} refusé en M`);
ok(total(cake("shag-cake", "vanilla", { extras: ["extra-colours-1"] })) === total(cake("shag-cake", "vanilla")) + 5, "Shag M : 1 couleur en plus = + CHF 5");
ok(typeof total({ ...cake("normal-with-border"), product: "bento_cake" }) === "string", "rectangle-40 refusé pour bento_cake");
ok(typeof total(cake("glitter-base")) === "string", "Design hors liste (Glitter Base) refusé en M");

// Le L ne bouge pas.
const L = (design, flavour = "vanilla") => total({ product: "rectangle_cake", size: "rectangle", shape: "round", flavors: [flavour], design, extras: [], candles: [] });
ok(L("rectangle-signature") === 480 && L("rectangle-flowers") === 495 && L("rectangle-raspberries") === 510, "L : 480 / 495 / 510 inchangés");
ok(L("rectangle-signature", "chocolate-lovers") === 500 && L("rectangle-signature", "vanilla-gf") === 510, "L : parfums 20 / 30 inchangés");
// Rubans en Bento (alignement serveur sur le site, f2f9294).
ok(total({ product: "bento_cake", size: "bento", shape: "round", flavors: ["vanilla"], design: "heart-bomb", extras: ["ribbons"], candles: [] }) === 48, "Heart Bomb Bento + rubans = 40 + 3 + 5");

// 4. Devis manuel (commande manuelle, lien de paiement, modification payée : même moteur).
const sb = { rpc: async () => ({ data: [], error: null }) };
const q = async (it) => (await m.quoteManualOrder(sb, { items: [it], fulfillments: [{ date: "2026-12-16", deliveryMethod: "pickup", slot: "14:00 – 15:00", itemIndexes: [0] }], historical: false })).items[0];
let r = await q(cake("retro-vintage", "passion-fruit"));
ok(r.error === null && r.total === 400, "Manuel : Retro M Passion Fruit = 400", r);
r = await q({ ...cake("normal-without-border"), text_color: "gold", cake_text: "Léa" });
ok(!!r.error, "Manuel : texte doré refusé en M (pas de tarif)", r.error);

// 5. Site en phase avec le serveur.
for (const [d, p] of Object.entries(m.rm.RECTANGLE_M_DESIGN_PRICES)) ok(m.CAKE_DESIGNS[d]?.[M] === p, `rectangleM.ts = serveur (${d})`);
for (const [f, p] of Object.entries(m.rm.RECTANGLE_M_FLAVOR_PRICES)) ok(m.CAKE_FLAVORS[f]?.[M] === p, `rectangleM.ts = serveur (parfum ${f})`);
ok(Object.keys(m.CAKE_FLAVORS).filter((f) => m.CAKE_FLAVORS[f][M] !== undefined).sort().join() === Object.keys(m.rm.RECTANGLE_M_FLAVOR_PRICES).sort().join(), "Mêmes parfums M site / serveur");
ok(m.CAKE_SIZES[M] === m.rm.RECTANGLE_M_BASE_PRICE, "Base 350 site = serveur");
for (const [d, want] of Object.entries(WANT)) {
  const site = m.cust.calculateCartItemTotal(M, "round", "vanilla", d, [], []);
  ok(site === want, `Panier (customization.ts) ${d} = ${want}`, site);
}
ok(m.cust.calculateCartItemTotal(M, "round", "white-berrylicious", "retro-vintage", [], []) === 395, "Panier : Retro M White Berrylicious = 395");
ok(m.cust.calculateCartItemTotal(M, "heart", "vanilla", "heart-bomb", [], []) === 375, "Panier : forme cœur sans supplément en M");
ok(!m.cust.flavorAvailableForSize("vanilla-gf", M) && m.cust.flavorAvailableForSize("tiramisu", M) && m.cust.flavorAvailableForSize("vanilla-gf", "rectangle"), "Parfums disponibles par taille");
ok(!m.gold.goldAvailableFor("gold-text", M) && !m.gold.goldAvailableFor("gold-hearts", M) && m.gold.goldAvailableFor("gold-text", "rectangle"), "Doré masqué en M seulement");
// Catalog.tsx (page) : lu comme texte, chaque design porte son prix M.
const catalogSrc = fs.readFileSync(path.join(REPO, "src/pages/Catalog.tsx"), "utf8");
for (const [d, p] of Object.entries(m.rm.RECTANGLE_M_DESIGN_PRICES)) {
  const mm = catalogSrc.match(new RegExp(`styleId: "${d}",\\n(?:[^\\n]*\\n){0,6}?\\s*stylePrice: \\{([^}]*)\\}`));
  ok(!!mm && mm[1].includes(`[RECTANGLE_M_SIZE]: ${p}`), `Catalog.tsx ${d} : M ${p}`);
}
for (const [f, p] of Object.entries(m.rm.RECTANGLE_M_FLAVOR_PRICES)) {
  const mm = catalogSrc.match(new RegExp(`\\n  \\{ id: "${f}", name: [^\\n]*extraPrice: \\{([^}]*)\\}`));
  ok(!!mm && mm[1].includes(`[RECTANGLE_M_SIZE]: ${p}`), `Catalog.tsx parfum ${f} : M ${p}`);
}
ok((catalogSrc.match(/\[RECTANGLE_M_SIZE\]: \d+/g) || []).length === 20 + 12 + 1, "Catalog.tsx : 20 designs + 12 parfums + forme ronde, rien d'autre en M");

// 6. Remises : bon de bienvenue (base figée) et serveur.
ok(m.WELCOME_VOUCHER_BASE.rectangle_cake[M] === 350 && m.WELCOME_VOUCHER_BASE.rectangle_cake.rectangle === 450, "Bon de bienvenue : M 350, L 450");
const cpp = fs.readFileSync(path.join(FN, "create-postfinance-payment/index.ts"), "utf8");
ok(/rectangle_cake: \{ rectangle: 450, "rectangle-40": 350 \}/.test(cpp), "Bon de bienvenue serveur : M 350");

// 7. Libellés.
ok(m.labels.sizeLabel(M, "fr") === "Rectangle M · 40 parts" && m.labels.sizeLabel(M, "en") === "Rectangle M · 40 servings", "Site : Rectangle M · 40 parts / servings");
ok(m.labels.sizeLabel("rectangle", "fr") === "Rectangle", "Site : L garde « Rectangle » (commandes passées)");
ok(m.labels.shapeLabel("round", "fr", M) === "Rectangle", "Site : forme affichée « Rectangle » en M");
const item = { product: "rectangle_cake", size: M, shape: "round", design: "retro-vintage", flavors: ["Red Velvet"] };
ok(m.physicalItemDescription(item, "fr") === "Retro Cake – Rectangle M · 40 parts — Red Velvet", "E-mail / facture : « Retro Cake – Rectangle M · 40 parts — Red Velvet »", m.physicalItemDescription(item, "fr"));
ok(m.physicalItemDescription(item, "en") === "Retro Cake – Rectangle M · 40 servings — Red Velvet", "E-mail EN", m.physicalItemDescription(item, "en"));
const old = { product: "rectangle_cake", size: "rectangle", shape: "round", design: "rectangle-signature", flavors: ["Vanilla"] };
ok(m.physicalItemDescription(old, "fr") === "Rectangle — Vanilla", "Ancienne commande L : libellé identique", m.physicalItemDescription(old, "fr"));
const inv = fs.readFileSync(path.join(FN, "_shared/invoice-pdf.ts"), "utf8");
ok(inv.includes('"rectangle-40": RECTANGLE_M_LABEL_FR') && inv.includes("${rectangleMDesignPrefix(item, lang)}${sizePart}"), "Facture PDF : même libellé que l'e-mail");
ok(m.designLabel("retro-vintage") === "Retro Cake" && m.designLabel("custom-drawing") === "Drawing", "E-mail : nom public du design");

// 8. Production : génoise Rectangle M à part.
ok(m.productionCategory("rectangle_cake", M, "round") === "rectangle_m" && m.productionCategory("rectangle_cake", "rectangle", "round") === "rectangle", "Génoise : rectangle_m (M) / rectangle (L)");
const mig = fs.readFileSync(path.join(REPO, "supabase/migrations/20261202061529_rectangle_m_sponge_category.sql"), "utf8");
ok((mig.match(/'rectangle_m'/g) || []).length === 2, "Migration : rectangle_m dans la contrainte et dans production_units_list");

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
