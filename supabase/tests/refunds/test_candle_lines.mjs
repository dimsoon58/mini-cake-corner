// Bougies : une ligne par variante exacte (09.12.2026). Vrai code assemblé
// avec esbuild : formateur partagé (_shared/candle-lines.ts), étiquettes de
// production (src/lib/productionLabels.ts, rendu réel à 203 dpi si
// @napi-rs/canvas est fourni), e-mails client et admin, facture partagée ET
// facture de manage-order, composant de la fiche admin / Mes commandes.
// Aucun réseau, aucune base, aucune vraie commande.
//
//   cd supabase/tests/refunds
//   npm install --no-save esbuild
//   PDFLIB=<…>/pdf-lib/cjs/index.js [NAPI=<dossier contenant node_modules/@napi-rs/canvas>] [OUT_DIR=<dossier>] node test_candle_lines.mjs
import { build } from "esbuild";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

process.on("unhandledRejection", (e) => { console.log("ERROR:", e?.stack ?? e); process.exit(2); });
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "../../..");
const FN = path.join(REPO, "supabase/functions");
const OUT = process.env.OUT_DIR ?? null;
let pass = 0, fail = 0;
const ok = (c, msg, extra) => { if (c) { pass++; console.log("PASS", msg); } else { fail++; console.log("FAIL", msg, extra !== undefined ? JSON.stringify(extra).slice(0, 1500) : ""); } };

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "candles-"));
fs.writeFileSync(path.join(tmp, "client.mjs"), "export const supabase = {};");
fs.writeFileSync(path.join(tmp, "serve.mjs"), "export function serve(h) { globalThis.__handler = h; }");
fs.writeFileSync(path.join(tmp, "supa.mjs"), "export function createClient() { return {}; }");
const MANAGE_ORDER = path.join(FN, "manage-order/index.ts");
const alias = { name: "alias", setup(b) {
  b.onResolve({ filter: /^@\/integrations\/supabase\/client$/ }, () => ({ path: path.join(tmp, "client.mjs") }));
  b.onResolve({ filter: /^@\// }, (a) => {
    const base = path.join(REPO, "src", a.path.slice(2));
    for (const ext of ["", ".ts", ".tsx", "/index.ts"]) if (fs.existsSync(base + ext) && fs.statSync(base + ext).isFile()) return { path: base + ext };
    return { path: base };
  });
  b.onResolve({ filter: /^https:\/\/deno\.land/ }, () => ({ path: path.join(tmp, "serve.mjs") }));
  b.onResolve({ filter: /^npm:@supabase/ }, () => ({ path: path.join(tmp, "supa.mjs") }));
  b.onResolve({ filter: /^npm:pdf-lib/ }, () => ({ path: process.env.PDFLIB ?? path.join(REPO, "node_modules/pdf-lib/cjs/index.js") }));
  b.onResolve({ filter: /^react(-dom)?(\/.*)?$/ }, (a) => ({ path: createRequire(path.join(REPO, "x.js")).resolve(a.path) }));
  // La facture de manage-order est une fonction locale du fichier : exportée ici pour le test seulement.
  b.onLoad({ filter: /manage-order[\\/]index\.ts$/ }, (a) => ({ contents: fs.readFileSync(a.path, "utf8") + "\nexport { generateInvoicePdf };\n", loader: "ts" }));
  b.onLoad({ filter: /\.(png|jpe?g|webp|svg|gif)$/ }, (a) => ({ contents: `export default ${JSON.stringify(path.basename(a.path))};`, loader: "js" }));
} };
const entry = path.join(tmp, "e.tsx");
fs.writeFileSync(entry, [
  `export * as cl from ${JSON.stringify(path.join(FN, "_shared/candle-lines.ts"))};`,
  `export * as clSite from ${JSON.stringify(path.join(REPO, "src/lib/candleLines.ts"))};`,
  `export * as mail from ${JSON.stringify(path.join(FN, "_shared/cake-order-confirmation-email.ts"))};`,
  `export * as received from ${JSON.stringify(path.join(FN, "_shared/order-received-email.ts"))};`,
  `export * as link from ${JSON.stringify(path.join(FN, "_shared/payment-link-email.ts"))};`,
  `export { generateInvoicePdf } from ${JSON.stringify(path.join(FN, "_shared/invoice-pdf.ts"))};`,
  `export { generateInvoicePdf as manageOrderInvoice } from ${JSON.stringify(MANAGE_ORDER)};`,
  `export * as prod from ${JSON.stringify(path.join(REPO, "src/lib/productionLabels.ts"))};`,
  `export { renderPage, canvasMeasure } from ${JSON.stringify(path.join(REPO, "src/lib/productionLabelsExport.ts"))};`,
  `export * as cust from ${JSON.stringify(path.join(REPO, "src/data/customization.ts"))};`,
  `export { FAMILY_CANDLE_COLORS } from ${JSON.stringify(path.join(REPO, "src/components/ColorFamilyCandleCard.tsx"))};`,
  `export * as img from ${JSON.stringify(path.join(REPO, "src/lib/itemDisplayImage.ts"))};`,
  `export { CandleLinesView } from ${JSON.stringify(path.join(REPO, "src/components/CandleLinesView.tsx"))};`,
  `export { renderToStaticMarkup } from "react-dom/server";`,
  `export { createElement } from "react";`,
].join("\n"));

