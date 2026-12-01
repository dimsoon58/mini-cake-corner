// Option Gold (01.12.2026, Mel) : texte doré (Bento 2, Retro 2, Medium 3,
// Large 4, Rectangle 5) et cœurs dorés du Heart Bomb (Bento 2, Retro 3,
// Medium 6, Large 8, Rectangle 20), cumulables ; suppléments liés aux
// couleurs (refus si or sans supplément ou supplément sans or) ; commande
// manuelle ; règle du site identique (src/lib/goldOptions.ts).
//   node test_gold_option.mjs   (esbuild installé)
import { build } from "esbuild";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "../../..");
const FN = path.join(REPO, "supabase/functions");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gold-"));
const entry = path.join(tmp, "e.ts");
fs.writeFileSync(entry, [
  `export * from ${JSON.stringify(path.join(FN, "_shared/pricing.ts"))};`,
  `export { quoteManualOrder } from ${JSON.stringify(path.join(FN, "_shared/manual-order-quote.ts"))};`,
  `export * as site from ${JSON.stringify(path.join(REPO, "src/lib/goldOptions.ts"))};`,
].join("\n"));
await build({ entryPoints: [entry], bundle: true, format: "esm", platform: "node", outfile: path.join(tmp, "b.mjs"), logLevel: "error" });
const m = await import(path.join(tmp, "b.mjs"));
let pass = 0, fail = 0;
const ok = (c, msg, extra) => { if (c) { pass++; console.log("PASS", msg); } else { fail++; console.log("FAIL", msg, extra !== undefined ? JSON.stringify(extra) : ""); } };

const cake = (size, design, extras = []) => ({ product: size === "rectangle" ? "rectangle_cake" : "bento_cake", size, shape: "round", flavors: ["vanilla"], design, extras, candles: [] });
const price = (size, design, extras) => m.priceOrderItem(cake(size, design, extras));
const diff = (size, design, extras) => {
  const a = price(size, design, []), b = price(size, design, extras);
  return a.ok && b.ok ? b.total - a.total : `${a.reason ?? ""} ${b.reason ?? ""}`;
};

// Texte doré, tous les designs, selon la taille.
for (const [size, want] of [["bento", 2], ["retro", 2], ["medium", 3], ["large", 4], ["rectangle", 5]]) {
  ok(diff(size, "normal-without-border", ["gold-text"]) === want, `Texte doré ${size} : + ${want} CHF`, diff(size, "normal-without-border", ["gold-text"]));
}
// Cœurs dorés Heart Bomb, selon la taille.
for (const [size, want] of [["bento", 2], ["retro", 3], ["medium", 6], ["large", 8], ["rectangle", 20]]) {
  ok(diff(size, "heart-bomb", ["gold-hearts"]) === want, `Cœurs dorés ${size} : + ${want} CHF`, diff(size, "heart-bomb", ["gold-hearts"]));
}
ok(diff("medium", "heart-bomb", ["gold-hearts", "gold-text"]) === 9, "Heart Bomb Medium : cœurs 6 + texte 3 = 9 (cumulés)");
ok(diff("rectangle", "heart-bomb", ["gold-hearts", "gold-text"]) === 25, "Heart Bomb Rectangle : 20 + 5 = 25");
ok(!price("medium", "normal-with-border", ["gold-hearts"]).ok, "Cœurs dorés refusés hors Heart Bomb");
ok(!price("bento", "normal-without-border", ["gold-text", "gold-text"]).ok, "Texte doré compté une seule fois");
ok(diff("medium", "inspiration-82", ["gold-text"]) === 3, "Inspiration : texte doré + 3");

// Lien avec les couleurs (serveur).
const mis = (extras, c) => m.goldExtrasMismatch(extras, c);
ok(mis(["gold-text"], { design: "normal", text_color: "gold", cake_text: "Léa" }) === null, "Texte doré + supplément : OK");
ok(mis([], { design: "normal", text_color: "gold", cake_text: "Léa" }) !== null, "Texte doré SANS supplément : refusé");
ok(mis(["gold-text"], { design: "normal", text_color: "pink", cake_text: "Léa" }) !== null, "Supplément sans texte doré : refusé");
ok(mis([], { design: "normal", text_color: "gold", cake_text: "  " }) === null, "Couleur or mais pas de texte : pas de supplément");
ok(mis(["gold-hearts"], { design: "heart-bomb", decoration_color: "gold, border-pink" }) === null, "Cœurs dorés (avec bordure) : OK");
ok(mis([], { design: "heart-bomb", decoration_color: "gold" }) !== null, "Cœurs dorés sans supplément : refusé");
ok(mis(["gold-hearts", "gold-text", "ribbons"], { design: "heart-bomb", decoration_color: "gold", text_color: "gold", cake_text: "Love" }) === null, "Les deux + rubans : OK");
ok(mis(["gold-hearts"], { design: "normal-with-border", decoration_color: "gold" }) !== null, "« gold » en décoration hors Heart Bomb : pas de cœurs dorés");

// Site = serveur.
for (const c of [
  { style: "heart-bomb", textColor: "gold", cakeText: "Hi", decorationColor: ["gold"] },
  { style: "normal", textColor: "gold", cakeText: "" },
  { style: "heart-bomb", textColor: "pink", cakeText: "Hi", decorationColor: "pink, border-gold" },
]) {
  const siteSide = m.site.goldExtrasFor(c).sort().join();
  const server = m.goldExtrasExpected({ design: c.style, text_color: c.textColor, cake_text: c.cakeText, decoration_color: Array.isArray(c.decorationColor) ? c.decorationColor.join(", ") : c.decorationColor }).sort().join();
  ok(siteSide === server, `Site = serveur (${JSON.stringify(c)})`, { siteSide, server });
}
for (const s of ["bento", "retro", "medium", "large", "rectangle"]) {
  ok(m.site.GOLD_TEXT_PRICE[s] === m.GOLD_TEXT_PRICE[s] && m.site.GOLD_HEARTS_PRICE[s] === m.GOLD_HEARTS_PRICE[s], `Mêmes prix site / serveur (${s})`);
}
ok(JSON.stringify(m.site.withGoldExtras(["ribbons", "gold-text"], { style: "heart-bomb", textColor: "pink", cakeText: "x", decorationColor: "gold" })) === JSON.stringify(["ribbons", "gold-hearts"]), "Site : texte plus doré → supplément retiré, cœurs dorés ajoutés");

// Commande manuelle (devis).
const sb = { rpc: async () => ({ data: [], error: null }) };
const q = (it) => m.quoteManualOrder(sb, { items: [it], fulfillments: [{ date: "2026-12-16", deliveryMethod: "pickup", slot: "14:00 – 15:00", itemIndexes: [0] }], historical: false });
let r = await q({ ...cake("medium", "heart-bomb", ["gold-hearts", "gold-text"]), text_color: "gold", cake_text: "Love", decoration_color: "gold" });
const base = await q({ ...cake("medium", "heart-bomb", []), text_color: "pink", cake_text: "Love", decoration_color: "pink" });
ok(r.items[0].error === null && r.items[0].total - base.items[0].total === 9, "Manuel : Heart Bomb Medium cœurs + texte dorés = + 9", [r.items[0], base.items[0].total]);
r = await q({ ...cake("medium", "heart-bomb", []), text_color: "gold", cake_text: "Love", decoration_color: "pink" });
ok(!!r.items[0].error && /gold/.test(r.items[0].error), "Manuel : texte doré sans supplément refusé", r.items[0].error);

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
