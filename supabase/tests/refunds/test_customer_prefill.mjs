// Commande manuelle — fiche client choisie dans l'éditeur (09.12.2026) :
// préremplissage, différences fiche/commande, rattachement à la fiche choisie
// (avec ou sans e-mail), homonymes, mise à jour facultative de la fiche,
// e-mail de fiche jamais remplacé, e-mail/téléphone d'une autre fiche non
// copiés. Faux client Supabase en mémoire, aucun réseau.
//   node test_customer_prefill.mjs   (esbuild)
import { build } from "esbuild";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.join(HERE, "../../..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "prefill-"));
const entry = path.join(tmp, "entry.ts");
fs.writeFileSync(entry, [
  `export * as link from ${JSON.stringify(path.join(REPO, "supabase/functions/manage-manual-order/customer-link.ts"))};`,
  `export * as ui from ${JSON.stringify(path.join(REPO, "src/lib/customerPicker.ts"))};`,
].join("\n"));
const out = path.join(tmp, "b.mjs");
await build({ entryPoints: [entry], bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "error" });
const m = await import(out);
let pass = 0, fail = 0;
const ok = (c, msg, extra) => { if (c) { pass++; console.log("PASS", msg); } else { fail++; console.log("FAIL", msg, extra !== undefined ? JSON.stringify(extra) : ""); } };

// ── Faux Supabase (tables en mémoire, rpc relink / check_phone) ──
const normEmail = (e) => (e ?? "").trim().toLowerCase() || null;
function fakeDb(customers, orders) {
  const tables = { customers: customers.map((c) => ({ merged_into: null, profile_id: null, company: null, ...c })), orders, customer_events: [] };
  const derived = (r, k) => k === "email_norm" ? normEmail(r.email) : k === "phone_norm" ? m.ui.normPhone(r.phone) : r[k];
  const match = (row, f) => f.every(([op, k, v]) => op === "eq" ? derived(row, k) === v : op === "neq" ? row[k] !== v : op === "is" ? (row[k] ?? null) === v : true);
  const rpcs = [];
  const from = (t) => {
    const st = { filters: [], op: "select", patch: null, row: null };
    const q = {
      select() { return q; }, limit() { return q; },
      eq(k, v) { st.filters.push(["eq", k, v]); return q; },
      neq(k, v) { st.filters.push(["neq", k, v]); return q; },
      is(k, v) { st.filters.push(["is", k, v]); return q; },
      update(p) { st.op = "update"; st.patch = p; return q; },
      insert(r) { st.op = "insert"; st.row = r; return q; },
      async maybeSingle() { const r = tables[t].filter((x) => match(x, st.filters)); return { data: r[0] ? { ...r[0] } : null, error: null }; },
      then(res) {
        if (st.op === "insert") { tables[t].push({ ...st.row }); return res({ data: null, error: null }); }
        const hit = tables[t].filter((x) => match(x, st.filters));
        if (st.op === "update") hit.forEach((x) => Object.assign(x, st.patch));
        return res({ data: hit.map((x) => ({ id: x.id })), error: null });
      },
    };
    return q;
  };
  const rpc = async (name, args) => {
    rpcs.push([name, args]);
    if (name === "relink_order_customer") {
      const o = tables.orders.find((x) => x.id === args.p_order);
      o.customer_ref_id = args.p_customer;
      tables.customer_events.push({ customer_id: args.p_customer, kind: "order_relinked" });
    }
    return { data: null, error: null };
  };
  return { from, rpc, tables, rpcs };
}

const BASE = [
  // Homonymes : deux « Sophie Martin ».
  { id: "c-sophie-1", first_name: "Sophie", last_name: "Martin", email: "sophie.m@example.ch", phone: "079 111 22 33" },
  { id: "c-sophie-2", first_name: "Sophie", last_name: "Martin", email: null, phone: "078 999 88 77" },
  // Cliente sans e-mail, sans nom de famille.
  { id: "c-nina", first_name: "Nina", last_name: null, email: null, phone: "076 555 44 33" },
  { id: "c-other", first_name: "Paul", last_name: "Roux", email: "paul@example.ch", phone: "079 000 00 01" },
  { id: "c-old", first_name: "Old", last_name: "Merged", email: null, phone: null, merged_into: "c-nina" },
];
const form = (x = {}) => ({ first_name: "", last_name: "", phone: "", email: "", company: "", instagram: "", lang: "fr", channel: "phone", ...x });

// ── 1. Règles de l'éditeur (pures) ──
const sophie1 = { id: "c-sophie-1", firstName: "Sophie", lastName: "Martin", email: "sophie.m@example.ch", phone: "079 111 22 33", company: null };
let f = m.ui.prefillFromRecord(form({ instagram: "@sophie" }), sophie1);
ok(f.first_name === "Sophie" && f.last_name === "Martin" && f.email === "sophie.m@example.ch" && f.phone === "079 111 22 33" && f.instagram === "@sophie" && f.channel === "phone",
  "Avec e-mail : prénom, nom, e-mail, téléphone préremplis ; Instagram et canal gardés", f);
const nina = { id: "c-nina", firstName: "Nina", lastName: null, email: null, phone: "076 555 44 33" };
f = m.ui.prefillFromRecord(form({ last_name: "Keller" }), nina);
ok(f.first_name === "Nina" && f.last_name === "Keller" && f.email === "" && f.phone === "076 555 44 33", "Sans e-mail : téléphone prérempli, case vide de la fiche ne vide pas le nom déjà tapé", f);
let d = m.ui.recordDiff(f, nina);
ok(d.fill.join() === "last_name" && d.update.length === 0 && !d.emailDiffers, "Nom tapé, absent de la fiche : seulement complété (pas de case à cocher)", d);
d = m.ui.recordDiff(form({ first_name: "Sophie", last_name: "Martin-Dupont", phone: "+41 79 111 22 33", email: "SOPHIE.M@example.ch" }), sophie1);
ok(d.update.join() === "last_name" && !d.emailDiffers, "Téléphone écrit autrement et e-mail en majuscules = identiques ; seul le nom diffère", d);
d = m.ui.recordDiff(form({ first_name: "Sophie", email: "nouvelle@example.ch" }), sophie1);
ok(d.emailDiffers && d.update.length === 0, "E-mail différent : signalé, jamais proposé à la mise à jour de la fiche", d);
d = m.ui.recordDiff(form({ first_name: "", phone: "" }), sophie1);
ok(d.update.length === 0 && d.fill.length === 0, "Champ vidé dans la commande : n'efface jamais la fiche", d);
ok(m.ui.sameContact({ email: "", phone: "0781234567" }, { id: "x", phone: "+41 78 123 45 67" }).join() === "phone"
  && m.ui.sameContact({ email: "Paul@Example.ch", phone: "" }, { id: "x", email: "paul@example.ch" }).join() === "email",
  "Avertissement « appartient déjà à une fiche » : téléphone et e-mail normalisés");

// ── 2. Serveur : demande ──
ok(m.link.parseLinkRequest({ customerRefId: "c-sophie-1" }).customerRefId === null, "Identifiant mal formé : ignoré (pas de fiche)");
const U = (n) => `00000000-0000-4000-8000-00000000000${n}`;
const r1 = m.link.parseLinkRequest({ customerRefId: U(1), updateCustomerRecord: true });
ok(r1.customerRefId === U(1) && r1.updateRecord, "Fiche + case cochée lues");
ok(m.link.parseLinkRequest({ updateCustomerRecord: true }).updateRecord === false, "Case cochée sans fiche : ignorée");

// ── 3. Serveur : rattachement et fiche ──
const by = "naglemelodie@gmail.com";
// a) Cliente sans e-mail, nouvelle commande (customer_ref_id écrit à l'insertion → pas de relink)
let db = fakeDb(BASE, [{ id: "o1", customer_ref_id: "c-nina" }]);
let cust = await m.link.resolveCustomer(db, "c-nina");
let res = await m.link.applyCustomerLink(db, { orderId: "o1", currentRefId: "c-nina", chosen: cust, order: { first_name: "Nina", last_name: "Keller", email: "", phone: "076 555 44 33" }, updateRecord: false, by });
ok(res.customerId === "c-nina" && !res.relinked && db.tables.orders[0].customer_ref_id === "c-nina", "Sans e-mail : commande rattachée à la fiche choisie (plus de nouvelle fiche en double)", res);
ok(db.tables.customers.find((c) => c.id === "c-nina").last_name === "Keller" && res.filled.join() === "last_name", "Sans e-mail : nom manquant de la fiche complété", res);
ok(db.tables.customers.length === BASE.length, "Aucune fiche créée");

// b) Fiche fusionnée : on suit merged_into
cust = await m.link.resolveCustomer(db, "c-old");
ok(cust?.id === "c-nina", "Fiche fusionnée choisie : la fiche conservée est utilisée");
ok(await m.link.resolveCustomer(db, "c-missing") === null, "Fiche disparue : null (le serveur répond « cherchez à nouveau »)");

// c) Homonymes : on choisit la 2e Sophie (sans e-mail) pour un brouillon rattaché à la 1re
db = fakeDb(BASE, [{ id: "o2", customer_ref_id: "c-sophie-1" }]);
cust = await m.link.resolveCustomer(db, "c-sophie-2");
res = await m.link.applyCustomerLink(db, { orderId: "o2", currentRefId: "c-sophie-1", chosen: cust, order: { first_name: "Sophie", last_name: "Martin", email: "", phone: "078 999 88 77" }, updateRecord: false, by });
ok(res.relinked && db.tables.orders[0].customer_ref_id === "c-sophie-2" && db.rpcs.some(([n, a]) => n === "relink_order_customer" && a.p_by === by),
  "Homonymes : brouillon déplacé sur la bonne Sophie, avec trace « order_relinked »", db.rpcs);
ok(db.tables.customers.find((c) => c.id === "c-sophie-1").phone === "079 111 22 33", "L'autre homonyme n'est pas touchée");

// d) Avec e-mail, case cochée : nom et téléphone mis à jour, e-mail de la fiche jamais remplacé
db = fakeDb(BASE, [{ id: "o3", customer_ref_id: "c-sophie-1" }]);
cust = await m.link.resolveCustomer(db, "c-sophie-1");
res = await m.link.applyCustomerLink(db, { orderId: "o3", currentRefId: "c-sophie-1", chosen: cust, order: { first_name: "Sophie", last_name: "Martin-Dupont", email: "autre@example.ch", phone: "079 222 33 44" }, updateRecord: true, by });
const s1 = db.tables.customers.find((c) => c.id === "c-sophie-1");
ok(s1.last_name === "Martin-Dupont" && s1.phone === "079 222 33 44" && s1.email === "sophie.m@example.ch" && res.updated.sort().join() === "last_name,phone",
  "Case cochée : nom et téléphone de la fiche mis à jour, e-mail de la fiche gardé", { s1, res });
const ev = db.tables.customer_events.find((e) => e.kind === "updated");
ok(ev && ev.created_by === by && ev.detail.before.last_name === "Martin" && ev.detail.after.phone === "079 222 33 44" && ev.detail.order_id === "o3",
  "Trace « updated » sur la fiche (avant / après, commande, auteur)", ev);
ok(db.rpcs.some(([n]) => n === "customer_check_phone"), "Téléphone changé : contrôle des doublons de téléphone relancé");

// e) Même chose, case NON cochée : la fiche ne change pas
db = fakeDb(BASE, [{ id: "o4", customer_ref_id: "c-sophie-1" }]);
cust = await m.link.resolveCustomer(db, "c-sophie-1");
res = await m.link.applyCustomerLink(db, { orderId: "o4", currentRefId: "c-sophie-1", chosen: cust, order: { first_name: "Sophie", last_name: "Martin-Dupont", email: "", phone: "079 222 33 44" }, updateRecord: false, by });
ok(db.tables.customers.find((c) => c.id === "c-sophie-1").last_name === "Martin" && res.updated.length === 0 && db.tables.customer_events.length === 0,
  "Case non cochée : correction pour cette commande seulement, fiche inchangée");

// f) Téléphone ou e-mail d'une AUTRE fiche : pas copiés
db = fakeDb(BASE, [{ id: "o5", customer_ref_id: "c-nina" }]);
cust = await m.link.resolveCustomer(db, "c-nina");
res = await m.link.applyCustomerLink(db, { orderId: "o5", currentRefId: "c-nina", chosen: cust, order: { first_name: "Nina", last_name: "", email: "paul@example.ch", phone: "079 000 00 01" }, updateRecord: true, by });
const n1 = db.tables.customers.find((c) => c.id === "c-nina");
ok(n1.email === null && n1.phone === "076 555 44 33" && res.skipped.map((x) => x.field).sort().join() === "email,phone",
  "E-mail et téléphone déjà sur la fiche de Paul : pas copiés, signalés", res);

// g) Sans fiche choisie : rien ne change (rattachement automatique habituel)
db = fakeDb(BASE, [{ id: "o6", customer_ref_id: "c-other" }]);
res = await m.link.applyCustomerLink(db, { orderId: "o6", currentRefId: "c-other", chosen: null, order: { first_name: "X", last_name: "", email: "", phone: "" }, updateRecord: true, by });
ok(res.customerId === "c-other" && db.rpcs.length === 0 && db.tables.customer_events.length === 0, "Sans fiche choisie : comportement d'avant, rien écrit");

// h) Une erreur de la base ne fait jamais échouer l'enregistrement
db = fakeDb(BASE, [{ id: "o7", customer_ref_id: null }]);
db.rpc = async () => ({ data: null, error: { message: "boom" } });
res = await m.link.applyCustomerLink(db, { orderId: "o7", currentRefId: null, chosen: await m.link.resolveCustomer(db, "c-nina"), order: { first_name: "Nina", last_name: "", email: "", phone: "" }, updateRecord: false, by });
ok(res.error && res.error.includes("boom"), "Erreur de rattachement : renvoyée comme avertissement, sans exception");

// ── 4. Câblage ──
const idx = fs.readFileSync(path.join(REPO, "supabase/functions/manage-manual-order/index.ts"), "utf8");
ok(/customer_ref_id: chosen\.id/.test(idx) && /reason: "customer_not_found"/.test(idx) && /customerLink/.test(idx) && /customerRecord:/.test(idx),
  "manage-manual-order : rattachement à l'insertion, fiche disparue refusée avant écriture, résultat renvoyé, fiche renvoyée par get");
const ed = fs.readFileSync(path.join(REPO, "src/pages/AdminManualOrderEditor.tsx"), "utf8");
ok(/customerRefId: customerRecord\?\.id/.test(ed) && /<CustomerPicker/.test(ed) && /setCustomerRecord\(picked\)/.test(ed) && /setCustomerRecord\(o\.customerRecord/.test(ed),
  "Éditeur : recherche, fiche envoyée à l'enregistrement, fiche gardée depuis « Nouvelle commande » d'une fiche et au rechargement");

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
