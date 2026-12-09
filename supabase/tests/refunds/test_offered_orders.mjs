// Commande offerte (09.12.2026, Mel) : commande manuelle à CHF 0 confirmée
// sans paiement (« Confirmer la commande offerte »), e-mail sans aucun prix
// ni facture, statut « Offerte ». Les e-mails des commandes payantes restent
// identiques octet pour octet à la version d'avant (origin/main).
//   node test_offered_orders.mjs   (esbuild installé)
import { build } from "esbuild";
import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
globalThis.Deno = { env: { get: () => undefined, toObject: () => ({}) } };
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "../../..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "offered-"));
let pass = 0, fail = 0;
const ok = (c, msg, extra) => { if (c) { pass++; console.log("PASS", msg); } else { fail++; console.log("FAIL", msg, extra !== undefined ? String(typeof extra === "string" ? extra : JSON.stringify(extra)).slice(0, 600) : ""); } };

const alias = { name: "alias", setup(b) {
  b.onResolve({ filter: /^@\// }, (a) => {
    const base = path.join(REPO, "src", a.path.slice(2));
    for (const ext of ["", ".ts", ".tsx", "/index.ts"]) if (fs.existsSync(base + ext) && fs.statSync(base + ext).isFile()) return { path: base + ext };
    return { path: base };
  });
  b.onLoad({ filter: /\.(png|jpe?g|webp|svg|gif)$/ }, (a) => ({ contents: `export default ${JSON.stringify(path.basename(a.path))};`, loader: "js" }));
} };
const bundle = async (entries, out) => {
  const entry = path.join(tmp, out + ".ts");
  fs.writeFileSync(entry, entries.join("\n"));
  await build({ entryPoints: [entry], bundle: true, format: "esm", platform: "node", outfile: path.join(tmp, out + ".mjs"), logLevel: "error", plugins: [alias] });
  return import(path.join(tmp, out + ".mjs"));
};

// Copie des modèles d'avant (origin/main) pour la comparaison octet pour octet.
const OLD = path.join(tmp, "old");
for (const f of fs.readdirSync(path.join(REPO, "supabase/functions/_shared"))) {
  fs.mkdirSync(path.join(OLD, "_shared"), { recursive: true });
  try { fs.writeFileSync(path.join(OLD, "_shared", f), execSync(`git -C ${JSON.stringify(REPO)} show origin/main:supabase/functions/_shared/${f}`, { maxBuffer: 1 << 26 })); }
  catch { fs.copyFileSync(path.join(REPO, "supabase/functions/_shared", f), path.join(OLD, "_shared", f)); }
}
const NEW = await bundle([
  `export * as cake from ${JSON.stringify(path.join(REPO, "supabase/functions/_shared/cake-order-confirmation-email.ts"))};`,
  `export * as ws from ${JSON.stringify(path.join(REPO, "supabase/functions/_shared/workshop-confirmation-email.ts"))};`,
  `export * as money from ${JSON.stringify(path.join(REPO, "supabase/functions/_shared/confirmation-money.ts"))};`,
], "new");
const PREV = await bundle([
  `export * as cake from ${JSON.stringify(path.join(OLD, "_shared/cake-order-confirmation-email.ts"))};`,
  `export * as ws from ${JSON.stringify(path.join(OLD, "_shared/workshop-confirmation-email.ts"))};`,
], "prev");
const SITE = await bundle([
  `export * from ${JSON.stringify(path.join(REPO, "src/lib/manualOrderPayment.ts"))};`,
  `export { manualStatusLabel, MANUAL_STATUS_LABELS, OFFERED_STATUS_LABEL } from ${JSON.stringify(path.join(REPO, "src/lib/manualOrders.ts"))};`,
], "site");

// ── Données ────────────────────────────────────────────────────────────
const baseOrder = { id: "11111111-2222-3333-4444-555555555555", order_number: "ORDM-26120901", first_name: "Léa", last_name: "Exemple", email: "lea@example.test",
  customer_language: "fr", pickup_delivery_date: "2026-12-12", pickup_delivery_slot: "14:00 – 15:00", delivery_method: "pickup",
  total_amount: 0, express_surcharge_amount: 0, delivery_fee: 0, price_adjustment_amount: -75, payment_status: "paid" };
