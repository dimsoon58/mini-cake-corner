// F50 (01.12.2026) — bons faits à la main « Offert » ou « Vendu » : création,
// préciser après coup, chiffres du mois séparés, ancienne signature encore
// utilisable, bons en ligne jamais offerts. Base locale PGlite, jamais Supabase.
//
//   cd supabase/tests/refunds
//   npm install --no-save @electric-sql/pglite
//   node test_gift_card_offered.mjs
import { freshDb } from "./load.mjs";
import fs from "fs";
import path from "path";

const M = path.resolve(import.meta.dirname, "../../migrations");
let passes = 0, fails = 0;
const check = (name, cond, extra) => { if (cond) { passes++; console.log("PASS", name); } else { fails++; console.log("FAIL", name, extra !== undefined ? JSON.stringify(extra) : ""); } };
const near = (a, b) => Math.abs(Number(a) - Number(b)) < 0.005;

const f35 = fs.readFileSync(`${M}/20261103120000_f35_influencer_codes.sql`, "utf8");
const f35Cancel = f35.slice(f35.indexOf("create or replace function public.cancel_workshop_seats_atomic("));
const db = await freshDb();
await db.exec(f35Cancel.slice(0, f35Cancel.indexOf("\n$$;") + 4));
for (const m of ["20261103154211_f37_gift_cards.sql", "20261103162501_f38_gift_card_redemption.sql",
  "20261103163824_f39_gift_card_admin.sql", "20261103194820_f40_workshop_gift_card.sql"]) {
  await db.exec(fs.readFileSync(`${M}/${m}`, "utf8"));
}
const one = async (sql, params) => (await db.query(sql, params)).rows[0];
const err = async (sql, params) => { try { await db.query(sql, params); return null; } catch (e) { return e.message; } };

// Avant F50 : un ancien bon fait à la main et un bon acheté en ligne.
await db.query(`select public.gift_card_create_manual('BCS-QLDM-AAAA', 45, 'Diana', null, 'Diana', null, 'fr', 6, null, 'mel@test')`);
await db.query(`insert into public.gift_cards (code, initial_amount, balance, status, source, buyer_name, buyer_email, paid_at, expires_at)
  values ('BCS-QNLX-AAAA', 130, 130, 'active', 'online', 'Sylvie', 's@x.ch', now(), now() + interval '12 months')`);

const F50 = fs.readFileSync(`${M}/20261201120000_f50_gift_card_offered.sql`, "utf8");
await db.exec(F50);
{
  let replay = null;
  try { await db.exec(F50); } catch (e) { replay = e.message; }
  check("F50 peut être rejouée", replay === null, replay);
}
const card = async (code) => (await one("select offered, payment_method from public.gift_cards where code = $1", [code]));
check("Ancien bon fait à la main : à préciser (null)", (await card("BCS-QLDM-AAAA")).offered === null);
check("Bon en ligne existant : vendu (false)", (await card("BCS-QNLX-AAAA")).offered === false);

// L'ancienne Edge Function (sans les 2 nouveaux paramètres) marche encore.
const old = (await one(`select public.gift_card_create_manual(p_code => 'BCS-QLDF-AAAA', p_amount => 20, p_buyer_name => 'X', p_buyer_email => null, p_recipient => null,
  p_message => null, p_lang => 'fr', p_months => 12, p_note => null, p_by => 'm', p_kind => 'amount', p_workshop_type => null, p_workshop_places => null) as r`)).r;
check("Ancienne signature (pendant le déploiement) : bon créé, à préciser", old.status === "active" && old.offered === null, old);

// Création F50.
const off = (await one(`select public.gift_card_create_manual('BCS-QFFR-AAAA', 45, 'Valentine', null, 'Valentine', null, 'fr', 6, 'influenceuse', 'mel@test',
  'amount', null, null, true, 'twint') as r`)).r;
check("Bon offert : offered true, pas de moyen de paiement (même si envoyé)", off.offered === true && off.payment_method === null, off);
const sold = (await one(`select public.gift_card_create_manual('BCS-SQLD-AAAA', 43, 'Monteiro', null, 'Deborah', null, 'fr', 6, null, 'mel@test',
  'amount', null, null, false, 'cash') as r`)).r;
check("Bon vendu : offered false, payé en cash", sold.offered === false && sold.payment_method === "cash", sold);
const ws = (await one(`select public.gift_card_create_manual('BCS-WKSP-AAAA', 170, 'Lou', null, null, null, 'fr', 12, null, 'mel@test',
  'workshop', 'piping', 2, true, null) as r`)).r;
