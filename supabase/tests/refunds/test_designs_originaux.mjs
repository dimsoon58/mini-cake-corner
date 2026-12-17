// Collection Originale (09.12.2026, Mel) : « Nuage de Framboises » (raspberry-cloud)
// et « Éclat Rubis » (ruby-sparkle), Retro / Medium / Large / Rectangle M.
// Vrai code assemblé avec esbuild : prix serveur, paiement complet
// (create-postfinance-payment, base et PostFinance SIMULÉS : aucun appel réseau),
// devis manuel, site (customization.ts, Catalog.tsx), e-mails, facture PDF,
// étiquette de production, Mes commandes / admin.
//   PDFLIB=<…>/pdf-lib/cjs/index.js node test_designs_originaux.mjs
import { build } from "esbuild";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

process.on("unhandledRejection", (e) => { console.log("ERROR:", e?.stack ?? e); process.exit(2); });
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "../../..");
const FN = path.join(REPO, "supabase/functions");
const OUT = process.env.OUT_DIR ?? null; // facultatif : y écrit les PDF générés
let pass = 0, fail = 0;
const ok = (c, msg, extra) => { if (c) { pass++; console.log("PASS", msg); } else { fail++; console.log("FAIL", msg, extra !== undefined ? JSON.stringify(extra) : ""); } };
const near = (a, b) => Math.abs(Number(a) - Number(b)) < 0.005;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "orig-"));
fs.writeFileSync(path.join(tmp, "client.mjs"), "export const supabase = {};");
fs.writeFileSync(path.join(tmp, "serve.mjs"), "export function serve(h) { globalThis.__handler = h; }");
fs.writeFileSync(path.join(tmp, "supa.mjs"), "export function createClient() { return globalThis.__supa; }");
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
  b.onLoad({ filter: /\.(png|jpe?g|webp|svg|gif)$/ }, (a) => ({ contents: `export default ${JSON.stringify(path.basename(a.path))};`, loader: "js" }));
} };
const entry = path.join(tmp, "e.ts");
fs.writeFileSync(entry, [
  `export * from ${JSON.stringify(path.join(FN, "_shared/pricing.ts"))};`,
  `export { quoteManualOrder } from ${JSON.stringify(path.join(FN, "_shared/manual-order-quote.ts"))};`,
  `export { buildManualOrderCatalog } from ${JSON.stringify(path.join(FN, "_shared/manual-order-catalog.ts"))};`,
  `export * as mail from ${JSON.stringify(path.join(FN, "_shared/cake-order-confirmation-email.ts"))};`,
  `export * as received from ${JSON.stringify(path.join(FN, "_shared/order-received-email.ts"))};`,
  `export * as cancelMail from ${JSON.stringify(path.join(FN, "_shared/order-item-cancellation-email.ts"))};`,
  `export { generateInvoicePdf } from ${JSON.stringify(path.join(FN, "_shared/invoice-pdf.ts"))};`,
  `export * as rmSrv from ${JSON.stringify(path.join(FN, "_shared/rectangle-m.ts"))};`,
  `export * as rm from ${JSON.stringify(path.join(REPO, "src/lib/rectangleM.ts"))};`,
  `export * as cust from ${JSON.stringify(path.join(REPO, "src/data/customization.ts"))};`,
  `export * as labels from ${JSON.stringify(path.join(REPO, "src/lib/orderLabels.ts"))};`,
  `export * as manual from ${JSON.stringify(path.join(REPO, "src/lib/manualOrders.ts"))};`,
  `export * as prod from ${JSON.stringify(path.join(REPO, "src/lib/productionLabels.ts"))};`,
].join("\n"));
await build({ entryPoints: [entry], bundle: true, format: "esm", platform: "node", outfile: path.join(tmp, "b.mjs"), logLevel: "error",
  external: ["jszip", "exceljs"], plugins: [alias] });
const m = await import(path.join(tmp, "b.mjs"));

