// Supplément proposé au client (09.12.2026, Mel) : l'admin modifie dans
// « Modifier » et clique « Proposer au client » ; rien ne change tant que le
// client n'a pas payé. Payer → PostFinance, la modification s'applique à
// l'autorisation puis le supplément est débité ; Garder → rien ne change ;
// délai 3 jours avant la date. Vraies fonctions manage-manual-order,
// supplement-proposal, pay-order-link, postfinance-webhook sur le schéma de
// production (PGlite). PostFinance, Resend et le stockage sont simulés.
//
//   cd supabase/tests/refunds
//   npm install --no-save @electric-sql/pglite esbuild pdf-lib@1.17.1
//   node test_supplement_proposal.mjs
import { freshDb } from "./load.mjs";
import { build } from "esbuild";
import fs from "fs";
import path from "path";
import os from "os";

process.on("unhandledRejection", (e) => { console.log("ERROR:", e?.stack ?? e); process.exit(2); });

const ROOT = path.resolve(import.meta.dirname, "../..");
const REPO = path.resolve(ROOT, "..");
const MIG = path.join(ROOT, "migrations");
let fails = 0, passes = 0;
const check = (name, cond, extra) => { if (cond) { passes++; console.log("PASS", name); } else { fails++; console.log("FAIL", name, extra !== undefined ? JSON.stringify(extra).slice(0, 900) : ""); } };

const migrations = fs.readdirSync(MIG).filter((f) => /^202610(02(09|10|11|12|13|14|16|17|18|19)|03|04|05|06|13)/.test(f) || /_f(34|41|43|45|46|47|49)_|christmas_log_product|_supplement_proposals/.test(f)).sort().map((f) => path.join(MIG, f));
const db = await freshDb({ migrations });
const q = async (sql, p) => (await db.query(sql, p)).rows;
const one = async (sql, p) => (await q(sql, p))[0];

// ── supabase-js minimal → SQL ────────────────────────────────────────────
const fmt = (v, type) => (v instanceof Date ? (type === 1082 ? v.toISOString().slice(0, 10) : v.toISOString()) : v);
const val = (v) => (v !== null && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date) ? JSON.stringify(v) : v);
function from(table) {
  let cols = "*", orderBy = "", lim = "", op = "select", values = null, single = null, returning = false; const where = []; const params = [];
  const p = (v) => { params.push(val(v)); return `$${params.length}`; };
  const b = {
    select(c) { if (op !== "select") returning = true; cols = (c ?? "*").split(",").map((s) => s.trim()).filter(Boolean).join(", "); return b; },
    update(v) { op = "update"; values = v; return b; },
    insert(v) { op = "insert"; values = v; return b; },
    delete() { op = "delete"; return b; },
    eq(c, v) { where.push(`${c}::text = ${p(String(v))}`); return b; },
    neq(c, v) { where.push(`${c}::text is distinct from ${p(String(v))}`); return b; },
    gte(c, v) { where.push(`${c} >= ${p(v)}`); return b; },
    lte(c, v) { where.push(`${c} <= ${p(v)}`); return b; },
    lt(c, v) { where.push(`${c} < ${p(v)}`); return b; },
    in(c, v) { where.push(`${c}::text = any(${p(v.map(String))}::text[])`); return b; },
    is(c, v) { where.push(v === null ? `${c} is null` : `${c} is ${v}`); return b; },
    not(c, o, v) { if (o === "is") where.push(`${c} is not ${v === null ? "null" : v}`); else if (o === "in") where.push(`not (${c}::text = any(${p(String(v).replace(/[()]/g, "").split(","))}::text[]))`); return b; },
    or(expr) { where.push(`(${expr.split(",").map((t) => { const [c, o, ...v] = t.split("."); return o === "is" ? `${c} is ${v.join(".")}` : `${c}::text = ${p(v.join("."))}`; }).join(" or ")})`); return b; },
    order(c, o = {}) { orderBy = ` order by ${c} ${o.ascending === false ? "desc" : "asc"}`; return b; },
    limit(n) { lim = ` limit ${Number(n)}`; return b; },
    maybeSingle() { single = "maybe"; return b; },
    single() { single = "one"; return b; },
    then(res, rej) {
      const w = where.length ? ` where ${where.join(" and ")}` : "";
      const ret = returning ? cols : "id";
      let sql;
      if (op === "update") sql = `update public.${table} set ${Object.entries(values).map(([k, v]) => `${k} = ${p(v)}`).join(", ")}${w} returning ${ret}`;
      else if (op === "delete") sql = `delete from public.${table}${w} returning id`;
      else if (op === "insert") {
        const rows = Array.isArray(values) ? values : [values];
        const ks = Object.keys(rows[0]);
        sql = `insert into public.${table} (${ks.join(", ")}) values ${rows.map((r) => `(${ks.map((k) => p(r[k])).join(", ")})`).join(", ")} returning ${ret}`;
      } else sql = `select ${cols} from public.${table}${w}${orderBy}${lim}`;
      db.query(sql, params)
        .then((r) => {
          const rows = r.rows.map((row) => Object.fromEntries(r.fields.map((f) => [f.name, fmt(row[f.name], f.dataTypeID)])));
          if (single) return res({ data: rows[0] ?? null, error: single === "one" && !rows[0] ? { message: "no rows", code: "PGRST116" } : null });
          res({ data: op !== "select" && !returning ? null : rows, error: null });
        })
        .catch((e) => res({ data: null, error: { message: e.message, code: e.code } }))
        .catch(rej);
    },
  };
  return b;
}
const SINGLE_ROW = ["cancel_workshop_seats_atomic"];
const rpc = async (fn, args = {}) => {
  const ks = Object.keys(args);
  try {
    const res = await db.query(`select * from public.${fn}(${ks.map((k, i) => `${k} => $${i + 1}`).join(", ")})`, ks.map((k) => val(args[k])));
    const cols = res.fields.map((f) => f.name);
    if (cols.length === 1 && cols[0] === fn) return { data: res.rows[0]?.[fn] ?? null, error: null };
    const rows = res.rows.map((row) => Object.fromEntries(res.fields.map((f) => [f.name, fmt(row[f.name], f.dataTypeID)])));
    return { data: SINGLE_ROW.includes(fn) ? rows[0] ?? null : rows, error: null };
  } catch (e) { return { data: null, error: { code: e.code, message: e.message } }; }
};