check("Bon workshop offert", ws.kind === "workshop" && ws.offered === true, ws);
check("Moyen de paiement inconnu refusé", (await err(`select public.gift_card_create_manual('BCS-BADP-AAAA', 10, 'X', null, null, null, 'fr', 12, null, 'm', 'amount', null, null, false, 'bitcoin')`))?.includes("Moyen de paiement"));
const ev = (await one("select detail from public.gift_card_events e join public.gift_cards g on g.id = e.gift_card_id where g.code = 'BCS-SQLD-AAAA' and e.action = 'create_manual'")).detail;
check("Historique : offert / moyen de paiement notés", ev.offered === false && ev.paymentMethod === "cash", ev);

// Bons en ligne jamais offerts ; nouveaux bons en ligne sans « offered » acceptés.
check("Un bon en ligne ne peut pas être offert", !!(await err("update public.gift_cards set offered = true where code = 'BCS-QNLX-AAAA'")));
check("Nouveau bon en ligne sans « offered » (create-gift-card-payment) accepté",
  (await err(`insert into public.gift_cards (initial_amount, buyer_name, buyer_email, source) values (20, 'Y', 'y@x.ch', 'online')`)) === null);
check("Un bon offert ne garde pas de moyen de paiement", !!(await err("update public.gift_cards set payment_method = 'cash' where code = 'BCS-QFFR-AAAA'")));

// Résumé du mois.
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich" }).format(new Date());
let sum = (await one("select public.admin_gift_card_summary($1, $1) as r", [today])).r;
check("Résumé : vendus au studio 43 (1)", sum.manualSold.count === 1 && near(sum.manualSold.amount, 43), sum.manualSold);
check("Résumé : offerts 45 + 170 = 215 (2)", sum.offered.count === 2 && near(sum.offered.amount, 215), sum.offered);
check("Résumé : à préciser 45 + 20 = 65 (2)", sum.unspecified.count === 2 && near(sum.unspecified.amount, 65), sum.unspecified);
check("Résumé : « manual » garde le total (compatibilité) 323", sum.manual.count === 5 && near(sum.manual.amount, 323), sum.manual);
check("Résumé : vendus en ligne inchangé (130)", sum.sold.count === 1 && near(sum.sold.amount, 130), sum.sold);

// Préciser après coup.
const id = (await one("select id from public.gift_cards where code = 'BCS-QLDM-AAAA'")).id;
const set = (await one("select public.gift_card_set_offered($1, true, 'cash', 'mel@test') as r", [id])).r;
check("Ancien bon précisé « offert » (moyen de paiement ignoré)", set.offered === true && set.payment_method === null, set);
const back = (await one("select public.gift_card_set_offered($1, false, 'twint', 'mel@test') as r", [id])).r;
check("Puis changé en « vendu · TWINT »", back.offered === false && back.payment_method === "twint", back);
check("Choix obligatoire", (await err("select public.gift_card_set_offered($1, null, null, 'm')", [id]))?.includes("Offert ou Vendu"));
const onlineId = (await one("select id from public.gift_cards where code = 'BCS-QNLX-AAAA'")).id;
check("Bon en ligne : refusé", (await err("select public.gift_card_set_offered($1, true, null, 'm')", [onlineId]))?.includes("en ligne"));
check("Bon inconnu : refusé", (await err("select public.gift_card_set_offered(gen_random_uuid(), true, null, 'm')"))?.includes("introuvable"));
const evs = (await one("select count(*)::int n from public.gift_card_events where gift_card_id = $1 and action = 'set_offered'", [id])).n;
check("Historique : 2 changements notés", evs === 2, evs);

// Liste.
const list = (await one("select public.admin_gift_card_list(null, 'all') as r")).r;
const row = list.find((x) => x.code === "BCS-QLDM-AAAA");
check("Liste : offered + paymentMethod", row && row.offered === false && row.paymentMethod === "twint", row);
sum = (await one("select public.admin_gift_card_summary($1, $1) as r", [today])).r;
check("Résumé après précision : vendus 43 + 45 = 88, à préciser 20", near(sum.manualSold.amount, 88) && near(sum.unspecified.amount, 20), sum);

// Le bon s'utilise toujours au panier, offert ou non.
check("Bon offert utilisable au panier", (await one("select public.gift_card_lookup('BCS-QFFR-AAAA') as r")).r.ok === true);

// Droits : service role seulement.
const grants = (await one(`select has_function_privilege('anon', 'public.gift_card_set_offered(uuid, boolean, text, text)', 'execute') a,
  has_function_privilege('authenticated', 'public.gift_card_create_manual(text, numeric, text, text, text, text, text, integer, text, text, text, text, integer, boolean, text)', 'execute') b`));
check("Fonctions fermées au public", grants.a === false && grants.b === false, grants);
const overloads = (await one("select count(*)::int n from pg_proc where proname = 'gift_card_create_manual'")).n;
check("Une seule version de gift_card_create_manual", overloads === 1, overloads);

console.log(`\n${passes} PASS, ${fails} FAIL`);
process.exit(fails ? 1 : 0);