const cake = { id: "c1", product: "bento_cake", size: "retro", shape: "round", flavors: ["Vanilla"], design: "heart-bomb", base_color: "pink", decoration_color: "red", total: 75, quantity: 1 };
const workshop = { id: "w1", product: "workshop", workshop_type: "paint", workshop_date: "2026-12-13", workshop_time: "13:00", workshop_participants: 2, workshop_unit_price: 65, total: 130 };

// ── E-mail gâteau offert ────────────────────────────────────────────────
const off = NEW.cake.renderCakeOrderConfirmationEmail(baseOrder, [cake], [], { offered: true });
ok(!/CHF/.test(off.html), "Gâteau offert : aucun « CHF » dans l'e-mail", off.html.match(/.{60}CHF.{40}/)?.[0]);
ok(!/>\s*(Prix|Total)\s*</.test(off.html) && !/Montant/.test(off.html), "Gâteau offert : ni colonne Prix, ni Total, ni Montant");
ok(off.html.includes("Elle vous est offerte par Bento Cake Studio."), "Gâteau offert : phrase « offerte »");
ok(/Récapitulatif de la commande/.test(off.html) && off.html.includes("Retro"), "Gâteau offert : récapitulatif des articles gardé (sans prix)");
ok(!/paiement/i.test(off.html.replace(/<style[\s\S]*?<\/style>/g, "")), "Gâteau offert : aucune mention de paiement");
ok(off.subject === "Confirmation de commande — n° ORDM-26120901", "Gâteau offert : même sujet que d'habitude");
const offEn = NEW.cake.renderCakeOrderConfirmationEmail({ ...baseOrder, lang: "en" }, [cake], [], { offered: true });
ok(offEn.html.includes("It is offered to you by Bento Cake Studio.") && !/CHF/.test(offEn.html), "Gâteau offert (anglais) : sans prix, phrase traduite");
const mixed = NEW.cake.renderCakeOrderConfirmationEmail(baseOrder, [cake, workshop], [], { offered: true });
ok(!/CHF/.test(mixed.html) && mixed.html.includes("Atelier Peinture"), "Commande mixte offerte : workshop listé, aucun prix (ni par personne ni total)");

// ── E-mail workshop seul offert ─────────────────────────────────────────
const wsOff = NEW.ws.renderWorkshopConfirmationEmail(baseOrder, [workshop], { confirmed: true, offered: true });
ok(!/CHF/.test(wsOff.html), "Workshop offert : aucun « CHF »", wsOff.html.match(/.{60}CHF.{40}/)?.[0]);
ok(wsOff.html.includes("cette réservation vous est offerte") && !/paiement a bien été reçu/.test(wsOff.html), "Workshop offert : place réservée, offerte, pas « paiement reçu »");

// ── Commandes payantes : e-mails inchangés (octet pour octet) ───────────
const paidOrder = { ...baseOrder, total_amount: 75, price_adjustment_amount: 0 };
ok(NEW.cake.renderCakeOrderConfirmationEmail(paidOrder, [cake], []).html === PREV.cake.renderCakeOrderConfirmationEmail(paidOrder, [cake], []).html, "Gâteau payant : e-mail identique à avant");
ok(NEW.cake.renderCakeOrderConfirmationEmail(paidOrder, [cake, workshop], []).html === PREV.cake.renderCakeOrderConfirmationEmail(paidOrder, [cake, workshop], []).html, "Commande mixte payante : e-mail identique à avant");
const pd = { paymentDue: true, money: { total: 75, afterCancellation: false, paid: 0, toPay: 75, refunded: 0, refundDue: 0 } };
ok(NEW.cake.renderCakeOrderConfirmationEmail(paidOrder, [cake], [], pd).html === PREV.cake.renderCakeOrderConfirmationEmail(paidOrder, [cake], [], pd).html, "Paiement sur place : e-mail identique à avant");
for (const confirmed of [true, false]) {
  ok(NEW.ws.renderWorkshopConfirmationEmail(paidOrder, [workshop], { confirmed }).html === PREV.ws.renderWorkshopConfirmationEmail(paidOrder, [workshop], { confirmed }).html, `Workshop payant (confirmed=${confirmed}) : e-mail identique à avant`);
}

