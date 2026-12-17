// Commandes manuelles (15.12.2026, Mel) : « Supprimer la commande »
// (suppression logique) et workshops modifiables sur une commande payée
// (participants, génoises, couleurs, session, places offertes).
// Vraies fonctions manage-manual-order, list-orders, list-manual-orders et
// vraie migration 20261215175330 sur le schéma de production (PGlite).
// Resend et le stockage sont simulés : aucun appel réseau.
//
//   cd supabase/tests/refunds
//   npm install --no-save @electric-sql/pglite esbuild pdf-lib@1.17.1
//   node test_manual_delete_workshop.mjs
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

const migrations = fs.readdirSync(MIG).filter((f) => /^202610(02(09|10|11|12|13|14|16|17|18|19)|03|04|05|06|13)/.test(f) || /_f(34|41|43|45|46|47|49)_|christmas_log_product|_supplement_proposals|_manual_orders_delete_workshop_edit/.test(f)).sort().map((f) => path.join(MIG, f));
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
    range(x, y) { lim = ` limit ${Number(y) - Number(x) + 1} offset ${Number(x)}`; return b; },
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

const ENV = { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "x", ADMIN_ORDER_PIN: "4711", MAKE_CANCEL_SECRET: "make-secret-123", RESEND_API_KEY: "re_test",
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
const NAMES = ["admin-pin", "manage-manual-order", "send-manual-order-confirmation", "list-orders", "list-manual-orders"];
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

const mm = (action, body) => call("manage-manual-order", { action, ...body, ...S });
const orderOf = (id) => one("select * from public.orders where id=$1", [id]);
const get = async (orderId) => (await mm("get", { orderId })).body;
const bodyOf = (g, change = (x) => x) => {
  const b = { orderId: g.orderId, expectedTotal: g.placed.total, items: g.items.map((it) => ({ ...it })), fulfillments: g.fulfillments.map((f) => ({ ...f, itemIndexes: [...f.itemIndexes] })),
    internal_notes: g.internal_notes, order_comment: g.order_comment };
  return change(b) ?? b;
};
const preview = (b) => mm("edit_preview", b);
const saveEdit = (b) => mm("edit_save", b);
const res = (orderId) => q(`select order_item_id, workshop_session_id, purchased_seats, cancelled_seats, status, unit_price::float8 unit_price from public.workshop_reservations where order_id=$1 order by created_at, id`, [orderId]);
const seatsTaken = async (sid) => Number((await one(`select coalesce(sum(purchased_seats - cancelled_seats),0)::int n from public.workshop_reservations where workshop_session_id=$1 and status in ('pending','confirmed','partially_cancelled')`, [sid])).n);
const wsRows = (id) => q(`select id, workshop_session_id, workshop_participants, workshop_sponge_choices, workshop_base_colors, total::float8 total, free_options, free_amount::float8 free_amount, free_label, workshop_type, workshop_date::text workshop_date, production_status from public.order_items where order_id=$1 and product='workshop' order by created_at, id`, [id]);
const customer = { first_name: "TEST", last_name: "Atelier", phone: "+41790000000", email: "test-interne@bentocakestudio.ch", lang: "fr", channel: "phone" };
const saveOrder = async (items, fulfillments = []) => {
  const r = await call("manage-manual-order", { action: "save", mode: "confirm", customer, items, fulfillments, ...S });
  if (r.status !== 200) throw new Error("save failed " + JSON.stringify(r.body));
  return r.body.orderId;
};
const ws = (sid, n, extra = {}) => ({ product: "workshop", workshop_session_id: sid, workshop_participants: n, workshop_sponge_choices: Array(n).fill("vanilla"), ...extra });
const zToday = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich" }).format(new Date());
const dayPlus = (n) => { const d = new Date(`${zToday}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

// Pochage (F33) : seul le type est repris ici (la migration F33 dépend d'autres lots).
await q(`alter table public.workshop_sessions drop constraint if exists workshop_sessions_workshop_type_check;
  alter table public.workshop_sessions add constraint workshop_sessions_workshop_type_check check (workshop_type in ('signature','paint','piping'));
  alter table public.workshop_reservations drop constraint if exists workshop_reservations_workshop_type_check;
  alter table public.workshop_reservations add constraint workshop_reservations_workshop_type_check check (workshop_type in ('signature','paint','piping'));`).catch(async () => {
  for (const s of [
    `alter table public.workshop_sessions drop constraint if exists workshop_sessions_workshop_type_check`,
    `alter table public.workshop_sessions add constraint workshop_sessions_workshop_type_check check (workshop_type in ('signature','paint','piping'))`,
    `alter table public.workshop_reservations drop constraint if exists workshop_reservations_workshop_type_check`,
    `alter table public.workshop_reservations add constraint workshop_reservations_workshop_type_check check (workshop_type in ('signature','paint','piping'))`,
  ]) await q(s);
});
// Sessions : Peinture A et B (6 places, CHF 50), Pochage (6 places, CHF 75), une fermée.
await q(`insert into public.workshop_sessions (id, workshop_type, workshop_date, workshop_time, unit_price, max_capacity, is_open) values
  ('paint-a','paint',$1,'18:30',50,6,true), ('paint-b','paint',$2,'18:30',50,6,true), ('piping-a','piping',$2,'18:30',75,6,true), ('paint-closed','paint',$2,'14:00',50,6,false)`, [dayPlus(20), dayPlus(27)]);

// ═══ 1. Commande manuelle payée avec un workshop de 2 places ═════════════
const W = await saveOrder([ws("paint-a", 2)]);
await mm("mark_paid", { orderId: W, paymentMethod: "twint", sendConfirmation: false });
let o = await orderOf(W);
let rs = await res(W);
check("Workshop payé : 2 places réservées (confirmées), total CHF 100", o.payment_status === "paid" && Number(o.total_amount) === 100 && rs.length === 1 && rs[0].purchased_seats === 2 && rs[0].status === "confirmed", { o: o.total_amount, rs });
let g = await get(W);
check("Éditeur d'une commande payée : le workshop n'est plus bloqué", g.editable === true && g.items[0].locked === null, g.items?.[0]);

// Génoises seulement (même prix)
let r = await saveEdit(bodyOf(g, (x) => { x.items[0].workshop_sponge_choices = ["vanilla", "chocolate"]; }));
let rows = await wsRows(W);
check("Changer la génoise d'un participant : enregistré sans PIN, prix et places inchangés, même ligne",
  r.status === 200 && r.body.data.price_change === 0 && rows[0].workshop_sponge_choices.join() === "vanilla,chocolate" && rows[0].id === rs[0].order_item_id && (await res(W))[0].purchased_seats === 2, { r: r.body, rows });
const e1 = await one(`select summary from public.order_edits where order_id=$1 order by created_at desc limit 1`, [W]);
check("Historique : « génoises vanilla, vanilla → vanilla, chocolate »", /génoises vanilla, vanilla → vanilla, chocolate/.test(e1?.summary ?? ""), e1);

// +1 participant → supplément 50
g = await get(W);
r = await preview(bodyOf(g, (x) => { x.items[0].workshop_participants = 3; x.items[0].workshop_sponge_choices = ["vanilla", "chocolate", "vanilla"]; }));
check("Aperçu : 3 participants = +CHF 50, rien d'enregistré", r.status === 200 && r.body.data.totals.priceChange === 50 && r.body.data.problems.length === 0 && (await res(W))[0].purchased_seats === 2, r.body.data);
r = await saveEdit(bodyOf(g, (x) => { x.items[0].workshop_participants = 3; x.items[0].workshop_sponge_choices = ["vanilla", "chocolate", "vanilla"]; }));
o = await orderOf(W); rs = await res(W); rows = await wsRows(W);
check("Enregistré : 3 places réservées, supplément CHF 50 dû, commande toujours payée",
  r.status === 200 && r.body.data.supplement_due === 50 && rs[0].purchased_seats === 3 && rows[0].workshop_participants === 3 && rows[0].total === 150 && o.payment_status === "paid", { r: r.body, rs, rows });
check("Places de la session : 3 prises", (await seatsTaken("paint-a")) === 3);

// Génoises qui ne correspondent pas au nombre de participants
g = await get(W);
r = await preview(bodyOf(g, (x) => { x.items[0].workshop_participants = 4; }));
check("4 participants mais 3 génoises → refusé (génoise de chaque participant)", r.body.data.problems.some((p) => /génoise de chaque participant/.test(p)), r.body.data.problems);

// ═══ 2. Places offertes ══════════════════════════════════════════════════
g = await get(W);
const offered = (x) => { x.items[0].workshop_participants = 4; x.items[0].workshop_sponge_choices = ["vanilla", "chocolate", "vanilla", "chocolate"]; x.items[0].free_options = ["seats:1"]; };
r = await preview(bodyOf(g, offered));
check("1 place offerte sans raison → refusé", r.body.data.problems.some((p) => /raison des places offertes/.test(p)), r.body.data.problems);
r = await saveEdit(bodyOf(g, (x) => { offered(x); x.items[0].free_label = "1 place offerte (concours)"; }));
o = await orderOf(W); rs = await res(W); rows = await wsRows(W);
check("4 participants dont 1 offerte (concours) : prix inchangé (3 × 50), 4 places réservées, ligne « Offert » CHF 50",
  r.status === 200 && r.body.data.price_change === 0 && rs[0].purchased_seats === 4 && rows[0].total === 150 && rows[0].free_amount === 50 && rows[0].free_options.join() === "seats:1" && rows[0].free_label === "1 place offerte (concours)", { r: r.body, rs, rows });
check("La place offerte compte dans la session (4 prises)", (await seatsTaken("paint-a")) === 4);

// ═══ 3. Capacité ═════════════════════════════════════════════════════════
const OTHER = await saveOrder([ws("paint-a", 2)]);
await mm("mark_paid", { orderId: OTHER, paymentMethod: "cash", sendConfirmation: false });
check("Autre commande : la session est pleine (6 / 6)", (await seatsTaken("paint-a")) === 6);
g = await get(W);
r = await preview(bodyOf(g, (x) => { x.items[0].workshop_participants = 5; x.items[0].workshop_sponge_choices = Array(5).fill("vanilla"); }));
check("Session pleine : un participant de plus → refusé (plus assez de places)", r.body.data.problems.some((p) => /plus assez de places/.test(p)), r.body.data.problems);
// Le contrôle SQL sous verrou (deux admins en même temps) : la ligne passe à 5 en douce, la fonction refuse.
await q(`update public.order_items set workshop_participants = 5 where order_id=$1 and product='workshop'`, [W]);
const sqlErr = await rpc("workshop_reservations_resync", { p_order_id: W });
check("SQL : plus de places que la capacité → refusé (P0004), réservation inchangée", sqlErr.error?.code === "P0004" && (await res(W))[0].purchased_seats === 4, sqlErr);
await q(`update public.order_items set workshop_participants = 4 where order_id=$1 and product='workshop'`, [W]);
// Place prise par quelqu'un d'autre PENDANT l'enregistrement (après les contrôles) :
// simulé par un déclencheur qui baisse la capacité quand la ligne change.
await q(`update public.workshop_reservations set purchased_seats = 1 where order_id=$1`, [OTHER]);
g = await get(W);
await q(`create function public._race() returns trigger language plpgsql as $$ begin update public.workshop_sessions set max_capacity = 5 where id = 'paint-a'; return new; end $$`);
await q(`create trigger _race before update of workshop_participants on public.order_items for each row execute function public._race()`);
const W5 = bodyOf(g, (x) => { x.items[0].workshop_participants = 5; x.items[0].workshop_sponge_choices = Array(5).fill("vanilla"); x.items[0].free_options = ["seats:1"]; x.items[0].free_label = "1 place offerte (concours)"; });
r = await saveEdit(W5);
await q(`drop trigger _race on public.order_items; drop function public._race(); update public.workshop_sessions set max_capacity = 6 where id = 'paint-a';`).catch(async () => {
  await q(`drop trigger _race on public.order_items`); await q(`drop function public._race()`); await q(`update public.workshop_sessions set max_capacity = 6 where id = 'paint-a'`);
});
await q(`update public.workshop_reservations set purchased_seats = 2 where order_id=$1`, [OTHER]);
rows = await wsRows(W);
check("Place prise entre l'aperçu et l'enregistrement → refusé (session pleine), ligne et places remises comme avant",
  r.status === 409 && r.body.reason === "workshop_full" && rows[0].workshop_participants === 4 && rows[0].total === 150 && (await res(W))[0].purchased_seats === 4 && Number((await orderOf(W)).total_amount) === Number(o.total_amount), { r: r.body, rows });

// ═══ 4. Changer de session ═══════════════════════════════════════════════
g = await get(W);
r = await preview(bodyOf(g, (x) => { x.items[0].workshop_session_id = "paint-closed"; }));
check("Session fermée → refusée", r.body.data.problems.some((p) => /fermée/.test(p)), r.body.data.problems);
r = await saveEdit(bodyOf(g, (x) => { x.items[0].workshop_session_id = "paint-b"; }));
rs = await res(W); rows = await wsRows(W);
check("Changer de session (A → B, même prix) : places déplacées, A libérée, date de la ligne mise à jour",
  r.status === 200 && r.body.data.price_change === 0 && rs[0].workshop_session_id === "paint-b" && rs[0].purchased_seats === 4 && (await seatsTaken("paint-a")) === 2 && (await seatsTaken("paint-b")) === 4 && rows[0].workshop_date === dayPlus(27), { r: r.body, rs, rows });

// Pochage : couleurs obligatoires
g = await get(W);
r = await preview(bodyOf(g, (x) => { x.items[0].workshop_session_id = "piping-a"; }));
check("Passer au Pochage sans couleurs de base → refusé", r.body.data.problems.some((p) => /couleur de base de chaque participant/.test(p)), r.body.data.problems);
r = await preview(bodyOf(g, (x) => { x.items[0].workshop_session_id = "piping-a"; x.items[0].workshop_base_colors = ["pink", "blue", "pink", "cream"]; }));
check("Pochage avec couleurs : accepté, prix +75 (3 places payées × 25)", r.body.data.problems.length === 0 && r.body.data.totals.priceChange === 75, r.body.data);

// ═══ 5. Moins de participants : différence décidée par l'admin ═══════════
g = await get(W);
const one1 = (x) => { x.items[0].workshop_participants = 1; x.items[0].workshop_sponge_choices = ["vanilla"]; x.items[0].free_options = []; x.items[0].free_label = null; };
r = await preview(bodyOf(g, one1));
check("Passer à 1 participant : baisse de CHF 100, choix demandé, aucun remboursement automatique", r.body.data.totals.priceChange === -100 && r.body.data.settle.needsChoice === true, r.body.data.settle);
r = await saveEdit(bodyOf(g, one1));
check("Sans choix → refusé", r.status === 422, r.body);
r = await saveEdit({ ...bodyOf(g, one1), choice: "kept" });
o = await orderOf(W); rs = await res(W);
check("« Garder la différence » : 1 place réservée, 3 libérées, aucune décision de remboursement",
  r.status === 200 && rs[0].purchased_seats === 1 && (await seatsTaken("paint-b")) === 1 && (await one(`select count(*)::int n from public.order_refund_decisions where order_id=$1`, [W])).n === 0, { r: r.body, rs });
check("0 participant → refusé", (await preview(bodyOf(await get(W), (x) => { x.items[0].workshop_participants = 0; x.items[0].workshop_sponge_choices = []; }))).body.data.problems.length > 0);

// ═══ 6. Ajouter un workshop à une commande payée ═════════════════════════
g = await get(W);
r = await saveEdit({ ...bodyOf(g, (x) => { x.items.push(ws("paint-a", 2)); }) });
rs = await res(W);
check("Ajouter un workshop (2 places, session A) : réservation créée et confirmée, prix +CHF 100",
  r.status === 200 && r.body.data.price_change === 100 && rs.length === 2 && rs[1].workshop_session_id === "paint-a" && rs[1].purchased_seats === 2 && rs[1].status === "confirmed" && (await seatsTaken("paint-a")) === 4, { r: r.body, rs });
g = await get(W);
r = await saveEdit(bodyOf(g, (x) => { x.items.pop(); }));
check("Retirer une ligne de workshop → refusé (Annuler des places)", r.status === 422 && r.body.problems.some((p) => /Annuler des places/.test(p)), r.body);

// Places déjà annulées : la ligne reste bloquée
await q(`update public.workshop_reservations set cancelled_seats = 1, status = 'partially_cancelled' where order_item_id=$1`, [rs[1].order_item_id]);
g = await get(W);
check("Workshop avec une place annulée : bloqué dans l'éditeur (Annuler des places)", g.items[1].locked === "workshop" && g.items[0].locked === null, g.items.map((i) => i.locked));
await q(`update public.workshop_reservations set cancelled_seats = 0, status = 'confirmed' where order_item_id=$1`, [rs[1].order_item_id]);

// ═══ 7. Supprimer une commande ═══════════════════════════════════════════
const U = await saveOrder([ws("paint-a", 1)]);
r = await call("manage-manual-order", { action: "delete", orderId: U, pin: "0000" });
check("Supprimer sans le bon PIN → refusé (403)", r.status === 403 && !(await orderOf(U)).deleted_at, r);
r = await mm("delete", { orderId: U, reason: "Doublon" });
o = await orderOf(U);
check("Commande non payée supprimée : marquée supprimée (date, auteur, motif), annulée, rien d'effacé",
  r.status === 200 && r.body.deleted === true && o.deleted_at && o.deleted_by === "naglemelodie@gmail.com" && o.deleted_reason === "Doublon" && o.order_validation === "cancelled", { r: r.body, o });
r = await mm("delete", { orderId: U });
check("Supprimer deux fois : rien de plus (déjà supprimée)", r.status === 200 && r.body.already === true, r.body);

// Payée : confirmation obligatoire, argent gardé en compta
const paidBefore = await one(`select paid_amount::float8 p, total_amount::float8 t from public.orders where id=$1`, [OTHER]);
const takenBefore = await seatsTaken("paint-a");
r = await mm("delete", { orderId: OTHER });
check("Commande payée sans confirmation → refusée (paiement reçu), rien changé", r.status === 409 && r.body.reason === "paid_needs_confirmation" && !(await orderOf(OTHER)).deleted_at, r.body);
await q(`insert into public.order_payment_links (order_id, token, amount, status, created_by) values ($1, 'tok-del', 10, 'active', 'test')`, [OTHER]).catch(() => null);
r = await mm("delete", { orderId: OTHER, confirmPaid: true, reason: "Erreur de saisie" });
o = await orderOf(OTHER);
const decs = await q(`select amount::float8 amount, source, voided_at, voided_by, void_reason from public.order_refund_decisions where order_id=$1`, [OTHER]);
const pays = await q(`select status from public.manual_order_payments where order_id=$1`, [OTHER]);
check("Payée + confirmée : supprimée, 2 places libérées dans la session", r.status === 200 && o.deleted_at && (await seatsTaken("paint-a")) === takenBefore - 2 && r.body.seats_released === 2, { r: r.body, taken: await seatsTaken("paint-a") });
check("Argent gardé : encaissé et paiements inchangés, aucun remboursement (proposition automatique annulée par l'admin)",
  Number(o.paid_amount) === paidBefore.p && pays.length > 0 && pays.every((p) => p.status === "recorded") && decs.length > 0 && decs.every((d) => d.voided_at && d.voided_by === "naglemelodie@gmail.com" && /aucun remboursement/.test(d.void_reason)), { o: o.paid_amount, pays, decs });
const due = await one(`select coalesce(sum(due),0)::float8 due from public.sales_cancel_due(true, null) where order_id=$1`, [OTHER]);
check("Compta : rien « à rembourser » pour la commande supprimée", due.due === 0, due);
const itemsDel = await q(`select production_status from public.order_items where order_id=$1`, [OTHER]);
check("Articles « annulés » (retirés de Production, Planning, étiquettes)", itemsDel.every((i) => i.production_status === "cancelled"), itemsDel);
const linksDel = await q(`select status from public.order_payment_links where order_id=$1`, [OTHER]);
check("Liens de paiement fermés", linksDel.every((l) => l.status !== "active"), linksDel);

// Commande du site : jamais supprimée ici
const SITE = "00000000-0000-0000-0000-00000000517e";
await q(`insert into public.orders (id, order_source, payment_status, order_validation, physical_validation, fulfillment_type, total_amount, first_name, last_name, phone, email, lang)
  values ($1,'website','paid','approved','approved','cake_only',40,'Site','Cliente','+41790000001','x@y.ch','fr')`, [SITE]);
r = await mm("delete", { orderId: SITE, confirmPaid: true });
check("Commande du site → refusée (seulement les commandes de l'Admin)", r.status === 409 && r.body.reason === "not_manual" && !(await orderOf(SITE)).deleted_at, r.body);

// Listes
const listIds = async (body) => ((await call("list-orders", { ...body, ...S })).body.orders ?? []).map((x) => x.id);
const manualIds = async () => ((await call("list-manual-orders", { ...S })).body.orders ?? []).map((x) => x.id);
const normal = await listIds({});
const deleted = await listIds({ showDeleted: true });
check("Liste des commandes : supprimées cachées, visibles avec « Afficher les supprimées »",
  !normal.includes(U) && !normal.includes(OTHER) && normal.includes(W) && deleted.includes(U) && deleted.includes(OTHER) && !deleted.includes(W), { normal, deleted });
const man = await manualIds();
check("Commandes manuelles : supprimées cachées", !man.includes(U) && !man.includes(OTHER) && man.includes(W), man);

console.log(`\n${passes} PASS, ${fails} FAIL`);
process.exit(fails ? 1 : 0);
