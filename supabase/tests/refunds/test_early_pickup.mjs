// 24 décembre 2026 : sur le site, retrait jusqu'à 13:00 seulement (09.12.2026,
// Mel). La livraison et l'admin ne changent pas. Vrai code serveur
// (_shared/order-pricing.ts) et vrai code du site (src/lib/orderDates.ts).
//   cd supabase/tests/refunds && node test_early_pickup.mjs   (esbuild)
import { build } from "esbuild";
import fs from "fs";
import path from "path";
import os from "os";

const ROOT = path.resolve(import.meta.dirname, "../..");
const SRC = path.resolve(ROOT, "../src");
let fails = 0, passes = 0;
const check = (name, cond, extra) => { if (cond) { passes++; console.log("PASS", name); } else { fails++; console.log("FAIL", name, extra !== undefined ? JSON.stringify(extra).slice(0, 400) : ""); } };
globalThis.fetch = async () => { throw new Error("réseau interdit dans ce test"); };
globalThis.Deno = { env: { get: () => undefined } };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "early-"));
async function load(entry, name) {
  const out = path.join(tmp, `${name}.mjs`);
  await build({ entryPoints: [entry], bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "error",
    plugins: [{ name: "m", setup(b) { b.onResolve({ filter: /^(https:|npm:)/ }, () => ({ path: path.join(tmp, "empty.mjs") })); } }] });
  return import(out);
}
fs.writeFileSync(path.join(tmp, "empty.mjs"), "export default {}; export const serve = () => {}; export const createClient = () => ({});");
const server = await load(path.join(ROOT, "functions/_shared/order-pricing.ts"), "pricing");
const site = await load(path.join(SRC, "lib/orderDates.ts"), "dates");

const XMAS = "2026-12-24", THU = "2026-12-17";
const resolve = (date, slot, method = "pickup", options) =>
  server.resolveOneFulfillment({ date, deliveryMethod: method, slot, itemIndexes: [0] }, 60, options).then(() => "ok", (e) => String(e.message));
const PICK = ["10:00 – 11:00", "11:00 – 12:00", "12:00 – 13:00", "13:00 – 14:00", "14:00 – 15:00", "15:00 – 16:00", "16:00 – 17:00", "17:00 – 18:00"];
const DELIV = ["08:00 – 09:00", "12:00 – 13:00", "13:00 – 14:00", "19:00 – 20:00"];

check("Même règle sur le site et le serveur (24.12 → 13:00)", site.EARLY_PICKUP_END[XMAS] === 13 && server.EARLY_PICKUP_END[XMAS] === 13
  && JSON.stringify(site.EARLY_PICKUP_END) === JSON.stringify(server.EARLY_PICKUP_END));
check("24.12 n'est ni fermé ni un samedi / lundi (jeudi)", !site.CLOSED_DATES.includes(XMAS) && new Date(`${XMAS}T00:00:00`).getDay() === 4);

// Site
const want = "09:00 – 10:00,10:00 – 11:00,11:00 – 12:00,12:00 – 13:00";
check("Site : 24.12 en retrait → 9–10, 10–11, 11–12, 12–13 (date texte)", site.slotsForDate(PICK, XMAS).join() === want, site.slotsForDate(PICK, XMAS));
check("Site : 24.12 en retrait → mêmes créneaux (objet Date du calendrier)", site.slotsForDate(PICK, new Date(2026, 11, 24)).join() === want);
check("Site : 24.12 en livraison → tous les créneaux (inchangé)", site.slotsForDate(DELIV, XMAS, "delivery").length === DELIV.length);
check("Site : jeudi 17.12 en retrait → tous les créneaux", site.slotsForDate(PICK, THU).length === PICK.length);
check("Site : phrase sous le créneau le 24.12 (retrait seulement)", site.slotRuleCopy(XMAS)?.fr === "Ce jour-là, retrait de 09:00 à 13:00." && site.slotRuleCopy(XMAS, "delivery") === null && site.slotRuleCopy(THU) === null,
  site.slotRuleCopy(XMAS));
check("Site : textes client sans tiret long", !/—/.test(JSON.stringify(site.slotRuleCopy(XMAS))));

// Serveur
check("Serveur : 24.12 12:00 – 13:00 en retrait accepté", (await resolve(XMAS, "12:00 – 13:00")) === "ok");
check("Serveur : 24.12 09:00 – 10:00 en retrait accepté (fonction déjà déployée)", (await resolve(XMAS, "09:00 – 10:00")) === "ok");
check("Site : les autres jours, toujours pas de 09:00 en retrait", !site.slotsForDate(PICK, THU).includes("09:00 – 10:00") && site.EARLY_PICKUP_START[THU] === undefined);
const pickCheckout = (fs.readFileSync(path.join(SRC, "pages/Checkout.tsx"), "utf8").match(/const PICKUP_TIME_SLOTS = \[([^\]]+)\]/) ?? [])[1] ?? "";
check("Site : la liste du paiement commence bien à 10:00 (le 9:00 ne vient que du 24.12)", pickCheckout.trim().startsWith('"10:00 – 11:00"'), pickCheckout.slice(0, 40));
const late = await resolve(XMAS, "13:00 – 14:00");
check("Serveur : 24.12 13:00 – 14:00 en retrait refusé (EARLY_PICKUP)", late.startsWith("EARLY_PICKUP:"), late);
const later = await resolve(XMAS, "17:00 – 18:00");
check("Serveur : 24.12 17:00 – 18:00 en retrait refusé", later.startsWith("EARLY_PICKUP:"), later);
const deliv = await resolve(XMAS, "17:00 – 18:00", "delivery");
check("Serveur : 24.12 en livraison pas concerné par la règle", !deliv.startsWith("EARLY_PICKUP:"), deliv);
check("Serveur : jeudi 17.12 16:00 – 17:00 en retrait accepté", (await resolve(THU, "16:00 – 17:00")) === "ok");
check("Serveur : commande manuelle (allowAnySlot) le 24.12 à 16:00 acceptée",
  (await resolve(XMAS, "16:00 – 17:00", "pickup", { minLeadDays: 0, allowClosedDays: true, allowAnySlot: true, shortNoticeExpress: true })) === "ok");

console.log(`\n${passes} PASS, ${fails} FAIL`);
process.exit(fails ? 1 : 0);
