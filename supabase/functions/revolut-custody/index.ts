import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { requireAdmin } from "../_shared/admin-auth.ts";
import { corsHeaders } from "../_shared/cors.ts";

// F52 (27.12.2026, Mel) — Compta > « Coffre Revolut » : qui a reçu chaque
// paiement à la main (Mel, Eli, directement sur Revolut) et s'il est arrivé
// sur le Revolut Bento. Session admin requise. Lit les paiements, n'écrit que
// dans payment_custody (+ historique compta_audit) : aucune commande, aucun
// paiement, aucun total de la Compta n'est modifié ; aucun e-mail.
//
//   overview  toutes les lignes
//   set       { source, id, what: "receiver" | "revolut" | "note", value, on }

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

serve(async (req) => {
  const cors = corsHeaders(req);
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
  const bad = (error: string) => json({ error, reason: "input" }, 400);
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } },
    );
    const admin = await requireAdmin(req, supabase);
    if (!admin) return json({ error: "Admin sign-in required", reason: "auth" }, 401);

    const body = await req.json().catch(() => ({}));
    let result;
    if (body?.action === "overview") {
      result = await supabase.rpc("payment_custody_overview", {});
    } else if (body?.action === "set") {
      const source = String(body.source ?? ""), what = String(body.what ?? ""), id = String(body.id ?? "");
      if (!["payment", "order", "edit", "gift"].includes(source) || !UUID_RE.test(id)) return bad("Paiement invalide");
      if (!["receiver", "revolut", "note"].includes(what)) return bad("Action invalide");
      const yes = what === "revolut" && body.value === true;
      const on = yes ? String(body.on ?? "") : null;
      if (on !== null && (!DATE_RE.test(on) || Number.isNaN(Date.parse(on)))) return bad("Date invalide");
      const value = what === "revolut" ? (yes ? "yes" : "no") : (String(body.value ?? "").trim().slice(0, 500) || null);
      result = await supabase.rpc("payment_custody_set", { p_source: source, p_id: id, p_what: what, p_value: value, p_on: on, p_by: admin.email });
    } else {
      return bad("Action inconnue");
    }
    if (result.error) {
      const { code, message } = result.error as { code?: string; message?: string };
      if (code === "P0001") return json({ error: message, reason: "refused" }, 409);
      if (code === "P0002") return json({ error: message, reason: "not_found" }, 404);
      throw result.error;
    }
    return json({ data: result.data });
  } catch (e) {
    console.error("revolut-custody error:", e);
    return json({ error: "Erreur inattendue. Réessayez.", reason: "server" }, 500);
  }
});
