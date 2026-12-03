// Bougies chiffres épuisées (03.12.2026, Mel) : 1 et 2 refusés pour une
// commande datée jusqu'au 03.01.2027 inclus ; plus tard, acceptés.
// Site (src/lib/numberCandleStock.ts) = serveur (_shared/number-candle-stock.ts).
//   node test_number_candle_stock.mjs   (esbuild installé)
import { build } from "esbuild";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "../../..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "digits-"));
const entry = path.join(tmp, "e.ts");
fs.writeFileSync(entry, [
  `export * as srv from ${JSON.stringify(path.join(REPO, "supabase/functions/_shared/number-candle-stock.ts"))};`,
  `export * as site from ${JSON.stringify(path.join(REPO, "src/lib/numberCandleStock.ts"))};`,
].join("\n"));
await build({ entryPoints: [entry], bundle: true, format: "esm", platform: "node", outfile: path.join(tmp, "b.mjs"), logLevel: "error" });
const { srv, site } = await import(path.join(tmp, "b.mjs"));
let pass = 0, fail = 0;
const ok = (c, msg, extra) => { if (c) { pass++; console.log("PASS", msg); } else { fail++; console.log("FAIL", msg, extra !== undefined ? JSON.stringify(extra) : ""); } };

ok(JSON.stringify(srv.SOLD_OUT_NUMBER_DIGITS) === JSON.stringify(["1", "2"]) && JSON.stringify(site.SOLD_OUT_NUMBER_DIGITS) === JSON.stringify(["1", "2"]), "Épuisés : 1 et 2 (site = serveur)");
ok(srv.NUMBER_CANDLE_SOLD_OUT_UNTIL === "2027-01-03" && site.NUMBER_CANDLE_SOLD_OUT_UNTIL === "2027-01-03", "Jusqu'au 03.01.2027 (site = serveur)");

const c = (digits) => [{ id: "number-candle", quantity: digits.length, hasPack: false, digits }, { id: "silver-spiral", quantity: 6, hasPack: true }];
for (const [date, digits, want] of [
  ["2026-12-04", ["2", "6"], ["2"]],
  ["2026-12-20", ["1", "2", "1"], ["1", "2"]],
  ["2027-01-03", ["1"], ["1"]],
  ["2027-01-04", ["1", "2"], []],
  ["2027-02-15", ["2", "1"], []],
  ["2026-12-10", ["3", "0", "0"], []],
]) {
  const s = srv.soldOutNumberDigits(c(digits), date);
  const w = site.soldOutDigitsIn(c(digits), date);
  ok(JSON.stringify(s) === JSON.stringify(want) && JSON.stringify(w) === JSON.stringify(want), `${date} ${digits.join("")} → [${want}]`, { s, w });
}
ok(JSON.stringify(srv.soldOutNumberDigits([{ id: "number-candle", digit: "2" }], "2026-12-05")) === '["2"]', "Ancien format (digit seul) aussi vérifié");
ok(srv.soldOutNumberDigits(c(["2"]), null).length === 0, "Serveur sans date : pas de blocage (date toujours connue au paiement)");
ok(site.digitSoldOut("2", null) === true && site.digitSoldOut("2", new Date(2027, 0, 4)) === false && site.digitSoldOut("2", new Date(2026, 11, 24)) === true, "Site : sans date = épuisé (prudence), Date objet gérée");
ok(site.digitSoldOut("3", "2026-12-05") === false, "Chiffre en stock jamais bloqué");
ok(site.digitOptionLabel("1", "2026-12-05", "fr") === "1 · épuisé" && site.digitOptionLabel("1", "2027-02-01", "fr") === "1", "Libellé du menu");
ok(site.soldOutDigitsNotice("fr") === "Chiffres 1 et 2 épuisés pour les commandes jusqu'au 03.01.2027.", "Phrase affichée", site.soldOutDigitsNotice("fr"));

const cpp = fs.readFileSync(path.join(REPO, "supabase/functions/create-postfinance-payment/index.ts"), "utf8");
ok(/soldOutNumberDigits\(orderItems\[idx\]\.candles, f\.date\)/.test(cpp) && cpp.includes("NUMBER_CANDLE_SOLD_OUT"), "Paiement : vérifié par date de retrait / livraison");
const pages = ["Catalog", "DotCakes", "KitBentoCake"].map((p) => fs.readFileSync(path.join(REPO, `src/pages/${p}.tsx`), "utf8"));
ok(pages.every((s) => s.includes("disabled={digitSoldOut(digit,")), "Fiche gâteau, Dot Cakes, Kit : chiffres épuisés grisés");
ok(fs.readFileSync(path.join(REPO, "src/pages/Checkout.tsx"), "utf8").includes("soldOutDigitsIn(it.candles"), "Checkout : refus avant paiement");

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
