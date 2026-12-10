// Gender Reveal (09.12.2026, Mel) : goûts Vanille et Chocolat (normal ou
// sans gluten) seulement ; Red Velvet retiré. Site (src/lib/genderReveal.ts) =
// serveur (_shared/gender-reveal.ts, contrôle de create-postfinance-payment).
//   node test_gender_reveal_flavours.mjs   (esbuild installé)
import { build } from "esbuild";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "../../..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gr-"));
const entry = path.join(tmp, "e.ts");
fs.writeFileSync(entry, [
  `export * as srv from ${JSON.stringify(path.join(REPO, "supabase/functions/_shared/gender-reveal.ts"))};`,
  `export * as site from ${JSON.stringify(path.join(REPO, "src/lib/genderReveal.ts"))};`,
  `export { CAKE_FLAVORS } from ${JSON.stringify(path.join(REPO, "supabase/functions/_shared/pricing.ts"))};`,
].join("\n"));
await build({ entryPoints: [entry], bundle: true, format: "esm", platform: "node", outfile: path.join(tmp, "b.mjs"), logLevel: "error" });
const { srv, site, CAKE_FLAVORS } = await import(path.join(tmp, "b.mjs"));
let pass = 0, fail = 0;
const ok = (c, msg, extra) => { if (c) { pass++; console.log("PASS", msg); } else { fail++; console.log("FAIL", msg, extra !== undefined ? JSON.stringify(extra) : ""); } };

const want = ["vanilla", "chocolate", "vanilla-gf", "chocolate-gf"];
ok(JSON.stringify(srv.GENDER_REVEAL_FLAVOR_IDS) === JSON.stringify(want) && JSON.stringify(site.GENDER_REVEAL_FLAVOR_IDS) === JSON.stringify(want), "4 goûts permis (site = serveur)");
ok(want.every((f) => f in CAKE_FLAVORS), "Les 4 goûts existent dans le catalogue des prix");

for (const f of Object.keys(CAKE_FLAVORS)) {
  const allowed = want.includes(f);
  const s = srv.genderRevealFlavourError({ design: "gender-reveal", extras: [], flavors: [f] }) === null;
  const w = site.flavourAllowedForDesign(f, "gender-reveal", []);
  ok(s === allowed && w === allowed, `Design Gender Reveal + ${f} → ${allowed ? "accepté" : "refusé"}`, { s, w });
}
ok(srv.genderRevealFlavourError({ design: "heart-bomb", extras: ["gender-reveal"], flavors: ["praline"] })?.startsWith("GENDER_REVEAL_FLAVOR"), "Extra admin Gender Reveal + Praline → refusé (serveur)");
ok(!site.flavourAllowedForDesign("praline", "heart-bomb", ["ribbons", "gender-reveal"]), "Extra admin Gender Reveal + Praline → refusé (site)");
ok(site.flavourAllowedForDesign("chocolate-gf", "heart-bomb", ["gender-reveal"]), "Extra Gender Reveal + Chocolat sans gluten → accepté");
ok(srv.genderRevealFlavourError({ design: "heart-bomb", extras: [], flavors: ["praline"] }) === null && site.flavourAllowedForDesign("praline", "heart-bomb", []), "Autre design : tous les goûts restent permis");
ok(site.flavourAllowedForDesign("tiramisu", undefined, undefined), "Sans design connu : aucun blocage");

// create-postfinance-payment appelle bien le contrôle, avant le calcul du prix.
const cpp = fs.readFileSync(path.join(REPO, "supabase/functions/create-postfinance-payment/index.ts"), "utf8");
const iCheck = cpp.indexOf("genderRevealFlavourError(pricingItems[i])");
const iPrice = cpp.indexOf("const result = priceOrderItem(pricingItems[i]);");
ok(cpp.includes('from "../_shared/gender-reveal.ts"') && iCheck > 0 && iCheck < iPrice, "Paiement : contrôle Gender Reveal avant le prix");

ok(srv.genderRevealFlavourError({ design: "gender-reveal", extras: [], flavors: ["red-velvet"] })?.startsWith("GENDER_REVEAL_FLAVOR"), "Red Velvet : refusé à la validation (serveur)");
// Site : messages et remise à zéro
const srcOf = (f) => fs.readFileSync(path.join(REPO, f), "utf8");
const catalog = srcOf("src/pages/Catalog.tsx"), cart = srcOf("src/pages/Cart.tsx"), checkout = srcOf("src/pages/Checkout.tsx");
ok(/!isGenderReveal \|\| !selections\.flavor[\s\S]{0,200}flavourAllowedForDesign\(selections\.flavor[\s\S]{0,120}flavor: ""/.test(catalog), "Fiche : un autre parfum déjà choisi est effacé pour un Gender Reveal");
ok(catalog.includes("Pour un Gender Reveal, choisissez Vanille ou Chocolat.") && catalog.includes('data-testid="gender-reveal-flavour-hint"'), "Fiche : « choisissez Vanille ou Chocolat » affiché");
ok(cart.includes('data-testid="gender-reveal-flavour-warning"') && cart.includes("(f.id === item.flavor && flavourAllowedForDesign(f.id, item.style, item.extras))"), "Panier : ancien parfum plus proposé ni sélectionné, message affiché");
ok(checkout.includes("Merci de choisir Vanille ou Chocolat dans le panier.") && !/Red Velvet ou Chocolat/.test(catalog + cart + checkout), "Validation : message Vanille ou Chocolat, plus de Red Velvet");
console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