// Stockage simulé (bucket « invoice »)
const stored = new Map();
const storage = { from: (bucket) => ({
  upload: async (p, bytes) => { stored.set(`${bucket}/${p}`, bytes); return { data: { path: p }, error: null }; },
  createSignedUrl: async (p) => ({ data: { signedUrl: `https://storage.test/${bucket}/${p}?sig` }, error: null }),
  createSignedUploadUrl: async (p) => ({ data: { token: "t", path: p }, error: null }),
  getPublicUrl: (p) => ({ data: { publicUrl: `https://storage.test/${bucket}/${p}` } }),
}) };

// JWT factices ; getUser simulé par jeton entier.
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = (email, sid) => `${b64({ alg: "HS256" })}.${b64({ email, session_id: sid })}.sig`;
const MEL = jwt("naglemelodie@gmail.com", "s1");
const USERS = { [MEL]: "naglemelodie@gmail.com" };

// ── Réseau simulé : Resend (avec Idempotency-Key), logo du site ───────────
const net = [];
let failNextResend = false;
const resendKeys = new Map();
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  const headers = init.headers ?? {};
  const body = init.body && typeof init.body === "string" ? JSON.parse(init.body) : null;
  net.push({ url: u, headers, body });
  if (u.startsWith("https://api.resend.com/")) {
    if (failNextResend) { failNextResend = false; return new Response(JSON.stringify({ message: "down" }), { status: 500 }); }
    const key = headers["Idempotency-Key"];
    if (key && resendKeys.has(key)) return new Response(JSON.stringify({ id: resendKeys.get(key) }), { status: 200 });
    const id = `em_${net.length}`;
    if (key) resendKeys.set(key, id);
    return new Response(JSON.stringify({ id }), { status: 200 });
  }
  if (/logo-red-email\.png$/.test(u)) return new Response("absent", { status: 404 });
  if (u.startsWith("https://checkout.postfinance.ch/api/v2.0/")) return pfHandle(u.slice("https://checkout.postfinance.ch/api/v2.0".length), init.method ?? "GET", body);
  throw new Error(`réseau interdit dans ce test : ${u}`);
};
const delivered = () => {
  const seen = new Set(); const out = [];
  for (const c of net.filter((c) => c.url.startsWith("https://api.resend.com/"))) {
    const k = c.headers["Idempotency-Key"];
    if (k && seen.has(k)) continue;
    if (k) seen.add(k);
    out.push(c);
  }
  return out;
};
const EMAIL = "test-interne@bentocakestudio.ch";
const mailsTo = () => delivered().filter((c) => c.body?.to?.includes(EMAIL));

