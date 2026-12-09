import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { corsHeaders } from "../_shared/cors.ts";
import { safeEqual } from "../_shared/admin-auth.ts";
import { closeExpiredProposals, proposalRecaps, proposalState, sendTeamNotice, zurichDate } from "../_shared/supplement-proposal.ts";
import { applySupplementProposal } from "../manage-manual-order/placed-edit.ts";
import { sortItemRows } from "../manage-manual-order/rows.ts";

// Supplément proposé au client (09.12.2026, Mel) — page publique
// /supplement/<jeton>. Le jeton aléatoire du lien est la seule clé ; la page
// ne montre que le prénom, le numéro, les récapitulatifs et les montants.
//   get   : la proposition (commande actuelle, commande proposée, supplément, délai)
//   keep  : « Garder ma commande » → rien ne change, l'équipe est prévenue
//   apply : (interne, clé service seulement) appelée par la finalisation du
//           paiement : enregistre la modification puis le supplément payé.
// Payer passe par pay-order-link (même jeton) : transaction PostFinance,
// autorisation, application ici, puis débit.

const TOKEN_RE = /^[A-Za-z0-9]{20,64}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const json = (cors: Record<string, string>, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const r2 = (n: unknown) => Math.round((Number(n ?? 0) || 0) * 100) / 100;

serve(async (req) => {
  const cors = corsHeaders(req);
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json(cors, { error: "Method not allowed" }, 405);

  try {
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", serviceKey, { auth: { persistSession: false } });
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action ?? "get");

    // ── Interne : appliquer au paiement ─────────────────────────────────
    if (action === "apply") {
      const auth = req.headers.get("Authorization") ?? "";
      if (!serviceKey || !safeEqual(auth, `Bearer ${serviceKey}`)) return json(cors, { error: "Forbidden" }, 403);
      const proposalId = String(body?.proposalId ?? "");
      const attemptId = String(body?.attemptId ?? "");
      const txId = String(body?.txId ?? "");
      if (!UUID_RE.test(proposalId) || !UUID_RE.test(attemptId) || !txId) return json(cors, { error: "Bad input" }, 400);
      const r = await applySupplementProposal(supabase, proposalId, attemptId, txId);
      return json(cors, r);
    }

    // ── Public : par le jeton ───────────────────────────────────────────
    const token = String(body?.token ?? "");
    if (!TOKEN_RE.test(token)) return json(cors, { error: "Lien introuvable", reason: "not_found" }, 404);
    const { data: link } = await supabase.from("order_payment_links").select("id, order_id, proposal_id, status").eq("token", token).maybeSingle();
    if (!link?.proposal_id) return json(cors, { error: "Lien introuvable", reason: "not_found" }, 404);
    await closeExpiredProposals(supabase, link.order_id);

    const view = async () => {
      const { data: p } = await supabase.from("order_edit_proposals").select("*").eq("id", link.proposal_id).maybeSingle();
      const { data: o } = await supabase.from("orders").select("*").eq("id", link.order_id).maybeSingle();
      if (!p || !o) return null;
      const cancelled = o.order_validation === "cancelled" || o.order_validation === "rejected" || !!o.order_failure_reason;
      let state: string = proposalState(p, zurichDate());
      if (cancelled && (state === "open" || state === "expired")) state = "cancelled";
      let recaps = null;
      if (state === "open" || state === "applying") {
        const { data: its } = await supabase.from("order_items").select("*").eq("order_id", o.id);
        const { data: fuls } = await supabase.from("order_fulfillments").select("*").eq("order_id", o.id);
        try { recaps = proposalRecaps(o, sortItemRows(its ?? []), fuls ?? [], p); } catch (e) { console.error("supplement-proposal: recap failed:", e); }
      }
      return {
        orderNumber: o.order_number ?? null,
        firstName: o.first_name ?? null,
        lang: o.lang === "en" ? "en" : "fr",
        state,
        amount: r2(p.supplement_amount),
        currentTotal: r2(p.expected_total),
        newTotal: r2(p.new_total),
        deadline: p.deadline,
        message: p.message ?? null,
        before: recaps?.before ?? null,
        after: recaps?.after ?? null,
      };
    };

    if (action === "get") {
      const v = await view();
      return v ? json(cors, { data: v }) : json(cors, { error: "Lien introuvable", reason: "not_found" }, 404);
    }

    if (action === "keep") {
      const now = new Date().toISOString();
      const { data: kept } = await supabase.from("order_edit_proposals")
        .update({ status: "kept", answered_at: now, answered_by: "client", updated_at: now })
        .eq("id", link.proposal_id).eq("status", "proposed").gte("deadline", zurichDate()).select("*");
      if (!kept || kept.length !== 1) return json(cors, { error: "closed", reason: "closed", data: await view() }, 409);
      await supabase.from("order_payment_links")
        .update({ status: "disabled", disabled_at: now, disabled_by: "client", disabled_reason: "Le client garde sa commande" })
        .eq("id", link.id).eq("status", "active");
      const p = kept[0];
      const { data: o } = await supabase.from("orders").select("order_number, first_name, last_name").eq("id", link.order_id).maybeSingle();
      await sendTeamNotice(`Garde sa commande — ${o?.order_number ?? link.order_id}`, [
        `Commande : ${o?.order_number ?? link.order_id} (${[o?.first_name, o?.last_name].filter(Boolean).join(" ")})`,
        `Le client ne prend pas le supplément proposé (CHF ${r2(p.supplement_amount).toFixed(2)}) : la commande reste comme elle était.`,
        ...(p.summary ? ["Proposition refusée :", ...String(p.summary).split("\n")] : []),
      ], "info", `proposal-kept-${p.id}`);
      return json(cors, { success: true, data: await view() });
    }

    return json(cors, { error: "Action inconnue", reason: "input" }, 400);
  } catch (e) {
    console.error("supplement-proposal error:", e);
    return json(cors, { error: "Erreur inattendue. Réessayez.", reason: "server" }, 500);
  }
});
