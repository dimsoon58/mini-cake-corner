// Commande manuelle — modifier les coordonnées du client (01.12.2026) :
// contrôles, changements calculés, commande payée acceptée, annulée refusée,
// historique (e-mail + note), fiche client complétée sans rien écraser,
// e-mail / téléphone d'une autre fiche non copiés. Faux client Supabase en
// mémoire, aucun réseau.   node test_manual_customer_edit.mjs   (esbuild)
import { build } from "esbuild";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const FN = path.join(HERE, "../../functions/manage-manual-order");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cust-"));
const out = path.join(tmp, "b.mjs");
await build({ entryPoints: [path.join(FN, "customer-edit.ts")], bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "error" });
const m = await import(out);
let pass = 0, fail = 0;
const ok = (c, msg, extra) => { if (c) { pass++; console.log("PASS", msg); } else { fail++; console.log("FAIL", msg, extra !== undefined ? JSON.stringify(extra) : ""); } };

// ── Faux Supabase : tables en mémoire, filtres eq / is / neq / or simples ──
function fakeDb(tables) {
  const log = [];
  const match = (row, filters) => filters.every(([op, k, v]) => {
    if (op === "eq") return row[k] === v;
    if (op === "neq") return row[k] !== v;
    if (op === "is") return (row[k] ?? null) === v;
    if (op === "or") { const [a] = v.split(","); const col = a.split(".")[0]; return row[col] == null || row[col] === ""; }
    return true;
  });
  const from = (t) => {
    const st = { t, filters: [], op: "select", patch: null, row: null };
    const q = {
      select() { return q; }, limit() { return q; },
      eq(k, v) { st.filters.push(["eq", k, v]); return q; },
      neq(k, v) { st.filters.push(["neq", k, v]); return q; },
      is(k, v) { st.filters.push(["is", k, v]); return q; },
      or(v) { st.filters.push(["or", null, v]); return q; },
      update(p) { st.op = "update"; st.patch = p; return q; },
      insert(r) { st.op = "insert"; st.row = r; return q; },
      async maybeSingle() { const r = (tables[t] ?? []).filter((x) => match(x, st.filters)); return { data: r[0] ?? null, error: null }; },
      then(res) {
        const rows = tables[t] ?? (tables[t] = []);
        if (st.op === "insert") { rows.push({ ...st.row }); log.push(["insert", t, st.row]); return res({ data: [st.row], error: null }); }
        const hit = rows.filter((x) => match(x, st.filters));
        if (st.op === "update") { hit.forEach((x) => Object.assign(x, st.patch)); log.push(["update", t, st.patch, hit.length]); }
        return res({ data: hit.map((x) => ({ id: x.id })), error: null });
      },
    };
    return q;
  };
  return { from, log, tables };
}

const baseOrder = (extra = {}) => ({ id: "o1", created_via: "admin", order_validation: "approved", payment_status: "paid", first_name: "Léa", last_name: "", email: "", phone: "", customer_instagram: null, customer_ref_id: "c1", ...extra });

// ── Plan (pur) ──
let p = m.planCustomerEdit(baseOrder(), { customer: { first_name: "Léa", last_name: "Martin", email: "Lea@Example.ch ", phone: "079 123 45 67" } });
ok(p.ok && p.changed.join() === "last_name,email,phone", "Commande PAYÉE : modifiable ; nom, e-mail, téléphone changent", p);
ok(p.ok && p.next.email === "lea@example.ch", "E-mail en minuscules, sans espaces", p.next);
ok(m.planCustomerEdit(baseOrder({ order_validation: "cancelled" }), { customer: { first_name: "X" } }).reason === "cancelled", "Commande annulée : refusée");
ok(m.planCustomerEdit(baseOrder({ created_via: "website" }), { customer: { first_name: "X" } }).reason === "not_manual", "Commande du site : refusée");
ok(m.planCustomerEdit(null, {}).status === 404, "Commande inconnue : 404");
ok(m.planCustomerEdit(baseOrder(), { customer: { email: "pas-un-email" } }).error === "A valid email is required", "E-mail invalide refusé");
ok(m.planCustomerEdit(baseOrder(), { customer: {} }).reason === "input", "Tout vide : refusé (au moins un nom ou un contact)");
ok(m.planCustomerEdit(baseOrder(), { customer: { customer_instagram: "pas valide !!" } }).error === "The Instagram handle is not valid", "Instagram invalide refusé");
p = m.planCustomerEdit(baseOrder(), { customer: { first_name: "Léa", customer_instagram: "instagram.com/lea.cakes" } });
ok(p.ok && p.next.customer_instagram === "@lea.cakes" && p.changed.join() === "customer_instagram", "Instagram normalisé (@pseudo)", p);
ok(m.planCustomerEdit(baseOrder({ email: "lea@x.ch" }), { customer: { first_name: "Léa", email: "LEA@x.ch" } }).changed.length === 0, "Même e-mail en majuscules : aucun changement");
ok(m.planCustomerEdit(baseOrder(), { customer: { first_name: "Léa", email: "a@b.ch" }, expected: { first_name: "Lou" } }).reason === "changed", "Modifié entre-temps (autre fenêtre) : refusé");
ok(m.planCustomerEdit(baseOrder(), { customer: { first_name: "", email: "a@b.ch" } }).ok, "Effacer le prénom permis s'il reste un contact");
ok(m.normPhone("079 123 45 67") === "+41791234567" && m.normPhone("0041 79 123 45 67") === "+41791234567", "Téléphone normalisé comme en base");