const ENV = { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "service", ADMIN_ORDER_PIN: "4711", MAKE_CANCEL_SECRET: "make-secret-123", RESEND_API_KEY: "re_test",
  SITE_BASE_URL: "https://site.test", POSTFINANCE_SPACE_ID: "1", POSTFINANCE_USER_ID: "2", POSTFINANCE_AUTHENTICATION_KEY: Buffer.from("k".repeat(32)).toString("base64"), POSTFINANCE_WEBHOOK_SECRET: "whs" };

// ── PostFinance simulé ───────────────────────────────────────────────────
const pf = new Map(); let pfSeq = 1000;
const pfOps = [];
function pfHandle(p, method, body) {
  const ok = (o) => new Response(JSON.stringify(o), { status: 200 });
  pfOps.push(`${method} ${p}`);
  if (method === "POST" && p === "/payment/transactions") {
    const id = ++pfSeq; pf.set(String(id), { id, state: "PENDING", ...body }); return ok({ id, state: "PENDING" });
  }
  let m = p.match(/^\/payment\/transactions\/(\d+)\/payment-page-url$/);
  if (m) return ok(`https://pay.test/${m[1]}`);
  m = p.match(/^\/payment\/transactions\/(\d+)\/(complete-online|void-online)$/);
  if (m) {
    const tx = pf.get(m[1]);
    if (!tx || tx.state !== "AUTHORIZED") return new Response(JSON.stringify({ message: "bad state" }), { status: 409 });
    if (failNextCapture && m[2] === "complete-online") { failNextCapture = false; return new Response("{}", { status: 500 }); }
    tx.state = m[2] === "complete-online" ? "COMPLETED" : "VOIDED"; return ok({ state: tx.state });
  }
  m = p.match(/^\/payment\/transactions\/(\d+)$/);
  if (m) { const tx = pf.get(m[1]); return tx ? ok({ id: tx.id, state: tx.state, merchantReference: tx.merchantReference }) : new Response("{}", { status: 404 }); }
  throw new Error(`PostFinance non simulé : ${method} ${p}`);
}
let failNextCapture = false;
globalThis.Deno = { env: { get: (k) => ENV[k] } };
const pending = [];
globalThis.EdgeRuntime = { waitUntil: (p) => pending.push(p) };
const settle = async () => { while (pending.length) await pending.shift(); };

