// Commande manuelle — fiche client choisie dans l'éditeur (09.12.2026, Mel).
// L'éditeur peut rechercher une fiche existante (Clients) et la sélectionner :
// ses coordonnées préremplissent le formulaire, et la commande est rattachée
// à CETTE fiche, avec ou sans e-mail (sans choix, le rattachement automatique
// par e-mail de la base reste inchangé).
//   • Nouvelle commande : orders.customer_ref_id est écrit à l'insertion (le
//     trigger trg_orders_link_customer ne fait alors rien).
//   • Brouillon existant rattaché à une autre fiche : relink_order_customer
//     (trace « order_relinked » sur la fiche).
//   • Fiche : ses cases VIDES sont complétées avec la commande (comme
//     update_customer). Avec « Mettre aussi à jour la fiche client », le
//     prénom, le nom et le téléphone de la fiche prennent ceux de la commande
//     (trace « updated » avec l'avant). L'e-mail d'une fiche n'est JAMAIS
//     remplacé ici : il passe par « Modifier l'adresse email » (compte, Brevo).
//   • Un e-mail ou un téléphone déjà présent sur une AUTRE fiche n'est pas
//     copié (à fusionner depuis Clients).
//   • La commande garde toujours SES coordonnées : la fiche ne réécrit jamais
//     une commande.

import { normPhone } from "./customer-edit.ts";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type LinkRequest = { customerRefId: string | null; updateRecord: boolean };
export type LinkSkipped = { field: "email" | "phone"; reason: "other_record" };
export type LinkResult = {
  customerId: string | null;
  relinked: boolean;
  filled: string[];
  updated: string[];
  skipped: LinkSkipped[];
  error?: string;
};
type Values = { first_name: string; last_name: string; email: string; phone: string };
// deno-lint-ignore no-explicit-any
type Customer = { id: string; first_name: string | null; last_name: string | null; email: string | null; phone: string | null; merged_into: string | null } & Record<string, any>;

/** Lit la demande de l'éditeur. Pur. Un identifiant mal formé = pas de fiche. */
// deno-lint-ignore no-explicit-any
export function parseLinkRequest(body: any): LinkRequest {
  const raw = typeof body?.customerRefId === "string" ? body.customerRefId.trim() : "";
  const id = UUID_RE.test(raw) ? raw : null;
  return { customerRefId: id, updateRecord: !!id && body?.updateCustomerRecord === true };
}

/** La fiche choisie, en suivant une éventuelle fusion ; null si introuvable. */
// deno-lint-ignore no-explicit-any
export async function resolveCustomer(supabase: any, id: string | null): Promise<Customer | null> {
  let cur: string | null = id;
  for (let hop = 0; hop < 3 && cur; hop++) {
    const { data, error } = await supabase.from("customers")
      .select("id, first_name, last_name, email, phone, company, merged_into, profile_id").eq("id", cur).maybeSingle();
    if (error) throw new Error(`Failed to load the customer record: ${error.message}`);
    if (!data) return null;
    if (!data.merged_into) return data as Customer;
    cur = data.merged_into;
  }
  return null;
}

/**
 * Ce qui change sur la fiche. Pur : aucun accès à la base.
 *   fill   = cases vides de la fiche complétées par la commande ;
 *   update = (case cochée) prénom / nom / téléphone remplacés.
 */
export function planRecordChanges(cust: Customer, order: Values, updateRecord: boolean) {
  const blank = (v: unknown) => !String(v ?? "").trim();
  const fill: Partial<Values> = {};
  const update: Partial<Values> = {};
  for (const k of ["first_name", "last_name", "email", "phone"] as const) {
    const next = order[k].trim();
    if (!next) continue;                                   // une case vide de la commande n'efface jamais la fiche
    if (blank(cust[k])) fill[k] = next;
    else if (updateRecord && k !== "email") {
      const same = k === "phone" ? normPhone(next) === normPhone(String(cust.phone)) : next === String(cust[k]).trim();
      if (!same) update[k] = next;
    }
  }
  return { fill, update };
}

/** Après l'enregistrement de la commande : rattachement + fiche. Ne lève jamais. */
export async function applyCustomerLink(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  args: { orderId: string; currentRefId: string | null; chosen: Customer | null; order: Values; updateRecord: boolean; by: string },
): Promise<LinkResult> {
  const res: LinkResult = { customerId: args.chosen?.id ?? args.currentRefId, relinked: false, filled: [], updated: [], skipped: [] };
  const cust = args.chosen;
  if (!cust) return res;
  try {
    if (args.currentRefId !== cust.id) {
      const { error } = await supabase.rpc("relink_order_customer", { p_order: args.orderId, p_customer: cust.id, p_by: args.by });
      if (error) throw new Error(`relink: ${error.message}`);
      res.relinked = true;
    }
    const { fill, update } = planRecordChanges(cust, args.order, args.updateRecord);
    const patch: Record<string, string> = {};
    for (const [k, v] of Object.entries({ ...fill, ...update }) as [keyof Values, string][]) {
      if (k === "email") {
        const { data } = await supabase.from("customers").select("id").eq("email_norm", v.toLowerCase()).is("merged_into", null).neq("id", cust.id).limit(1);
        if ((data ?? []).length) { res.skipped.push({ field: "email", reason: "other_record" }); continue; }
      }
      if (k === "phone") {
        const pn = normPhone(v);
        if (!pn) continue;
        const { data } = await supabase.from("customers").select("id").eq("phone_norm", pn).is("merged_into", null).neq("id", cust.id).limit(1);
        if ((data ?? []).length) { res.skipped.push({ field: "phone", reason: "other_record" }); continue; }
      }
      patch[k] = v;
    }
    if (Object.keys(patch).length) {
      const { error } = await supabase.from("customers").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", cust.id).is("merged_into", null);
      if (error) throw new Error(`record: ${error.message}`);
      const updatedKeys = Object.keys(patch).filter((k) => k in update);
      res.filled = Object.keys(patch).filter((k) => !(k in update));
      res.updated = updatedKeys;
      if (updatedKeys.length) {
        const before: Record<string, unknown> = {};
        for (const k of updatedKeys) before[k] = cust[k];
        const { error: eErr } = await supabase.from("customer_events").insert({
          customer_id: cust.id, kind: "updated", created_by: args.by,
          detail: { from: "manual_order", order_id: args.orderId, before, after: Object.fromEntries(updatedKeys.map((k) => [k, patch[k]])) },
        });
        if (eErr) console.error("customer-link: record updated but not logged:", eErr);
      }
      if ("phone" in patch) await supabase.rpc("customer_check_phone", { p_customer: cust.id });
    }
  } catch (e) {
    console.error("customer-link:", e);
    res.error = e instanceof Error ? e.message : String(e);
  }
  return res;
}