const IDS = ["raspberry-cloud", "ruby-sparkle"];
const SIZES = ["retro", "medium", "large", "rectangle-40"];
const BASE = { retro: 40, medium: 85, large: 165, "rectangle-40": 350 };
const SUPP = { "raspberry-cloud": { retro: 6, medium: 8, large: 15, "rectangle-40": 20 }, "ruby-sparkle": { retro: 8, medium: 10, large: 17, "rectangle-40": 23 } };
const productOf = (size) => (size === "rectangle-40" ? "rectangle_cake" : "bento_cake");
const item = (design, size, extra = {}) => ({ product: productOf(size), size, shape: "round", flavors: ["vanilla"], design, extras: [], candles: [], ...extra });
const total = (it) => { const r = m.priceOrderItem(it); return r.ok ? r.total : r.reason; };

// ── 1. Les 8 combinaisons design × taille ─────────────────────────────────
for (const d of IDS) for (const s of SIZES) {
  const want = BASE[s] + SUPP[d][s];
  ok(total(item(d, s)) === want, `Serveur ${d} ${s} Vanilla = ${want}`, total(item(d, s)));
  ok(m.cust.calculateCartItemTotal(s, "round", "vanilla", d, [], []) === want, `Site (configurateur / panier) ${d} ${s} = ${want}`);
  ok(m.CAKE_DESIGNS[d][s] === SUPP[d][s] && m.cust.getStylePrice(d, s) === SUPP[d][s], `Supplément design ${d} ${s} = +${SUPP[d][s]} (site = serveur)`);
}
for (const d of IDS) {
  ok(Object.keys(m.CAKE_DESIGNS[d]).sort().join() === [...SIZES].sort().join(), `${d} : exactement les 4 tailles côté serveur`);
  ok(m.cust.getAvailableSizesForStyle(d).sort().join() === [...SIZES].sort().join(), `${d} : exactement les 4 tailles côté site`);
  for (const s of ["bento", "rectangle"]) ok(typeof total(item(d, s)) === "string", `${d} refusé en ${s}`);
  ok(m.rm.RECTANGLE_M_DESIGN_PRICES[d] === SUPP[d]["rectangle-40"], `rectangleM.ts ${d} = ${SUPP[d]["rectangle-40"]}`);
}

// ── 2. Goûts et extras : règles habituelles (mêmes extras que le Retro Cake) ──
ok(JSON.stringify(m.cust.getExcludedExtras("raspberry-cloud")) === JSON.stringify(m.cust.getExcludedExtras("retro-vintage"))
  && JSON.stringify(m.cust.getExcludedExtras("ruby-sparkle")) === JSON.stringify(m.cust.getExcludedExtras("retro-vintage")), "Extras exclus = ceux du Retro Cake (retro, bordure de perles)");
ok(JSON.stringify(m.cust.getCartExcludedExtras("raspberry-cloud")) === JSON.stringify(m.cust.getCartExcludedExtras("retro-vintage")), "Panier : mêmes règles d'extras que le Retro Cake");
ok(m.cust.designAllowedExtras["raspberry-cloud"] === undefined && m.cust.designAllowedExtras["ruby-sparkle"] === undefined, "Pas de liste blanche (comme le Retro Cake)");
// Extras réellement proposés sur la fiche (liste catalogExtras de Catalog.tsx), moins ceux du Retro Cake.
const catSrc = fs.readFileSync(path.join(REPO, "src/pages/Catalog.tsx"), "utf8");
const catalogExtras = [...catSrc.slice(catSrc.indexOf("const catalogExtras = ["), catSrc.indexOf("];", catSrc.indexOf("const catalogExtras = ["))).matchAll(/\{ id: "([^"]+)", name: "[^"]*", price: \{([^}]*)\}/g)]
  .map((x) => ({ id: x[1], price: Object.fromEntries([...x[2].matchAll(/(\w+): (\d+)/g)].map((y) => [y[1], Number(y[2])])) }));
