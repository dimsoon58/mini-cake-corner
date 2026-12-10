// Couleurs retirées (10.12.2026, Mel) : Forest Green, Midnight Blue, Plum.
// Plus proposées nulle part, toujours affichées sur les commandes passées.
//   cd supabase/tests/refunds && node test_retired_colours.mjs
import fs from "fs";
import path from "path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const SRC = path.resolve(ROOT, "../src");
let fails = 0, passes = 0;
const check = (name, cond, extra) => { if (cond) { passes++; console.log("PASS", name); } else { fails++; console.log("FAIL", name, extra ?? ""); } };
const read = (p) => fs.readFileSync(path.join(SRC, p), "utf8");
const RETIRED = ["forest-green", "midnight-blue", "plum"];

const lib = read("lib/retiredColours.ts");
check("Liste des couleurs retirées", RETIRED.every((id) => lib.includes(`"${id}"`)));
const custom = read("data/customization.ts");
check("customization : allBaseColors garde tout, baseColors filtre", /export const allBaseColors = \[/.test(custom) && custom.includes("export const baseColors = allBaseColors.filter((c) => !isRetiredColour(c.id));")
  && RETIRED.every((id) => custom.includes(`{ id: "${id}"`)));
for (const p of ["pages/Catalog.tsx", "pages/KitBentoCake.tsx", "pages/Customize.tsx"]) {
  check(`${p} : couleurs retirées filtrées`, read(p).includes("const baseColors = allBaseColorsList.filter((c) => !isRetiredColour(c.id));"));
}
for (const p of ["lib/orderLabels.ts", "lib/productionLabels.ts", "lib/colourPrep.ts"]) {
  const s = read(p);
  check(`${p} : affichage avec toutes les couleurs (commandes passées)`, s.includes("allBaseColors") && !/[^l]baseColors[,\]]/.test(s.replace(/allBaseColors/g, "")));
}
check("Ateliers : couleurs du site filtrées (baseColors)", read("pages/WorkshopBooking.tsx").includes("baseColors.map("));
const mo = read("lib/manualOrders.ts");
check("Admin : COLOURS = couleurs proposées ; coloursWithPicked garde une couleur retirée déjà choisie", mo.includes("export const COLOURS = baseColors.map(") && mo.includes("export const coloursWithPicked"));
const editor = read("components/admin/manual-order/ItemEditor.tsx"), dialog = read("components/admin/EditOrderItemDialog.tsx");
check("Admin (commande manuelle, modifier un gâteau) : plus de liste COLOURS brute", !/\{COLOURS\.map/.test(editor) && !/\{COLOURS\.map/.test(dialog) && (editor.match(/coloursWithPicked\(/g) ?? []).length >= 3 && (dialog.match(/coloursWithPicked\(/g) ?? []).length >= 2);
const srv = fs.readFileSync(path.join(ROOT, "functions/_shared/catalog-colours.ts"), "utf8");
check("Serveur : noms gardés pour les e-mails des commandes passées", RETIRED.every((id) => srv.includes(`"${id}"`)));

console.log(`\n${passes} PASS, ${fails} FAIL`);
process.exit(fails ? 1 : 0);
