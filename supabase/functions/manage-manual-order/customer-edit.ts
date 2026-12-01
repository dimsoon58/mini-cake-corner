// Commande manuelle — modifier les coordonnées du client (01.12.2026, Mel).
// Action « update_customer » de manage-manual-order : prénom, nom, e-mail,
// téléphone, Instagram d'UNE commande créée dans l'admin, payée ou non (pas
// annulée). Ne touche ni aux articles, ni au paiement, ni à la production,
// et n'envoie aucun e-mail.
//   • Contrôles : e-mail valide si rempli ; au moins un nom ou un contact
//     (même règle qu'à la création, F31) ; Instagram au format pseudo.
//   • Concurrence : la page envoie les valeurs qu'elle affichait (expected) ;
//     refusé si la commande a changé entre-temps.
//   • Historique : changement d'e-mail dans order_email_events (comme F29),
//     et une note interne qui liste chaque changement (ancienne → nouvelle).
//   • Fiche client : seules les cases VIDES de la fiche liée sont complétées
//     (une fiche peut avoir plusieurs commandes) ; un e-mail ou un téléphone
//     déjà présent sur une AUTRE fiche n'est pas copié (à fusionner depuis
//     Clients).

import { normaliseInstagram } from "./instagram.ts";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ADMIN_NAMES: Record<string, string> = { "naglemelodie@gmail.com": "Mel", "e.potapushina@gmail.com": "Eli" };

export const CUSTOMER_FIELDS = ["first_name", "last_name", "email", "phone", "customer_instagram"] as const;
export type CustomerField = typeof CUSTOMER_FIELDS[number];
export type CustomerValues = Record<CustomerField, string>;

const LABELS: Record<CustomerField, string> = {
  first_name: "Prénom", last_name: "Nom", email: "E-mail", phone: "Téléphone", customer_instagram: "Instagram",
};

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Valeurs actuelles de la commande, chaînes vides pour « rien ». */
// deno-lint-ignore no-explicit-any
export function currentValues(o: any): CustomerValues {
  return {
    first_name: String(o?.first_name ?? "").trim(),
    last_name: String(o?.last_name ?? "").trim(),
    email: String(o?.email ?? "").trim(),
    phone: String(o?.phone ?? "").trim(),
    customer_instagram: String(o?.customer_instagram ?? "").trim(),
  };
}

/** Même règle que la colonne customers.phone_norm (norm_phone en SQL). */
export function normPhone(p: string): string | null {
  let s = p.replace(/[^0-9+]/g, "");
  if (s === "" || s === "+") return null;
  s = s.startsWith("+") ? "+" + s.slice(1).replace(/\+/g, "") : s.replace(/\+/g, "");
  if (s.startsWith("00")) s = "+" + s.slice(2);
  else if (s.startsWith("0") && s.length === 10) s = "+41" + s.slice(1);
  return s;
}

export type CustomerPlan =
  | { ok: false; status: number; error: string; reason: string }
  | { ok: true; next: CustomerValues; changed: CustomerField[] };

/** Contrôle la demande et calcule ce qui change. Pur : aucun accès à la base. */
// deno-lint-ignore no-explicit-any
export function planCustomerEdit(order: any, body: any): CustomerPlan {
  if (!order) return { ok: false, status: 404, error: "Order not found", reason: "not_found" };
  if (order.created_via !== "admin") return { ok: false, status: 409, error: "Only orders created from the Admin can be edited here", reason: "not_manual" };
  if (order.order_validation === "cancelled" || order.order_validation === "rejected" || order.order_failure_reason) {
    return { ok: false, status: 409, error: "This order is cancelled", reason: "cancelled" };
  }
  const cur = currentValues(order);
  const exp = body?.expected;
  if (exp && typeof exp === "object") {
    for (const f of CUSTOMER_FIELDS) {
      if (typeof exp[f] === "string" && exp[f].trim() !== cur[f]) {
        return { ok: false, status: 409, error: "The customer details were changed meanwhile: reload the page", reason: "changed" };
      }
    }
  }
  const c = body?.customer ?? {};
  const ig = normaliseInstagram(c.customer_instagram ?? c.instagram);
  if (ig?.startsWith("invalid:")) return { ok: false, status: 400, error: "The Instagram handle is not valid", reason: "input" };
  const next: CustomerValues = {
    first_name: clean(c.first_name, 100),
    last_name: clean(c.last_name, 100),
    email: clean(c.email, 254).toLowerCase(),
    phone: clean(c.phone, 40),
    customer_instagram: ig ?? "",
  };
  if (next.email && !EMAIL_RE.test(next.email)) return { ok: false, status: 400, error: "A valid email is required", reason: "input" };
  if (!next.first_name && !next.last_name && !next.phone && !next.email && !next.customer_instagram) {
    return { ok: false, status: 400, error: "Give at least a name or a contact: name, phone, email or Instagram", reason: "input" };
  }
  // Un e-mail en majuscules n'est pas un changement.
  const same = (f: CustomerField) => (f === "email" ? next.email === cur.email.toLowerCase() : next[f] === cur[f]);
  return { ok: true, next, changed: CUSTOMER_FIELDS.filter((f) => !same(f)) };
}