ok(catalogExtras.length === 15, "Fiche : 15 extras dans catalogExtras", catalogExtras.length);
const offered = catalogExtras.filter((e) => !m.cust.getExcludedExtras("raspberry-cloud").includes(e.id));
ok(offered.length === 13, "Nuage / Rubis : 13 extras proposés (15 moins retro et bordure de perles)", offered.map((e) => e.id));
for (const s of ["retro", "medium", "large"]) for (const e of offered) {
  const srv = m.CAKE_EXTRAS[e.id]?.[s], fiche = e.price[s], panier = m.cust.getExtraPrice(e.id, s);
  ok(srv !== undefined && srv === fiche && srv === panier, `Extra ${e.id} en ${s} : ${srv} CHF (fiche = panier = serveur)`, { srv, fiche, panier });
}
// Sauf les suppléments qui suivent les couleurs ou l'intérieur (10.12.2026) :
// couleurs en plus, couleur foncée (CHF 4.50 en M), intérieur Gender Reveal (CHF 15 en M).
for (const e of Object.keys(m.CAKE_EXTRAS).filter((id) => !/^extra-colours-\d+$/.test(id) && id !== "dark-colour" && id !== "gender-reveal")) ok(typeof total(item("ruby-sparkle", "rectangle-40", { extras: [e] })) === "string", `Rectangle M : extra ${e} non vendu (règle M : aucun extra)`);
ok(total(item("raspberry-cloud", "medium", { flavors: ["salted-caramel"] })) === 85 + 8 + 5, "Medium Salted Caramel : +5 (Premium)");
ok(total(item("ruby-sparkle", "rectangle-40", { flavors: ["tiramisu"] })) === 350 + 23 + 20, "Rectangle M Tiramisu : +20 (Deluxe M)");
ok(typeof total(item("ruby-sparkle", "rectangle-40", { flavors: ["vanilla-gf"] })) === "string", "Rectangle M : sans gluten refusé (règle M)");
ok(total(item("raspberry-cloud", "large", { flavors: ["vanilla-gf"] })) === 165 + 15 + 15, "Large sans gluten : +15");
ok(total(item("raspberry-cloud", "retro", { shape: "heart" })) === 40 + 6 + 3, "Retro forme cœur : +3");
ok(m.priceOrderItem(item("ruby-sparkle", "large")).baseCakePrice === 165, "Base des remises = prix de la taille (supplément design non remisé)");

// ── 3. Noms FR / EN ──────────────────────────────────────────────────────
const NAMES = { "raspberry-cloud": ["Raspberry Cloud", "Nuage de Framboises"], "ruby-sparkle": ["Ruby Sparkle", "Éclat Rubis"] };
for (const [d, [en, fr]] of Object.entries(NAMES)) {
  ok(m.labels.designLabel(d) === en && m.labels.designLabel(d, "en") === en && m.labels.designLabel(d, "fr") === fr, `Site designLabel ${d} : ${en} / ${fr}`);
  ok(m.mail.designLabel(d, "en") === en && m.mail.designLabel(d, "fr") === fr, `E-mail designLabel ${d} : ${en} / ${fr}`);
  ok(m.rmSrv.cakeDesignName(d, "fr") === fr && m.cust.styleNamesFr[d] === fr, `Serveur = site (${fr})`);
  ok(m.manual.labelDesign(d) === fr && m.manual.labelDesign(d, "en") === en, `Commande manuelle (admin) : ${fr}`);
}
ok(m.labels.designLabel("golden-cake", "fr") === "Golden Cake" && m.mail.designLabel("golden-cake", "fr") === "Golden Cake", "Autres designs : nom inchangé");
ok(m.rmSrv.rectangleMDesignPrefix({ size: "rectangle-40", design: "retro-vintage" }, "fr") === "Retro Cake – ", "Préfixe Rectangle M des autres designs inchangé");