// ── Appliquer ──
let db = fakeDb({
  orders: [baseOrder()],
  customers: [
    { id: "c1", first_name: "Léa", last_name: "", email: null, phone: "", merged_into: null },
    { id: "c2", first_name: "Autre", last_name: "", email: "lea@example.ch", email_norm: "lea@example.ch", phone: null, merged_into: null },
  ],
});
let order = db.tables.orders[0];
p = m.planCustomerEdit(order, { customer: { first_name: "Léa", last_name: "Martin", email: "lea@example.ch", phone: "079 123 45 67" }, expected: m.currentValues(order) });
let res = await m.applyCustomerEdit(db, order, p, "naglemelodie@gmail.com");
const o1 = db.tables.orders[0];
ok(o1.last_name === "Martin" && o1.email === "lea@example.ch" && o1.phone === "079 123 45 67" && o1.payment_status === "paid", "Commande mise à jour, toujours payée", o1);
const ev = db.tables.order_email_events?.[0];
ok(ev && ev.kind === "email_change" && ev.email === "lea@example.ch" && ev.previous_email === null && ev.created_by === "naglemelodie@gmail.com", "Historique e-mail (comme F29)", ev);
const note = db.tables.order_internal_notes?.[0];
ok(note && note.author_name === "Mel" && note.body.includes("Nom : (vide) → Martin") && note.body.includes("Téléphone : (vide) → 079 123 45 67"), "Note interne avec chaque changement", note);
const c1 = db.tables.customers[0];
ok(c1.last_name === "Martin" && c1.phone === "079 123 45 67" && c1.first_name === "Léa", "Fiche client : cases vides complétées (nom, téléphone)", c1);
ok(c1.email === null && res.customerSkipped.some((s) => s.field === "email"), "E-mail déjà sur une autre fiche : pas copié, signalé", res);
ok(res.customerFilled.sort().join() === "last_name,phone", "Réponse : cases complétées", res.customerFilled);

// Fiche déjà remplie : rien n'est écrasé.
db = fakeDb({ orders: [baseOrder({ email: "old@x.ch" })], customers: [{ id: "c1", first_name: "Léa", last_name: "Dupont", email: "old@x.ch", phone: "+41790000000", merged_into: null }] });
order = db.tables.orders[0];
p = m.planCustomerEdit(order, { customer: { first_name: "Lea", last_name: "Martin", email: "new@x.ch", phone: "078 111 22 33" } });
res = await m.applyCustomerEdit(db, order, p, "e.potapushina@gmail.com");
const c = db.tables.customers[0];
ok(c.last_name === "Dupont" && c.email === "old@x.ch" && c.phone === "+41790000000" && c.first_name === "Léa", "Fiche déjà remplie : rien d'écrasé", c);
ok(db.tables.orders[0].email === "new@x.ch" && db.tables.orders[0].last_name === "Martin", "La commande, elle, est corrigée");
ok(db.tables.order_internal_notes[0].author_name === "Eli" && db.tables.order_email_events[0].previous_email === "old@x.ch", "Eli, ancienne adresse gardée");

// Fiche fusionnée : on suit merged_into.
db = fakeDb({ orders: [baseOrder()], customers: [{ id: "c1", merged_into: "c9" }, { id: "c9", first_name: "Léa", last_name: null, email: "", phone: null, merged_into: null }] });
order = db.tables.orders[0];
p = m.planCustomerEdit(order, { customer: { first_name: "Léa", email: "lea@new.ch" } });
res = await m.applyCustomerEdit(db, order, p, "naglemelodie@gmail.com");
ok(db.tables.customers[1].email === "lea@new.ch" && res.customerFilled.join() === "email", "Fiche fusionnée : la fiche gardée est complétée", db.tables.customers);

// Rien de changé : aucune écriture.
db = fakeDb({ orders: [baseOrder({ email: "a@b.ch" })], customers: [] });
order = db.tables.orders[0];
p = m.planCustomerEdit(order, { customer: { first_name: "Léa", email: "a@b.ch" } });
res = await m.applyCustomerEdit(db, order, p, "naglemelodie@gmail.com");
ok(res.unchanged && db.log.length === 0, "Aucun changement : rien écrit", db.log);

// E-mail effacé : pas de ligne d'historique e-mail (colonne obligatoire), la note le garde.
db = fakeDb({ orders: [baseOrder({ email: "a@b.ch", phone: "079" })], customers: [] });
order = db.tables.orders[0];
p = m.planCustomerEdit(order, { customer: { first_name: "Léa", email: "", phone: "079" } });
res = await m.applyCustomerEdit(db, order, p, "naglemelodie@gmail.com");
ok(db.tables.orders[0].email === "" && !db.tables.order_email_events && db.tables.order_internal_notes[0].body.includes("E-mail : a@b.ch → (vide)"), "E-mail effacé : note seulement", db.tables);

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