// ── Règle « offerte » ───────────────────────────────────────────────────
ok(NEW.money.isOfferedOrder({ total_amount: 0 }) && NEW.money.isOfferedOrder({ total_amount: "0.00" }), "Serveur : total 0 → offerte");
ok(!NEW.money.isOfferedOrder({ total_amount: 0.05 }) && !NEW.money.isOfferedOrder({ total_amount: null }) && !NEW.money.isOfferedOrder({}), "Serveur : 0.05 / sans total → pas offerte");
ok(SITE.isOfferedTotal(0) && SITE.isOfferedTotal("0") && !SITE.isOfferedTotal(null) && !SITE.isOfferedTotal(undefined) && !SITE.isOfferedTotal("") && !SITE.isOfferedTotal(12), "Site : même règle (0 seulement)");
ok(SITE.manualStatusLabel({ total_amount: 0, payment_status: "paid", is_draft: false }).fr === "Offerte", "Statut : payée à CHF 0 → « Offerte »");
ok(SITE.manualStatusLabel({ total_amount: 40, payment_status: "paid", is_draft: false }).fr === "Payée", "Statut : payée à CHF 40 → « Payée »");
ok(SITE.manualStatusLabel({ total_amount: 0, payment_status: "pending", is_draft: false }).fr === "En attente de paiement", "Statut : CHF 0 pas encore confirmée → en attente");
const body = SITE.confirmOfferedBody("o1", true, "1234");
ok(body.action === "confirm_offered" && body.sendConfirmation === true && !("paymentMethod" in body) && !("paidOn" in body), "Site : demande confirm_offered sans moyen ni date de paiement");
ok(/n'est plus de CHF 0/.test(SITE.confirmOfferedErrorText({ reason: "not_free" }, (e, f) => f)), "Site : refus « total plus à 0 » expliqué");
ok(/sans prix, sans facture/.test(SITE.confirmOfferedSuccess({ email: { requested: true, sent: true } }, (e, f) => f).text), "Site : succès « sans prix, sans facture »");

// ── Fonctions (lecture du code) ─────────────────────────────────────────
const read = (p) => fs.readFileSync(path.join(REPO, p), "utf8");
const mmo = read("supabase/functions/manage-manual-order/index.ts");
const iGuard = mmo.indexOf('reason: "not_free"'), iRpc = mmo.indexOf('supabase.rpc("mark_manual_order_paid"');
ok(mmo.includes('action === "confirm_offered"') && iGuard > 0 && iGuard < iRpc, "manage-manual-order : confirm_offered refusé si le total n'est pas 0, avant tout changement");
ok(/const method = offered \? "other"/.test(mmo) && /offered \? OFFERED_NOTE/.test(mmo) && mmo.includes('const OFFERED_NOTE = "Commande offerte"'), "manage-manual-order : méthode « other », note « Commande offerte »");
const smoc = read("supabase/functions/send-manual-order-confirmation/index.ts");
ok(/if \(!offered\) \{\s*pdfBase64 = await generateInvoicePdf/.test(smoc) && smoc.includes("...(pdfBase64 ? { attachments"), "Confirmation : commande offerte → pas de facture générée ni jointe");
ok(smoc.includes("...(offered ? {} : { invoice_path: storagePath })"), "Confirmation : commande offerte → aucune facture enregistrée");
ok(smoc.includes("offered: isOfferedOrder(order)") && smoc.includes("isOfferedOrder(order) ? { offered: true } : {}"), "Confirmation : les deux modèles reçoivent « offerte »");
const roc = read("supabase/functions/resend-order-confirmation/index.ts");
ok(/kind === "confirmation" && isOfferedOrder\(o\)\s*\?\s*\{ offered: true \}/.test(roc), "Renvoyer la confirmation : commande offerte → sans prix");

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