// ── 4. Catalogue du site (Catalog.tsx lu comme texte) ─────────────────────
const cat = fs.readFileSync(path.join(REPO, "src/pages/Catalog.tsx"), "utf8");
ok(/anchor: "original", ids: \["golden-cake", "rainbow-cake", "retro-ribbons-glitter", "raspberry-cloud", "ruby-sparkle"\]/.test(cat), "Collection Originale : 2 designs ajoutés");
for (const d of IDS) {
  const mm = cat.match(new RegExp(`styleId: "${d}",\\n(?:[^\\n]*\\n){0,3}?\\s*stylePrice: \\{([^}]*)\\}`));
  const want = `retro: ${SUPP[d].retro}, medium: ${SUPP[d].medium}, large: ${SUPP[d].large}, [RECTANGLE_M_SIZE]: ${SUPP[d]["rectangle-40"]}`;
  ok(!!mm && mm[1].trim() === want, `Catalog.tsx ${d} : ${want}`, mm?.[1]);
  ok(cat.includes(`"${d}": styleNamesFr["${d}"]`), `Catalog.tsx : nom FR de la carte ${d}`);
}
ok(cat.includes('"raspberry-cloud": "Un gâteau blanc décoré de framboises"') && cat.includes('"ruby-sparkle": "Un gâteau décoré de grenade et de raisins rouges"'), "Descriptions FR");
ok(cat.includes('description: "A white cake decorated with raspberries"') && cat.includes('description: "A cake decorated with pomegranate and red grapes"'), "Descriptions EN");
ok(cat.includes("styleName: (grAddon ? \"Gender Reveal · \" : \"\") + (styleNamesFr[selectedCake.styleId] ? t(selectedCake.styleName, styleNamesFr[selectedCake.styleId]) : selectedCake.styleName"), "Panier : nom du design dans la langue du parcours");
ok(cat.includes('selectedCake.styleId === "gender-reveal" || selectedCake.styleId === "raspberry-cloud"'), "Nuage de Framboises : base blanche enregistrée");
ok(!/—/.test([...cat.matchAll(/"(?:raspberry-cloud|ruby-sparkle)": "([^"]*)"/g)].map((x) => x[1]).join(" ")), "Textes client sans tiret long");

// ── 5. Commandes manuelles / lien de paiement admin ───────────────────────
const sb = { rpc: async () => ({ data: [], error: null }) };
const catalog = await m.buildManualOrderCatalog(sb);
for (const s of SIZES) ok(IDS.every((d) => catalog.cake.designs[s].includes(d)), `Admin : 2 designs proposés en ${s}`);
ok(!catalog.cake.designs.bento.includes("raspberry-cloud") && !catalog.cake.designs.rectangle.includes("ruby-sparkle"), "Admin : absents en Bento et Rectangle L");
const fulfil = [{ date: "2026-12-16", deliveryMethod: "pickup", slot: "14:00 – 15:00", itemIndexes: [0] }];
const quote = async (it) => (await m.quoteManualOrder(sb, { items: [it], fulfillments: fulfil, historical: false })).items[0];
let q = await quote(item("raspberry-cloud", "medium", { flavors: ["salted-caramel"], extras: ["gold-leaves"] }));
ok(q.error === null && q.total === 103, "Devis manuel : Nuage Medium Salted Caramel + feuilles d'or = 103", q);
ok(q.breakdown?.some((l) => l.kind === "design" && l.id === "raspberry-cloud" && l.amount === 8), "Devis manuel : ligne design +8 une seule fois", q.breakdown);
ok(m.manual.labelBreakdownLine({ kind: "design", id: "raspberry-cloud", amount: 8 }, null, "fr") === "Design Nuage de Framboises", "Détail du devis admin : « Design Nuage de Framboises »");
q = await quote(item("ruby-sparkle", "rectangle-40", { flavors: ["tiramisu"] }));
ok(q.error === null && q.total === 393, "Devis manuel : Éclat Rubis Rectangle M Tiramisu = 393", q);

// ── 6. Paiement complet (vraie fonction create-postfinance-payment) ──────
const db = { tables: {} };
const table = (t) => (db.tables[t] ??= []);
function query(t) {
  const filters = []; let op = "select", values = null, single = null, limitN = null, returning = false;
  const apply = () => table(t).filter((r) => filters.every((f) => f(r)));
  const run = () => {
    let rows;
    if (op === "insert" || op === "upsert") { const list = (Array.isArray(values) ? values : [values]).map((v) => ({ id: v.id ?? crypto.randomUUID(), ...v })); table(t).push(...list); rows = list; }
    else if (op === "update") { rows = apply(); rows.forEach((r) => Object.assign(r, values)); }
    else if (op === "delete") { rows = apply(); db.tables[t] = table(t).filter((r) => !rows.includes(r)); }
    else rows = apply();
    if (limitN != null) rows = rows.slice(0, limitN);
    if (op !== "select" && !returning && single == null) return { data: null, error: null };
    if (single === "maybe") return { data: rows[0] ?? null, error: null };
    if (single === "one") return rows[0] ? { data: rows[0], error: null } : { data: null, error: { code: "PGRST116", message: "no rows" } };
    return { data: rows, error: null, count: rows.length };
  };
  const b = {
    select() { if (op !== "select") returning = true; return b; }, insert(v) { op = "insert"; values = v; return b; }, upsert(v) { op = "upsert"; values = v; return b; },
    update(v) { op = "update"; values = v; return b; }, delete() { op = "delete"; return b; },
    eq(c, v) { filters.push((r) => r[c] === v); return b; }, neq(c, v) { filters.push((r) => r[c] !== v); return b; }, is(c, v) { filters.push((r) => (r[c] ?? null) === v); return b; },
    in(c, v) { filters.push((r) => v.includes(r[c])); return b; }, gte() { return b; }, lte() { return b; }, lt() { return b; }, gt() { return b; },
    not() { return b; }, or() { return b; }, filter() { return b; }, order() { return b; }, limit(n) { limitN = n; return b; },
    maybeSingle() { single = "maybe"; return b; }, single() { single = "one"; return b; },
    then(res, rej) { try { res(run()); } catch (e) { rej(e); } },
  };
  return b;
}
globalThis.__supa = { from: query, rpc: async () => ({ data: null, error: null }), auth: { getUser: async () => ({ data: { user: globalThis.__user ?? null }, error: null }) },
  storage: { from: () => ({ createSignedUrl: async () => ({ data: { signedUrl: "x" }, error: null }) }) } };
const pf = [];
globalThis.fetch = async (url, init = {}) => {
  const u = String(url); const body = init.body ? JSON.parse(init.body) : null;
  pf.push({ url: u, method: init.method ?? "GET", body });
  const json = (o) => new Response(JSON.stringify(o), { status: 200, headers: { "Content-Type": "application/json" } });
  if (/\/transactions\/search|\/transaction\/search/.test(u)) return json([]);
  if (/payment\/transactions?(\?|$)/.test(u) && (init.method ?? "GET") === "POST") return json({ id: 4242, state: "PENDING" });
  if (/payment-page/.test(u)) return json("https://checkout.test/pay/4242");
  return json({ id: 4242, state: "PENDING" });
};
globalThis.Deno = { env: { get: (k) => ({ SUPABASE_URL: "http://db.test", SUPABASE_SERVICE_ROLE_KEY: "x", SUPABASE_ANON_KEY: "x",
  POSTFINANCE_SPACE_ID: "1", POSTFINANCE_USER_ID: "2", POSTFINANCE_AUTHENTICATION_KEY: Buffer.from("k".repeat(32)).toString("base64"), SITE_BASE_URL: "https://site.test" })[k] } };
await build({ entryPoints: [path.join(FN, "create-postfinance-payment/index.ts")], bundle: true, format: "esm", platform: "node", outfile: path.join(tmp, "pay.mjs"), logLevel: "error", plugins: [alias] });
await import(path.join(tmp, "pay.mjs"));
const handler = globalThis.__handler;
let pd = new Date(Date.now() + 12 * 86400000);
while ([0, 1].includes(pd.getUTCDay())) pd = new Date(pd.getTime() + 86400000); // ni dimanche ni lundi
const pickup = pd.toISOString().slice(0, 10);
const USER = { id: "11111111-1111-4111-8111-111111111111", email: "client@test.ch", email_confirmed_at: "2026-09-01T00:00:00Z" };
async function pay(lang, pricing, siteTotal) {
  db.tables = { profiles: [{ id: USER.id, welcome_discount_used_at: "2026-01-01T00:00:00Z", welcome_discount_reserved_order_id: null }] };
  pf.length = 0; globalThis.__user = USER;
  const orderId = crypto.randomUUID();
  const orderItem = { product: pricing.product, size: pricing.size, shape: pricing.shape, flavor: pricing.flavors[0], style: pricing.design, extras: pricing.extras, total: siteTotal };
  const body = { orderId, language: lang, useWelcomeDiscount: false, orderItems: [orderItem], pricingItems: [pricing],
    order: { lang, first_name: "Claire", last_name: "Dupont", email: USER.email, phone: "+41790000000", delivery_method: "pickup", pickup_delivery_date: pickup, pickup_delivery_time: "14:00 – 15:00" },
    items: [{ sizeName: pricing.size, total: siteTotal }], customerEmail: USER.email, customerName: "Claire Dupont", customerPhone: "+41790000000" };
  const res = await handler(new Request("http://x/", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer user-jwt", origin: "https://site.test" }, body: JSON.stringify(body) }));
  const out = await res.json().catch(() => null);
  const txn = pf.find((x) => x.method === "POST" && x.body?.lineItems);
  const pending = table("pending_payments").find((r) => r.order_id === orderId);
  return { status: res.status, out, txn, order: pending?.payload?.order, items: pending?.payload?.items ?? pending?.payload?.orderItems };
}
// FR : Nuage de Framboises Medium, Salted Caramel (+5), feuilles d'or (+5) = 85 + 8 + 5 + 5 = 103
const FR = { product: "bento_cake", size: "medium", shape: "round", flavors: ["salted-caramel"], design: "raspberry-cloud", extras: ["gold-leaves"], candles: [] };
const frSite = m.cust.calculateCartItemTotal("medium", "round", "salted-caramel", "raspberry-cloud", ["gold-leaves"], []);
ok(frSite === 103, "FR : total configurateur / panier = 103", frSite);
let r = await pay("fr", FR, frSite);
ok(r.status === 200 && near(r.order?.total_amount, 103), "FR : montant serveur 103", { s: r.status, out: r.out, t: r.order?.total_amount });
const lineSum = (t) => (t?.body?.lineItems ?? []).reduce((s, li) => s + Number(li.amountIncludingTax ?? 0), 0);
ok(near(lineSum(r.txn), 103) && r.txn?.body?.currency === "CHF", "FR : PostFinance reçoit CHF 103", { cur: r.txn?.body?.currency, sum: lineSum(r.txn) });
// EN : Éclat Rubis Large cœur (+5), Tiramisu (+15), vermicelles (+6) = 165 + 17 + 5 + 15 + 6 = 208
const EN = { product: "bento_cake", size: "large", shape: "heart", flavors: ["tiramisu"], design: "ruby-sparkle", extras: ["sprinkles"], candles: [] };
const enSite = m.cust.calculateCartItemTotal("large", "heart", "tiramisu", "ruby-sparkle", ["sprinkles"], []);
ok(enSite === 208, "EN : total configurateur / panier = 208", enSite);
r = await pay("en", EN, enSite);
ok(r.status === 200 && near(r.order?.total_amount, 208), "EN : montant serveur 208", { s: r.status, out: r.out, t: r.order?.total_amount });
ok(near(lineSum(r.txn), 208) && r.txn?.body?.currency === "CHF", "EN : PostFinance reçoit CHF 208");
// Rectangle M payé en ligne
const RM = { product: "rectangle_cake", size: "rectangle-40", shape: "round", flavors: ["chocolate-lovers"], design: "ruby-sparkle", extras: [], candles: [] };
r = await pay("fr", RM, 350 + 23 + 15);
ok(r.status === 200 && near(r.order?.total_amount, 388) && near(lineSum(r.txn), 388), "Rectangle M Éclat Rubis Chocolate Lovers : CHF 388 à PostFinance", { s: r.status, out: r.out });
// Un total client trafiqué ne passe pas (le serveur refait le calcul).
r = await pay("fr", { ...FR, design: "raspberry-cloud", size: "bento" }, 46);
ok(r.status >= 400, "Nuage de Framboises en Bento : paiement refusé", r.status);

// ── 7. E-mails, facture PDF ──────────────────────────────────────────────
const orderFr = { id: "o1", order_number: "ORD-261216-0001", lang: "fr", first_name: "Claire", last_name: "Dupont", email: USER.email, created_at: "2026-12-09T10:00:00Z",
  total_amount: 103, delivery_method: "pickup", pickup_delivery_date: "2026-12-16", payment_status: "paid" };
const rowFr = { id: "i1", product: "bento_cake", size: "medium", shape: "round", flavors: ["Salted Butter Caramel"], design: "raspberry-cloud", extras: ["gold-leaves"], total: 103 };
const orderEn = { ...orderFr, id: "o2", order_number: "ORD-261216-0002", lang: "en", total_amount: 208 };
const rowEn = { id: "i2", product: "bento_cake", size: "large", shape: "heart", flavors: ["Tiramisu"], design: "ruby-sparkle", extras: ["sprinkles"], total: 208 };
const rowM = { id: "i3", product: "rectangle_cake", size: "rectangle-40", shape: "round", flavors: ["Chocolate Lovers"], design: "ruby-sparkle", extras: [], total: 388 };
ok(m.mail.physicalItemDescription(rowM, "fr") === "Éclat Rubis – Rectangle M · 40 parts — Chocolate Lovers", "E-mail FR Rectangle M : « Éclat Rubis – Rectangle M · 40 parts »", m.mail.physicalItemDescription(rowM, "fr"));
ok(m.mail.physicalItemDescription(rowM, "en") === "Ruby Sparkle – Rectangle M · 40 servings — Chocolate Lovers", "E-mail EN Rectangle M : « Ruby Sparkle – … »");
for (const f of ["invoice-pdf.ts", "order-received-email.ts", "cake-order-confirmation-email.ts"]) {
  ok(fs.readFileSync(path.join(FN, "_shared", f), "utf8").includes("${rectangleMDesignPrefix(item, lang)}"), `${f} : préfixe Rectangle M dans la langue de la commande`);
}
const pdfText = (b64) => {
  const buf = Buffer.from(b64, "base64"); const s = buf.toString("latin1"); let txt = "";
  for (const mm of s.matchAll(/stream\r?\n/g)) {
    const start = mm.index + mm[0].length; const end = s.indexOf("endstream", start);
    let chunk = buf.subarray(start, end); try { chunk = zlib.inflateSync(chunk); } catch { /* non compressé */ }
    const c = chunk.toString("latin1");
    for (const h of c.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g)) txt += Buffer.from(h[1], "hex").toString("latin1") + "\n";
    for (const p of c.matchAll(/\(((?:\\.|[^\\)])*)\)\s*Tj/g)) txt += p[1] + "\n";
  }
  return txt;
};
const pdfFr = await m.generateInvoicePdf(orderFr, [rowFr]);
const pdfEn = await m.generateInvoicePdf(orderEn, [rowEn]);
const pdfM = await m.generateInvoicePdf({ ...orderFr, id: "o3", order_number: "ORD-261216-0003", total_amount: 388 }, [rowM]);
if (OUT) { fs.writeFileSync(path.join(OUT, "facture-fr-nuage.pdf"), Buffer.from(pdfFr, "base64")); fs.writeFileSync(path.join(OUT, "facture-en-rubis.pdf"), Buffer.from(pdfEn, "base64")); fs.writeFileSync(path.join(OUT, "facture-fr-rubis-rectm.pdf"), Buffer.from(pdfM, "base64")); }
const tFr = pdfText(pdfFr), tEn = pdfText(pdfEn), tM = pdfText(pdfM);
ok(/Medium/.test(tFr) && /103/.test(tFr), "Facture FR : ligne Medium et total 103", tFr.slice(0, 400));
ok(/Large/.test(tEn) && /208/.test(tEn), "Facture EN : ligne Large et total 208", tEn.slice(0, 400));
ok(tM.includes("\xC9clat Rubis \x96 Rectangle M") || tM.includes("Éclat Rubis"), "Facture FR Rectangle M : « Éclat Rubis – Rectangle M »", tM.slice(0, 600));

// ── 8. Étiquette de production + admin ───────────────────────────────────
const labelItem = { id: "i1", order_id: "o1", product: "bento_cake", size: "medium", shape: "round", design: "raspberry-cloud", base_color: "white", decoration_color: null,
  ribbon_color: null, butterfly_color: null, extra: null, cake_text: "Joyeux anniversaire", text_color: "pink", text_style: "cursive", item_comment: null, quantity: 1, created_at: null,
  flavors: ["Salted Butter Caramel"], extras: ["gold-leaves"], date: "2026-12-16", slot: "14:00 – 15:00", delivery_method: "pickup", candles: null, excluded: null, badge: null,
  order: { id: "o1", order_number: "ORD-261216-0001", first_name: "Claire", last_name: "Dupont", manual: false, is_test: false } };
const lab = m.prod.cakeLabelsFor(labelItem)[0];
ok(lab?.design === "Nuage de Framboises", "Étiquette FR : Design « Nuage de Framboises »", lab?.design);
const lab2 = m.prod.cakeLabelsFor({ ...labelItem, design: "ruby-sparkle", size: "large", shape: "heart", base_color: "pink", flavors: ["Tiramisu"], extras: ["sprinkles"] })[0];
ok(lab2?.design === "Éclat Rubis", "Étiquette (commande EN) : Design « Éclat Rubis » (étiquettes en français)", lab2?.design);
const adminSrc = fs.readFileSync(path.join(REPO, "src/pages/AdminOrder.tsx"), "utf8");
ok(adminSrc.includes("designLabel(item.design, lang)"), "Détail commande admin : nom dans la langue de l'admin");
const myOrders = fs.readFileSync(path.join(REPO, "src/pages/MyOrders.tsx"), "utf8");
ok((myOrders.match(/designLabel\(item\.design, lang\)/g) || []).length === 2, "Mes commandes : nom dans la langue de la cliente");

ok(m.labels.cartStyleName({ style: "raspberry-cloud", styleName: "Nuage de Framboises" }, "en") === "Raspberry Cloud" && m.labels.cartStyleName({ style: "ruby-sparkle", styleName: "Ruby Sparkle" }, "fr") === "Éclat Rubis", "Panier / paiement : nom qui suit la langue affichée");
ok(m.labels.cartStyleName({ style: "golden-cake", styleName: "Golden Cake" }, "fr") === "Golden Cake", "Panier : autres designs inchangés (nom enregistré)");
const cartSrc = fs.readFileSync(path.join(REPO, "src/pages/Cart.tsx"), "utf8"), coSrc = fs.readFileSync(path.join(REPO, "src/pages/Checkout.tsx"), "utf8");
ok((cartSrc.match(/cartStyleName\(item, lang\)/g) || []).length === 3 && (coSrc.match(/cartStyleName\(item, lang\)/g) || []).length === 2, "Panier (3) et récapitulatif avant paiement (2) utilisent le nom traduit");
console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