/** Texte de la note interne : « Téléphone : (vide) → 079 123 45 67 ». */
export function changeNote(before: CustomerValues, after: CustomerValues, changed: CustomerField[]): string {
  const v = (s: string) => (s ? s : "(vide)");
  return ["Coordonnées du client modifiées :", ...changed.map((f) => `• ${LABELS[f]} : ${v(before[f])} → ${v(after[f])}`)].join("\n");
}

type Skipped = { field: "email" | "phone"; reason: "other_record" };

/**
 * Applique un plan valide : commande, historique, note, fiche client.
 * Renvoie les cases de la fiche client complétées et celles laissées.
 */
// deno-lint-ignore no-explicit-any
export async function applyCustomerEdit(supabase: any, order: any, plan: Extract<CustomerPlan, { ok: true }>, adminEmail: string) {
  const before = currentValues(order);
  const { next, changed } = plan;
  if (changed.length === 0) return { unchanged: true, customerFilled: [] as string[], customerSkipped: [] as Skipped[] };

  const patch: Record<string, unknown> = { last_edited_at: new Date().toISOString() };
  for (const f of changed) patch[f] = next[f] === "" ? (f === "customer_instagram" ? null : "") : next[f];
  const { data: upd, error } = await supabase.from("orders").update(patch).eq("id", order.id).select("id");
  if (error) throw new Error(`Failed to update the customer details: ${error.message}`);
  if (!upd || upd.length !== 1) throw new Error("Failed to update the customer details");

  // order_email_events.email est obligatoire : une adresse effacée n'y est pas notée (la note interne la garde).
  if (changed.includes("email") && next.email) {
    const { error: eErr } = await supabase.from("order_email_events").insert({
      order_id: order.id, kind: "email_change", email: next.email, previous_email: before.email || null, status: "done",
      idempotency_key: `email-change-${crypto.randomUUID()}`, created_by: adminEmail, finished_at: new Date().toISOString(),
    });
    if (eErr) console.error("update_customer: email changed but not logged:", eErr);
  }
  const { error: nErr } = await supabase.from("order_internal_notes").insert({
    order_id: order.id, body: changeNote(before, next, changed), image_paths: [],
    author_email: adminEmail, author_name: ADMIN_NAMES[adminEmail] ?? adminEmail,
  });
  if (nErr) console.error("update_customer: saved but note not written:", nErr);

  // Fiche client : compléter les cases vides seulement.
  const customerFilled: string[] = [];
  const customerSkipped: Skipped[] = [];
  let customerId: string | null = order.customer_ref_id ?? null;
  if (customerId) {
    // deno-lint-ignore no-explicit-any
    let cust: any = null;
    for (let hop = 0; hop < 3 && customerId; hop++) {
      const { data } = await supabase.from("customers").select("id, first_name, last_name, email, phone, merged_into").eq("id", customerId).maybeSingle();
      cust = data;
      if (!cust?.merged_into) break;
      customerId = cust.merged_into;
    }
    if (cust && !cust.merged_into) {
      const fill: Record<string, string> = {};
      const blank = (v: unknown) => !String(v ?? "").trim();
      if (blank(cust.first_name) && next.first_name) fill.first_name = next.first_name;
      if (blank(cust.last_name) && next.last_name) fill.last_name = next.last_name;
      if (blank(cust.email) && next.email) {
        const { data: other } = await supabase.from("customers").select("id").eq("email_norm", next.email.toLowerCase()).is("merged_into", null).neq("id", cust.id).limit(1);
        if ((other ?? []).length > 0) customerSkipped.push({ field: "email", reason: "other_record" });
        else fill.email = next.email;
      }
      const pn = next.phone ? normPhone(next.phone) : null;
      if (blank(cust.phone) && next.phone && pn) {
        const { data: other } = await supabase.from("customers").select("id").eq("phone_norm", pn).is("merged_into", null).neq("id", cust.id).limit(1);
        if ((other ?? []).length > 0) customerSkipped.push({ field: "phone", reason: "other_record" });
        else fill.phone = next.phone;
      }
      if (Object.keys(fill).length > 0) {
        let q = supabase.from("customers").update({ ...fill, updated_at: new Date().toISOString() }).eq("id", cust.id);
        // Seulement si la case est toujours vide (autre fenêtre ouverte).
        for (const k of Object.keys(fill)) q = q.or(`${k}.is.null,${k}.eq.`);
        const { data: filled, error: cErr } = await q.select("id");
        if (cErr) console.error("update_customer: customer record not completed:", cErr);
        else if ((filled ?? []).length === 1) customerFilled.push(...Object.keys(fill));
      }
    }
  }
  return { unchanged: false, customerFilled, customerSkipped };
}