globalThis.Deno = { env: { get: () => undefined } };
// Canvas réel (mesure + rendu PNG) si fourni ; sinon mesure approchée.
let napi = null;
if (process.env.NAPI) {
  napi = createRequire(path.join(process.env.NAPI, "x.js"))("@napi-rs/canvas");
  napi.GlobalFonts.registerFromPath("/System/Library/Fonts/Supplemental/Arial.ttf", "Arial");
  napi.GlobalFonts.registerFromPath("/System/Library/Fonts/Supplemental/Arial Bold.ttf", "Arial");
  globalThis.document = { createElement: () => napi.createCanvas(1, 1) };
}
await build({ entryPoints: [entry], bundle: true, format: "esm", platform: "node", outfile: path.join(tmp, "b.mjs"), logLevel: "error",
  jsx: "automatic", external: ["jszip", "exceljs"], plugins: [alias],
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" } });
const m = await import(path.join(tmp, "b.mjs"));
const measure = napi ? m.canvasMeasure : (t, f) => t.length * f.size * (f.bold ? 0.6 : 0.55);

// ── Commandes de test ────────────────────────────────────────────────────
// Site : bougies chiffres identiques et différentes, spirales à la pièce
// (même modèle en deux couleurs), un modèle simple, et le même chiffre en
// deux couleurs (couleurs par bougie, comme les spirales).
const SITE_CANDLES = [
  { id: "number-candle", quantity: 3, hasPack: false, digits: ["3", "5", "3"] },
  { id: "shiny-spiral", quantity: 3, hasPack: false, colors: ["gold", "pink", "gold"] },
  { id: "heart", quantity: 1, hasPack: false },
  { id: "number-candle", quantity: 3, hasPack: false, digits: ["3", "3", "3"], colors: ["gold", "silver", "gold"] },
];
const SITE_FR = [
  "2 × Bougie chiffre 3",
  "1 × Bougie chiffre 5",
  "2 × Bougie Spirale Brillante · Or",
  "1 × Bougie Spirale Brillante · Rose",
  "1 × Bougie Cœur Rouge",
  "2 × Bougie chiffre 3 · Or",
  "1 × Bougie chiffre 3 · Argent",
];
const SITE_EN = [
  "2 × Number candle 3",
  "1 × Number candle 5",
  "2 × Shiny Spiral candle · Gold",
  "1 × Shiny Spiral candle · Pink",
  "1 × Red Heart candle",
  "2 × Number candle 3 · Gold",
  "1 × Number candle 3 · Silver",
];
// Commande manuelle (ItemEditor) : chiffres tapés, pack, même modèle sur deux lignes.
const MANUAL_CANDLES = [
  { id: "number-candle", quantity: 2, hasPack: false, digits: ["1", "8"] },
  { id: "gold-spiral", quantity: 6, hasPack: true },
  { id: "number-candle", quantity: 1, hasPack: false, digits: ["8"] },
  { id: "gold-spiral", quantity: 2, hasPack: false },
];
const MANUAL_FR = ["1 × Bougie chiffre 1", "2 × Bougie chiffre 8", "8 × Bougie Spirale Or"];
const txt = (item, lang) => m.cl.candleLines(item, lang).map(m.cl.candleLineText);

// ── 1. Formateur partagé ─────────────────────────────────────────────────
ok(JSON.stringify(txt({ candles: SITE_CANDLES }, "fr")) === JSON.stringify(SITE_FR), "Site FR : une ligne par variante, quantité d'abord, même chiffre en 2 couleurs = 2 lignes", txt({ candles: SITE_CANDLES }, "fr"));
ok(JSON.stringify(txt({ candles: SITE_CANDLES }, "en")) === JSON.stringify(SITE_EN), "Site EN : mêmes lignes en anglais", txt({ candles: SITE_CANDLES }, "en"));
ok(JSON.stringify(txt({ candles: MANUAL_CANDLES }, "fr")) === JSON.stringify(MANUAL_FR), "Commande manuelle : chiffres séparés, mêmes variantes regroupées même sur 2 lignes saisies", txt({ candles: MANUAL_CANDLES }, "fr"));
const total = (cs) => cs.reduce((s, c) => s + c.quantity, 0);
const sumLines = (lines) => lines.reduce((s, l) => s + l.quantity, 0);
ok(sumLines(m.cl.candleLines({ candles: SITE_CANDLES })) === total(SITE_CANDLES) && sumLines(m.cl.candleLines({ candles: MANUAL_CANDLES })) === total(MANUAL_CANDLES),
  "Aucune bougie perdue ni inventée : somme des lignes = quantités enregistrées (10 et 11)");
ok(txt({ candles: [{ id: "number-candle", quantity: 2, digit: "4" }] }).join() === "2 × Bougie chiffre 4", "Ancien format `digit` : le chiffre pour chaque bougie");
ok(txt({ candles: [{ id: "spiral-pastel", quantity: 6, hasPack: true }] }).join() === "6 × Bougie Spirale Pastel", "Pack : quantité du pack");
ok(txt({ candles: [{ id: "number-candle", quantity: 3, digits: ["1", "2"] }] }).join() === "3 × Bougie chiffre 1, 2", "Chiffres incohérents avec la quantité : une seule ligne, rien d'inventé");
ok(txt({ candles: [], candle_name: "Gold Spiral", candle_quantity: 6 }).join() === "6 × Gold Spiral"
  && txt({ candles: null, candle_name: "Shiny Spiral – Gold, Number Candle – 3", candle_quantity: 2 }).join() === "Shiny Spiral – Gold, Number Candle – 3 (2 au total)"
  && txt({ candles: [] }).length === 0 && txt({}).length === 0 && txt(null).length === 0,
  "Ancienne commande (texte à plat) montrée telle quelle ; sans bougie : rien");
ok(txt({ candles: [{ id: "mystery-candle", quantity: 1 }] }).join() === "1 × Bougie Mystery Candle", "Modèle inconnu : nom lisible, jamais vide");
ok(m.clSite.candleLines === m.cl.candleLines, "Site et fonctions : le même code (src/lib/candleLines.ts ré-exporte _shared)");
ok(!SITE_FR.concat(SITE_EN).some((l) => l.includes("—")), "Aucun tiret long dans les lignes");
ok(m.cl.candleSummaryText({ candles: MANUAL_CANDLES }, "fr") === "Bougies : 1 × Bougie chiffre 1 ; 2 × Bougie chiffre 8 ; 8 × Bougie Spirale Or", "Résumé sur une ligne (récapitulatifs)", m.cl.candleSummaryText({ candles: MANUAL_CANDLES }, "fr"));

// Noms gardés en phase avec le catalogue du site.
const custSrc = fs.readFileSync(path.join(REPO, "src/data/customization.ts"), "utf8");
const kitSrc = fs.readFileSync(path.join(REPO, "src/pages/KitBentoCake.tsx"), "utf8");
const enCat = Object.fromEntries(m.cust.candles.map((c) => [c.id, c.name]));
const frCat = Object.fromEntries([...kitSrc.matchAll(/id: "([^"]+)", name: "([^"]+)", nameFr: "([^"]+)"/g)].map((x) => [x[1], x[3]]));
ok(custSrc.includes("export const candles") && Object.keys(enCat).length === 21 && Object.keys(enCat).every((id) => m.cl.CANDLE_MODEL_NAMES[id]?.en === enCat[id] && m.cl.CANDLE_MODEL_NAMES[id]?.fr === frCat[id])
  && Object.keys(m.cl.CANDLE_MODEL_NAMES).length === 21, "Noms des 21 modèles = catalogue du site (EN) et noms français du site");
const famOk = Object.values(m.FAMILY_CANDLE_COLORS).flat().every((c) => m.cl.CANDLE_COLOUR_NAMES[c.id]?.en === c.en && m.cl.CANDLE_COLOUR_NAMES[c.id]?.fr === c.fr);
ok(famOk, "Couleurs des spirales = celles du site (EN et FR)");

// ── 2. Étiquettes de production ──────────────────────────────────────────
const order = { id: "o1", order_number: "ORD-261212-0042", first_name: "Léa", last_name: "Martin", manual: false, is_test: false };
const base = { id: "i1", order_id: "o1", product: "bento_cake", size: "bento", shape: "round", flavors: ["Vanilla"], design: "heart-bomb", base_color: "white", decoration_color: null,
  ribbon_color: null, butterfly_color: null, extra: null, cake_text: "Joyeux anniversaire Zoé", text_color: "black", text_style: "cursive", item_comment: null, quantity: 1, created_at: null,
  date: "2026-12-12", slot: "14:00 – 15:00", delivery_method: "pickup", candles: SITE_CANDLES, excluded: null, badge: null, order };
const cases = [
  ["site-7-variantes", base],
  ["manuelle-3-variantes", { ...base, id: "i2", candles: MANUAL_CANDLES, order: { ...order, order_number: "ORDM-261212-0003", manual: true } }],
  ["une-bougie", { ...base, id: "i3", candles: [{ id: "number-candle", quantity: 1, digits: ["7"] }] }],
];
for (const [name, item] of cases) {
  const c = m.prod.cakeLabelsFor(item)[0];
  const pages = m.prod.layoutCake(c, measure);
  const p = pages[0];
  const texts = p.ops.filter((o) => o.type === "text");
  const want = txt(item, "fr");
  // chaque variante : « N × » sur la même ligne (même y) que le début de son libellé
  // Relecture de l'étiquette imprimée : chaque « N × » ouvre une ligne ; son
  // libellé = les textes de la colonne de droite jusqu'à la quantité suivante.
  const qOps = texts.filter((o) => /^\d+ ×$/.test(o.text)).sort((a, b) => a.y - b.y);
  const labelX = texts.find((o) => qOps[0] && Math.abs(o.y - qOps[0].y) < 12 && o.x > qOps[0].x)?.x;
  const rows = qOps.map((qOp, k) => {
    const next = qOps[k + 1]?.y ?? Infinity;
    const parts = texts.filter((o) => o.x === labelX && o.y >= qOp.y - 2 && o.y < next - 2).sort((a, b) => a.y - b.y);
    return { w: `${qOp.text.replace(" ×", "")} × ${parts.map((o) => o.text).join(" ")}`, qOp, lOp: parts[0] };
  });
  ok(pages.length === 1, `Étiquette ${name} : une seule étiquette`);
  ok(JSON.stringify(rows.map((r) => r.w)) === JSON.stringify(want), `Étiquette ${name} : chaque variante a sa ligne, quantité devant, relue à l'identique`, rows.map((r) => r.w));
  ok(rows.every((r) => r.qOp && r.lOp && r.qOp.font.bold && r.qOp.font.size > r.lOp.font.size && r.qOp.x < r.lOp.x), `Étiquette ${name} : quantité en gras, plus grande, à gauche`);
  // le libellé complet est imprimé (éventuellement sur 2 lignes alignées sous le modèle)
  const printed = texts.map((o) => o.text).join(" ");
  ok(want.every((w) => printed.includes(w.split(" × ")[1].split(" ")[0])) && want.every((w) => w.split(" × ")[1].split(" ").every((word) => printed.includes(word))), `Étiquette ${name} : tout le texte des bougies est imprimé`);
  const inside = p.ops.every((o) => o.type !== "text" || (o.y + o.font.size * 1.2 <= m.prod.LABEL_H - 18 + 0.5 && o.x + (o.align === "right" ? 0 : measure(o.text, o.font)) <= m.prod.LABEL_W - 16 + 0.5));
  ok(inside, `Étiquette ${name} : rien hors format`);
  const candleOps = texts.filter((o) => o.x === labelX && o.y >= qOps[0].y - 2 && o.y < qOps[qOps.length - 1].y + 40);
  const minCandle = Math.min(...candleOps.map((o) => o.font.size));
  console.log(`  ${name}: échelle ${p.scale}, bougies en ${minCandle}px (quantité ${rows[0].qOp?.font.size}px)`);
  ok(minCandle >= 16, `Étiquette ${name} : bougies lisibles (≥ 16 points à 203 dpi, soit ≥ 2 mm)`, minCandle);
  if (napi && OUT) fs.writeFileSync(path.join(OUT, `etiquette-${name}.png`), m.renderPage(p).toBuffer("image/png"));
}
const row = m.prod.niimbotRow(m.prod.cakeLabelsFor(base)[0]);
ok(row.Bougie === SITE_FR.join("\n") && row.Détails.includes(`Bougies :\n${SITE_FR.join("\n")}`), "Excel NIIMBOT : colonne Bougie et Détails, une ligne par variante");

// ── 3. E-mails ───────────────────────────────────────────────────────────
const orderFr = { id: "o1", order_number: "ORD-261212-0042", lang: "fr", first_name: "Léa", last_name: "Martin", email: "lea@example.ch", created_at: "2026-12-09T10:00:00Z",
  total_amount: 98, delivery_method: "pickup", pickup_delivery_date: "2026-12-12", pickup_delivery_slot: "14:00 – 15:00", payment_status: "paid" };
const cake = { id: "i1", product: "bento_cake", size: "bento", shape: "round", flavors: ["Vanilla"], design: "heart-bomb", candles: SITE_CANDLES, candles_price: 37, total: 82, quantity: 1, created_at: "2026-12-09T10:00:00Z" };
const standalone = { id: "i2", product: "candles", size: "candles", design: "candles", candles: MANUAL_CANDLES, candles_price: 16, total: 16, quantity: 1, created_at: "2026-12-09T10:00:01Z" };
const plain = (h) => h.replace(/<br>/g, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
const conf = m.mail.renderCakeOrderConfirmationEmail(orderFr, [cake, standalone]);
const confEn = m.mail.renderCakeOrderConfirmationEmail({ ...orderFr, lang: "en" }, [cake]);
const confTxt = plain(conf.html);
ok(SITE_FR.every((l) => confTxt.includes(l)), "E-mail de confirmation FR : les 7 lignes, quantité d'abord", confTxt.slice(confTxt.indexOf("Bougies"), confTxt.indexOf("Bougies") + 400));
ok(conf.html.includes("<strong>2&nbsp;×</strong> Bougie chiffre 3<br>"), "E-mail : quantité en gras, une variante par ligne");
ok(SITE_EN.every((l) => plain(confEn.html).includes(l)), "E-mail de confirmation EN : lignes en anglais");
ok(confTxt.includes("Bougies : 1 × Bougie chiffre 1 ; 2 × Bougie chiffre 8 ; 8 × Bougie Spirale Or"), "E-mail : bougies seules (sans gâteau) dans le récapitulatif");
const candleZone = (t) => t.split("\n").filter((l) => /\d+ × |Bougies : |Candles: /.test(l)).join("\n");
ok(!candleZone(confTxt).includes("—") && !candleZone(plain(confEn.html)).includes("—"), "E-mail : aucun tiret long dans les bougies");
// « Commande reçue » ne liste les articles que pour une commande sur plusieurs dates (inchangé) : 2 dates ici.
const fuls = [{ id: "f1", pickup_delivery_date: "2026-12-12", pickup_delivery_slot: "14:00 – 15:00", delivery_method: "pickup" }, { id: "f2", pickup_delivery_date: "2026-12-13", pickup_delivery_slot: "11:00 – 12:00", delivery_method: "pickup" }];
const recv = m.received.renderOrderReceivedEmail({ ...orderFr, payment_status: "authorized" }, [{ ...cake, fulfillment_id: "f1" }, { ...standalone, fulfillment_id: "f2" }], fuls);
const recvTxt = plain(recv.html);
ok(SITE_FR.every((l) => recvTxt.includes(l)) && recvTxt.includes("Bougies : 1 × Bougie chiffre 1 ; 2 × Bougie chiffre 8 ; 8 × Bougie Spirale Or"), "E-mail « Commande reçue » : bougies du gâteau et bougies seules", recvTxt.slice(0, 3000));
const lk = m.link.renderPaymentLinkEmail(orderFr, [cake], [], { url: "https://example.ch/pay", total: 82, paid: 0, balance: 82 });
ok(SITE_FR.every((l) => plain(lk.html).includes(l)), "E-mail lien de paiement (commandes manuelles) : mêmes lignes");
// E-mail admin « nouvelle commande » (notify-order) : même rendu HTML.
const notifySrc = fs.readFileSync(path.join(FN, "notify-order/index.ts"), "utf8");
ok(notifySrc.includes('candleLinesHtml(item, "fr")') && !/candle_name\s*\?/.test(notifySrc), "E-mail admin (notify-order) : mêmes lignes (code partagé)");
if (OUT) {
  fs.writeFileSync(path.join(OUT, "email-confirmation-fr.html"), conf.html);
  fs.writeFileSync(path.join(OUT, "email-confirmation-fr.txt"), confTxt);
  fs.writeFileSync(path.join(OUT, "email-commande-recue-fr.txt"), recvTxt);
}

// ── 4. Factures (partagée et manage-order) ──────────────────────────────
const pdfText = (b64) => {
  const buf = Buffer.from(b64, "base64"); const s = buf.toString("latin1"); let t = ""; const cp = new TextDecoder("windows-1252");
  for (const mm of s.matchAll(/stream\r?\n/g)) {
    const start = mm.index + mm[0].length; const end = s.indexOf("endstream", start);
    let chunk = buf.subarray(start, end); try { chunk = zlib.inflateSync(chunk); } catch { /* non compressé */ }
    const c = chunk.toString("latin1");
    for (const h of c.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g)) t += cp.decode(Buffer.from(h[1], "hex")) + "\n";
    for (const p of c.matchAll(/\(((?:\\.|[^\\)])*)\)\s*Tj/g)) t += p[1] + "\n";
  }
  return t;
};
const labelsFr = SITE_FR.map((l) => l.split(" × ")[1]);
for (const [name, gen] of [["facture partagée (commandes manuelles)", m.generateInvoicePdf], ["facture manage-order (commandes du site)", m.manageOrderInvoice]]) {
  const b64 = await gen({ ...orderFr, total_amount: 98 }, [cake, standalone]);
  const t = pdfText(b64);
  const lines = t.split("\n");
  // chaque variante sur sa ligne, sa quantité juste après (colonne QUANTITÉ), « compris » en total
  const found = SITE_FR.map((l) => { const [q, label] = l.split(" × "); const i = lines.indexOf(label); return i >= 0 && lines[i + 1] === q && lines[i + 2] === "compris"; });
  ok(found.every(Boolean), `${name} : une ligne par variante, quantité dans sa colonne, prix compris`, { found, t: t.slice(0, 1500) });
  ok(MANUAL_FR.every((l) => { const [q, label] = l.split(" × "); const i = lines.indexOf(label); return i >= 0 && lines[i + 1] === q; }), `${name} : bougies seules aussi`);
  ok(/TOTAL PAYÉ : CHF 98\.-/.test(t) && lines.includes("Bougies") && !t.includes("Bougies : "), `${name} : bougies seules = « Bougies » puis leurs lignes ; total inchangé (CHF 98.-)`);
  if (OUT) fs.writeFileSync(path.join(OUT, `facture-${gen === m.generateInvoicePdf ? "partagee" : "manage-order"}.pdf`), Buffer.from(b64, "base64"));
}

// ── 5. Fiche commande admin et Mes commandes (composant partagé) ────────
const html = m.renderToStaticMarkup(m.createElement(m.CandleLinesView, { lines: m.cl.candleLines({ candles: SITE_CANDLES }, "fr") }));
ok((html.match(/<li/g) ?? []).length === 7 && html.includes('<span class="font-bold tabular-nums shrink-0 min-w-[2.25rem]">2 ×</span><span>Bougie chiffre 3</span>'), "Composant : 7 lignes, quantité en gras", html.slice(0, 400));
const adminSrc = fs.readFileSync(path.join(REPO, "src/pages/AdminOrder.tsx"), "utf8");
const myOrdersSrc = fs.readFileSync(path.join(REPO, "src/pages/MyOrders.tsx"), "utf8");
ok(adminSrc.includes("candleLines(item, lang)") && adminSrc.includes("<CandleLinesView") && !adminSrc.includes("item.candle_name}${"), "Fiche admin : bandeau et carte article utilisent les lignes par variante");
ok(myOrdersSrc.includes("candle_quantity, candles, candles_price") && myOrdersSrc.includes("<CandleLinesView"), "Mes commandes : lit le jsonb candles et affiche les lignes par variante");

// ── 6. Photo des bougies (09.12.2026, bug « photo cœur ») ───────────────
// Lignes réelles relevées en production (lecture seule), sans données client.
const MANUAL_ROW = { product: "candles", candle_name: null, candle_quantity: null, candles: [{ id: "gold-spiral", hasPack: false, quantity: 1 }], candles_price: 0, total: 1 }; // ORDM-26111902
const SITE_ROW = { product: "candles", candle_name: null, candle_quantity: null, candles: [{ id: "shiny-spiral", hasPack: false, quantity: 1 }], candles_price: 0, total: 1 };   // ORD-26120110
const HEART_ROW = { product: "candles", candle_name: "Red Heart", candle_quantity: 1, candles: [{ id: "heart", hasPack: false, quantity: 1 }], candles_price: 2, total: 2 };
const photo = (it) => m.img.itemDisplayImage({ product: it.product, candleName: it.candle_name, candles: it.candles });
ok(photo(MANUAL_ROW) === "candle-gold-spiral.png", "Commande manuelle (Spirale Or, sans candle_name) : photo de la Spirale Or, plus le cœur", photo(MANUAL_ROW));
ok(photo(SITE_ROW) === "candle-shiny-spiral-new.png", "Commande du site (Spirale Brillante, sans candle_name) : sa photo", photo(SITE_ROW));
ok(photo(HEART_ROW) === "candle-heart-new.png", "Vraie bougie cœur : photo du cœur");
ok(photo({ product: "candles", candles: [{ id: "number-candle", quantity: 2, digits: ["3", "3"] }] }) === "candle-number-3.png", "Bougie chiffre 3 ×2 : photo du 3");
ok(photo({ product: "candles", candles: [{ id: "number-candle", quantity: 2, digits: ["3", "5"] }] }) === null, "Chiffres différents : pas de photo (libellé seul)");
ok(photo({ product: "candles", candles: [{ id: "shiny-spiral", quantity: 2, colors: ["gold", "pink"] }] }) === "candle-shiny-spiral-new.png", "Spirale en deux couleurs : photo du modèle (pas de photo par couleur)");
ok(photo({ product: "candles", candles: SITE_CANDLES }) === null && photo({ product: "candles", candles: MANUAL_CANDLES }) === null, "Plusieurs modèles : pas de photo (libellé seul)");
ok(photo({ product: "candles", candles: [{ id: "mystery", quantity: 1 }] }) === null && photo({ product: "candles" }) === null && photo({ product: "candles", candles: [] }) === null,
  "Modèle inconnu ou rien d'enregistré : pas de photo, jamais le cœur par défaut");
ok(photo({ product: "candles", candle_name: "Pink Gold Spiral" }) === "candle-pink-gold-spiral.png" && photo({ product: "candles", candle_name: "Number Candle – 4" }) === "candle-number-4.png"
  && photo({ product: "candles", candle_name: "Thick Spiral, Number Candle – 3, 0, 0" }) === null && photo({ product: "candles", candle_name: "Pink Gold Spiral, Gold Spiral" }) === null,
  "Anciennes commandes (texte seul) : photo si un seul modèle, sinon libellé seul");
const imgSrc = fs.readFileSync(path.join(REPO, "src/lib/itemDisplayImage.ts"), "utf8");
ok(!/candlesFallback|= candleHeart;/.test(imgSrc) && !/candlesFallback/.test(myOrdersSrc) && adminSrc.includes("candles: item.candles,"), "Plus aucune photo cœur par défaut ; Mes commandes et fiche admin passent le jsonb");
// Récapitulatifs réellement générés pour ces lignes : libellé, quantité, prix ; pas de photo de bougie.
for (const [name, row] of [["manuelle", MANUAL_ROW], ["site", SITE_ROW], ["cœur", HEART_ROW]]) {
  const o = { ...orderFr, total_amount: row.total, order_number: name === "manuelle" ? "ORDM-261119-0002" : "ORD-261201-0010" };
  const it = { ...row, id: "c1", size: null, design: null, design_image_url: null, quantity: 1, created_at: "2026-12-09T10:00:00Z" };
  const mail = m.mail.renderCakeOrderConfirmationEmail(o, [it]);
  const label = txt(it, "fr")[0];
  const t = plain(mail.html);
  const imgs = (mail.html.match(/<img [^>]*src="([^"]+)"/g) ?? []).filter((x) => !/logo/i.test(x));
  ok(t.includes(label) && t.includes(`Bougies : ${label}`) && /CHF\s*[0-9.]+/.test(t) && t.includes(String(row.total)) && imgs.length === 0,
    `E-mail de confirmation (${name}) : « ${label} », prix ${row.total}, aucune photo de bougie (ni cœur)`, { imgs, t: t.slice(t.indexOf("Bougies"), t.indexOf("Bougies") + 120) });
  const pdf = pdfText(await m.manageOrderInvoice(o, [it]));
  ok(pdf.split("\n").includes(label.split(" × ")[1]), `Facture (${name}) : « ${label.split(" × ")[1]} »`);
  if (OUT) fs.writeFileSync(path.join(OUT, `email-bougie-${name === "cœur" ? "coeur" : name}.txt`), t);
}

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