const fns = {};
globalThis.__supa = {
  from, rpc, storage,
  auth: { getUser: async (j) => ({ data: { user: USERS[j] ? { email: USERS[j] } : null }, error: null }) },
  functions: {
    invoke: async (name, { body } = {}) => {
      if (!fns[name]) return { data: null, error: { message: `fonction ${name} non simulée` } };
      const r = await fns[name](new Request("http://x/", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer service" }, body: JSON.stringify(body ?? {}) }));
      const data = await r.json();
      return r.ok ? { data, error: null } : { data: null, error: { message: data?.error ?? "error" } };
    },
  },
};


const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hi-"));
fs.writeFileSync(path.join(tmp, "serve.mjs"), "export function serve(h) { globalThis.__handler = h; }");
fs.writeFileSync(path.join(tmp, "fontkit.mjs"), "export default {};");
fs.writeFileSync(path.join(tmp, "supa.mjs"), "export function createClient() { return globalThis.__supa; }");
const NAMES = ["admin-pin", "manage-manual-order", "send-manual-order-confirmation", "pay-order-link", "postfinance-webhook", "supplement-proposal"];
for (const name of NAMES) {
  await build({ entryPoints: [path.join(ROOT, `functions/${name}/index.ts`)], bundle: true, format: "esm", platform: "node", outfile: path.join(tmp, `${name}.mjs`), logLevel: "error",
    nodePaths: [path.resolve(ROOT, "../node_modules")],
    plugins: [{ name: "m", setup(b) {
      b.onResolve({ filter: /^https:\/\/deno\.land/ }, () => ({ path: path.join(tmp, "serve.mjs") }));
      b.onResolve({ filter: /^npm:@supabase/ }, () => ({ path: path.join(tmp, "supa.mjs") }));
      b.onResolve({ filter: /^npm:@pdf-lib\/fontkit/ }, () => ({ path: path.join(tmp, "fontkit.mjs") }));
      b.onResolve({ filter: /^npm:pdf-lib/ }, () => ({ path: process.env.PDFLIB ?? path.resolve(ROOT, "../node_modules/pdf-lib/cjs/index.js") }));
    } }] });
  await import(path.join(tmp, `${name}.mjs`));
  fns[name] = globalThis.__handler;
}
const call = async (name, body, { token = MEL } = {}) => {
  const r = await fns[name](new Request("http://x/", { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) }));
  const out = { status: r.status, body: await r.json() };
  await settle();
  return out;
};
const T = (await call("admin-pin", { action: "unlock", pin: "4711" })).body.data.token;
const S = { _adminSession: T, pin: "__session__" };


const zToday = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich" }).format(new Date());
// Un mardi–vendredi à plus de 16 jours (jamais un jour fermé).
const workday = (n) => { const d = new Date(`${zToday}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); while (![2, 3, 4, 5].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
const D1 = workday(20);
const cakeItem = (flavor = "vanilla") => ({ product: "bento_cake", size: "bento", shape: "round", flavors: [flavor], design: "normal-without-border", extras: [], candles: [] });
const wsItem = (sid, n) => ({ product: "workshop", workshop_session_id: sid, workshop_participants: n, workshop_sponge_choices: Array(n).fill("vanilla") });
const pickup = (date, idx) => ({ date, deliveryMethod: "pickup", slot: "10:00 – 11:00", itemIndexes: idx });
const customer = { first_name: "TEST", last_name: "Lien", phone: "+41790000000", email: EMAIL, lang: "fr", channel: "phone" };
const save = async (items, fulfillments, cust = customer, extra = {}) => {
  const r = await call("manage-manual-order", { action: "save", mode: "confirm", customer: cust, items, fulfillments, ...extra, ...S });
  if (r.status !== 200) throw new Error("save failed " + JSON.stringify(r.body));
  return r.body.orderId;
};
const mm = (action, body) => call("manage-manual-order", { action, ...body, ...S });
const summary = async (orderId) => (await mm("payments", { orderId })).body.data;
const orderOf = (id) => one("select * from public.orders where id=$1", [id]);
const pay = (token, body) => call("pay-order-link", { token, ...body }, { token: null });
const webhook = async (txId) => {
  const r = await fns["postfinance-webhook"](new Request("http://x/?s=whs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ entityId: Number(txId), listenerEntityTechnicalName: "Transaction", eventId: `e${Math.random()}` }) }));
  const out = { status: r.status, text: await r.text() }; await settle(); return out;
};
const authorize = (txId) => { pf.get(String(txId)).state = "AUTHORIZED"; };
const confirmations = () => mailsTo().filter((c) => !/alerte|⚠️/i.test(c.body?.subject ?? ""));
const alerts = () => delivered().filter((c) => /⚠️/.test(c.body?.subject ?? ""));
const txOf = (url) => url.split("/").pop();

// ═══ Outils F47 ═══════════════════════════════════════════════════════════
const D2 = workday(27);
const get = async (orderId) => (await mm("get", { orderId })).body;
const items = (id) => q(`select id, product, size, shape, flavors, total::float8 total, production_status, fulfillment_id, cake_text from public.order_items where order_id=$1 order by created_at, id`, [id]);
const edits = (id) => q(`select * from public.order_edits where order_id=$1 order by created_at`, [id]);
// Corps de modification à partir de ce que l'éditeur a chargé.
const bodyOf = (g, change = (x) => x) => {
  const b = { orderId: g.orderId, expectedTotal: g.placed.total, items: g.items.map((it) => ({ ...it })), fulfillments: g.fulfillments.map((f) => ({ ...f, itemIndexes: [...f.itemIndexes] })),
    internal_notes: g.internal_notes, order_comment: g.order_comment };
  return change(b) ?? b;
};
const preview = (b) => mm("edit_preview", b);
const saveEdit = (b) => mm("edit_save", b);
const markDone = async (itemId, orderId) => {
  await q(`update public.order_items set production_status='completed' where id=$1`, [itemId]);
  const prep = await one(`insert into public.production_preparations (order_item_id, order_id, mode, needs) values ($1,$2,'stock','[]') returning id`, [itemId, orderId]);
  await q(`insert into public.production_stock_movements (sponge_base, product_category, delta, quantity_after, kind, preparation_id, order_item_id) values ('vanilla','bento',-1,0,'order_use',$1,$2)`, [prep.id, itemId]);
};
const PRICE_MEDIUM_DIFF = 85 - 40;

// ═══ Outils ═══════════════════════════════════════════════════════════════
const sp = (body, token = null) => call("supplement-proposal", body, { token });
const props = (id) => q(`select * from public.order_edit_proposals where order_id=$1 order by created_at`, [id]);
const linkOf = (pid) => one(`select * from public.order_payment_links where proposal_id=$1`, [pid]);
const teamMails = (re) => delivered().filter((c) => (c.body?.to ?? []).includes("naglemelodie@gmail.com") && re.test(c.body?.subject ?? ""));
const minus3 = (iso) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - 3); return d.toISOString().slice(0, 10); };
const snapshot = async (id) => JSON.stringify({ it: await items(id), t: Number((await orderOf(id)).total_amount), e: (await edits(id)).length });

// ═══ 1. Proposer : rien ne change, e-mail avec deux choix ═════════════════
const M = await save([cakeItem("vanilla"), cakeItem("chocolate")], [pickup(D1, [0, 1])]);
await mm("mark_paid", { orderId: M, paymentMethod: "twint", sendConfirmation: false });
const paid0 = Number((await orderOf(M)).total_amount);
let g = await get(M);
check("Commande payée : aucune proposition ouverte", g.placed?.proposalOpen === false, g.placed);
const snap0 = await snapshot(M);
let b = bodyOf(g, (x) => { x.items[0].size = "medium"; });

let r = await call("manage-manual-order", { action: "proposal_create", ...b, pin: "0000" });
check("Proposer sans PIN → refusé (403)", r.status === 403, r.status);
const before = mailsTo().length;
r = await mm("proposal_create", { ...b, message: "Le design choisi est celui du grand format.", note: "Design Medium" });
let P = (await props(M))[0];
let L = P ? await linkOf(P.id) : null;
check("Proposition enregistrée : CHF 45, nouveau total, délai = date − 3 jours, auteur Mel",
  r.status === 200 && P && P.status === "proposed" && Number(P.supplement_amount) === 45 && Number(P.new_total) === paid0 + 45 && Number(P.expected_total) === paid0
  && (P.deadline instanceof Date ? P.deadline.toISOString() : String(P.deadline)).slice(0, 10) === minus3(D1) && P.created_by_name === "Mel", { r: r.body, P });
check("La commande ne change PAS (articles, total, aucune modification enregistrée)", (await snapshot(M)) === snap0);
check("Lien du client relié à la proposition (actif, sans confirmation automatique)", L && L.status === "active" && L.send_confirmation === false && !L.edit_id && r.body.data.url === `https://site.test/supplement/${L.token}`, { L, d: r.body.data });
let mail = mailsTo().slice(before);
check("E-mail « notre proposition » : CHF 45.00, deux boutons (payer / garder), message, délai",
  mail.length === 1 && /notre proposition/.test(mail[0].body.subject) && mail[0].body.html.includes(`/supplement/${L.token}?choix=payer`) && mail[0].body.html.includes(`/supplement/${L.token}?choix=garder`)
  && /Payer le supplément CHF 45\.00/.test(mail[0].body.html) && /Garder ma commande/.test(mail[0].body.html) && mail[0].body.html.includes("grand format") && mail[0].body.html.includes("Après lecture de votre commande"), mail.map((m) => m.body.subject));
check("E-mail client : aucun tiret long dans le texte", !/—/.test(mail[0].body.html.replace(/<style[\s\S]*?<\/style>/g, "")), (mail[0].body.html.match(/.{40}—.{40}/) ?? [])[0]);
check("Après lecture : la proposition montre le gâteau proposé (Medium)", /Medium/i.test(mail[0].body.html));

g = await get(M);
check("Éditeur : proposition ouverte signalée", g.placed?.proposalOpen === true, g.placed);
let ed = (await mm("edits", { orderId: M })).body.data;
check("Fiche : proposition « en attente » avec son lien", ed.proposal?.state === "open" && ed.proposal.url === `https://site.test/supplement/${L.token}` && ed.proposal.email_sent_count === 1, ed.proposal);
r = await mm("edit_save", { ...bodyOf(g, (x) => { x.items[1].cake_text = "Hello"; }) });
check("Modifier pendant la proposition → refusé (retirer d'abord)", r.status === 409 && r.body.reason === "proposal_open", r.body);
r = await mm("proposal_email", { orderId: M, proposalId: P.id });
check("Renvoyer l'e-mail sans « renvoi » → refusé (déjà envoyé)", r.status === 409 && r.body.reason === "already_sent", r.body);
r = await mm("proposal_email", { orderId: M, proposalId: P.id, resend: true, expectedCount: 1 });
check("Renvoyer l'e-mail (renvoi) → envoyé (2e envoi)", r.status === 200 && r.body.data.count === 2, r.body);

// Page client
let v = (await sp({ action: "get", token: L.token })).body.data;
check("Page client : ouverte, CHF 45, commande actuelle et proposée (totaux justes), délai, message",
  v.state === "open" && v.amount === 45 && v.before?.total === paid0 && v.after?.total === paid0 + 45 && v.after.linesMatchTotal === true && v.deadline.slice(0, 10) === minus3(D1) && /grand format/.test(v.message), v);
check("Page client : la commande proposée montre « Medium »", JSON.stringify(v.after).includes("Medium") && !JSON.stringify(v.before.groups).includes("Medium"), v.after);
r = await sp({ action: "get", token: "A".repeat(30) });
check("Jeton inconnu → 404", r.status === 404);
let pv = (await pay(L.token, { action: "get" })).body.data;
check("/payer avec ce jeton : « proposition », CHF 45 à payer", pv.kind === "proposal" && pv.balance === 45 && pv.state === "open", pv);

// ═══ 2. Payer : appliqué à l'autorisation, puis débité ═════════════════════
r = await pay(L.token, { action: "start" });
let tx = txOf(r.body.data?.paymentPageUrl ?? "");
check("PostFinance : CHF 45 « supplément », retour sur /supplement/<jeton>", pf.get(tx)?.lineItems[0].amountIncludingTax === 45 && /supplément/.test(pf.get(tx).lineItems[0].name)
  && pf.get(tx).successUrl.startsWith(`https://site.test/supplement/${L.token}?a=`) && pf.get(tx).failedUrl === `https://site.test/supplement/${L.token}?payment=failed`, pf.get(tx));
check("Avant l'autorisation : rien ne change", (await snapshot(M)) === snap0);
authorize(tx);
let w = await webhook(tx);
let o = await orderOf(M);
let it = await items(M);
let e = await edits(M);
P = (await props(M))[0];
L = await linkOf(P.id);
check("Webhook : gâteau 1 passé en Medium (même id), total + 45", w.status === 200 && it[0].size === "medium" && it[0].total === 85 && Number(o.total_amount) === paid0 + 45, { w, it, o });
check("Supplément enregistré payé (PostFinance, même transaction), encaissé = total", e.length === 1 && e[0].supplement_status === "paid" && e[0].supplement_method === "postfinance" && e[0].supplement_tx === tx && Number(o.paid_amount) === Number(o.total_amount), e);
check("Historique : note « proposé … accepté et payé par le client », auteur Mel", /accepté et payé par le client/.test(e[0].note) && /Design Medium/.test(e[0].note) && e[0].author_name === "Mel", e[0]);
check("PostFinance débité APRÈS l'enregistrement (COMPLETED)", pf.get(tx).state === "COMPLETED");
check("Proposition « payée », reliée à la modification ; lien payé", P.status === "paid" && P.edit_id === e[0].id && P.answered_by === "client" && L.status === "paid", { P, L });
check("Équipe prévenue : « Supplément payé »", teamMails(/Supplément payé/).length === 1, delivered().map((c) => c.body?.subject));
w = await webhook(tx);
check("Webhook reçu 2 fois : rien de plus", (await edits(M)).length === 1 && Number((await orderOf(M)).paid_amount) === Number(o.total_amount) && teamMails(/Supplément payé/).length === 1);
v = (await sp({ action: "get", token: L.token })).body.data;
check("Page client : « payé »", v.state === "paid", v);
let st = (await pay(L.token, { action: "status", attempt: (await one(`select id from public.order_payment_attempts where transaction_id=$1`, [tx])).id })).body.data;
check("Retour PostFinance (status) : payé", st.state === "paid" && st.attempt?.status === "paid", st);
check("Aucune alerte technique", alerts().length === 0, alerts().map((a) => a.body.subject));

// ═══ 3. Garder ma commande ═════════════════════════════════════════════════
g = await get(M);
const snap1 = await snapshot(M);
r = await mm("proposal_create", { ...bodyOf(g, (x) => { x.items[1].size = "medium"; }), sendEmail: false });
P = (await props(M))[1];
L = await linkOf(P.id);
check("2e proposition (sans e-mail) : ouverte, aucun e-mail", r.status === 200 && P.status === "proposed" && P.email_sent_count === 0 && r.body.data.email.requested === false, r.body);
r = await sp({ action: "keep", token: L.token });
P = (await props(M))[1];
L = await linkOf(P.id);
check("Garder : proposition « garde sa commande », lien désactivé, commande inchangée",
  r.status === 200 && r.body.data.state === "kept" && P.status === "kept" && L.status === "disabled" && (await snapshot(M)) === snap1, { r: r.body, P, L });
check("Équipe prévenue : « Garde sa commande »", teamMails(/Garde sa commande/).length === 1);
r = await sp({ action: "keep", token: L.token });
check("Garder 2 fois → refusé (déjà répondu)", r.status === 409, r.body);
r = await pay(L.token, { action: "start" });
check("Payer après « garder » → lien fermé", r.status === 409 && r.body.reason === "closed", r.body);

// ═══ 4. Retirer ════════════════════════════════════════════════════════════
g = await get(M);
await mm("proposal_create", { ...bodyOf(g, (x) => { x.items[1].shape = "heart"; }), sendEmail: false });
P = (await props(M))[2];
r = await mm("proposal_withdraw", { orderId: M, proposalId: P.id });
P = (await props(M))[2];
L = await linkOf(P.id);
check("Retirer : proposition retirée, lien désactivé", r.status === 200 && P.status === "withdrawn" && L.status === "disabled", { r: r.body, P, L });
v = (await sp({ action: "get", token: L.token })).body.data;
check("Page client après retrait : plus ouverte", v.state === "withdrawn", v);
r = await mm("proposal_withdraw", { orderId: M, proposalId: P.id });
check("Retirer 2 fois → refusé", r.status === 409);

// ═══ 5. La commande change entre-temps : rien n'est débité ════════════════
g = await get(M);
const snap2 = await snapshot(M);
await mm("proposal_create", { ...bodyOf(g, (x) => { x.items[1].size = "medium"; }), sendEmail: false });
P = (await props(M))[3];
L = await linkOf(P.id);
r = await pay(L.token, { action: "start" });
tx = txOf(r.body.data?.paymentPageUrl ?? "");
// Simule un changement de la commande pendant que le client paie.
await q(`update public.orders set total_amount = total_amount + 1 where id=$1`, [M]);
authorize(tx);
w = await webhook(tx);
P = (await props(M))[3];
check("Commande changée : modification NON appliquée, autorisation annulée (rien débité)", pf.get(tx).state === "VOIDED" && P.status === "failed" && /a changé/.test(P.detail), { pf: pf.get(tx).state, P });
await q(`update public.orders set total_amount = total_amount - 1 where id=$1`, [M]);
check("Commande telle qu'avant", (await snapshot(M)) === snap2);
check("Alerte à l'équipe : « Supplément proposé non appliqué », rien débité", alerts().some((a) => /Supplément proposé non appliqué/.test(a.body.subject) && /rien n'a été débité/.test(a.body.html)), alerts().map((a) => a.body.subject));
v = (await sp({ action: "get", token: L.token })).body.data;
check("Page client : plus payable", v.state === "failed", v);

// ═══ 6. Délai : 3 jours avant la date ═════════════════════════════════════
g = await get(M);
await mm("proposal_create", { ...bodyOf(g, (x) => { x.items[1].size = "medium"; }), sendEmail: false });
P = (await props(M))[4];
L = await linkOf(P.id);
await q(`update public.order_edit_proposals set deadline = (now() at time zone 'Europe/Zurich')::date - 1 where id=$1`, [P.id]);
r = await sp({ action: "keep", token: L.token });
check("Après le délai : « Garder » refusé, page « expirée »", r.status === 409 && r.body.data.state === "expired", r.body);
r = await pay(L.token, { action: "start" });
check("Après le délai : payer refusé (lien fermé)", r.status === 409 && r.body.reason === "closed", r.body);
P = (await props(M))[4];
L = await linkOf(P.id);
check("La proposition expirée est fermée (statut « expired », lien désactivé)", P.status === "expired" && L.status === "disabled", { P, L });
g = await get(M);
check("Après expiration : l'éditeur ne signale plus de proposition ouverte", g.placed?.proposalOpen === false, g.placed);
// Date trop proche : refus de proposer.
await q(`update public.order_fulfillments set pickup_delivery_date = ((now() at time zone 'Europe/Zurich')::date + 2) where order_id=$1`, [M]);
await q(`update public.orders set pickup_delivery_date = ((now() at time zone 'Europe/Zurich')::date + 2) where id=$1`, [M]);
g = await get(M);
r = await mm("proposal_create", { ...bodyOf(g, (x) => { x.items[1].size = "medium"; }), sendEmail: false });
check("Date dans 2 jours : proposer refusé (trop tard)", r.status === 422 && r.body.problems.some((p) => /Trop tard/.test(p)), r.body);
await q(`update public.order_fulfillments set pickup_delivery_date = $2 where order_id=$1`, [M, D1]);
await q(`update public.orders set pickup_delivery_date = $2 where id=$1`, [M, D1]);

// ═══ 7. Refus : rien à proposer ═══════════════════════════════════════════
g = await get(M);
r = await mm("proposal_create", { ...bodyOf(g, (x) => { x.items[0].size = "bento"; }), sendEmail: false });
check("Moins cher : rien à proposer (422)", r.status === 422 && r.body.problems.some((p) => /Rien à proposer/.test(p)), r.body);
r = await mm("proposal_create", { ...bodyOf(g, (x) => { x.items[0].cake_text = "Bravo"; }), sendEmail: false });
check("Même prix : rien à proposer (422)", r.status === 422, r.body);

// ═══ 8. Sécurité ══════════════════════════════════════════════════════════
r = await fns["supplement-proposal"](new Request("http://x/", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer anon" }, body: JSON.stringify({ action: "apply", proposalId: P.id, attemptId: P.id, txId: "1" }) }));
check("Appliquer sans la clé service → refusé (403)", r.status === 403, r.status);
const anon = await q(`select has_table_privilege('anon','public.order_edit_proposals','select') a, has_table_privilege('authenticated','public.order_edit_proposals','select') b`);
check("Table des propositions fermée au public", !anon[0].a && !anon[0].b, anon);
check("Aucun remboursement envoyé à PostFinance", !pfOps.some((x) => /refund/.test(x)));

console.log(`\n${passes} PASS, ${fails} FAIL`);
process.exit(fails ? 1 : 0);
