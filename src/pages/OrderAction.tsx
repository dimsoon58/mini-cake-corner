import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle, XCircle, Loader2, AlertTriangle, Info } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useLang } from "@/context/LanguageContext";
import { extractFunctionErrorBody } from "@/lib/functionErrors";
import { formatChf } from "@/lib/money";

// Page « Accepter / Refuser » des emails de nouvelle commande (Mel et Eli
// reçoivent le même email).
// 01.12.2026 : avant de cliquer, la page montre la commande (n°, client,
// montant) et son état. Une commande déjà acceptée ou refusée (par l'autre
// email ou dans l'admin) l'affiche clairement, avec la date, au lieu de
// l'erreur technique « Edge Function returned a non-2xx status code ».
// L'aperçu est en lecture seule (manage-order action « preview »).

type Summary = {
  orderNumber: string | null;
  customer: string;
  total: number;
  fulfillmentType: string | null;
  state: string; // pending | approved | rejected | cancelled
  decidedAt: string | null;
};

const decidedLabel = (iso: string | null) => {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const date = d.toLocaleDateString("fr-CH", { timeZone: "Europe/Zurich", day: "2-digit", month: "2-digit", year: "numeric" });
  const time = d.toLocaleTimeString("fr-CH", { timeZone: "Europe/Zurich", hour: "2-digit", minute: "2-digit" });
  return { date, time };
};

const OrderAction = () => {
  const { t } = useLang();
  const [searchParams] = useSearchParams();
  const orderId = searchParams.get("orderId");
  const action = searchParams.get("action");
  const token = searchParams.get("token");

  const isValidAction = action === "approve" || action === "reject" || action === "decline";
  const isDecline = action === "reject" || action === "decline";
  const hasParams = !!orderId && !!action && !!token && isValidAction;

  // "idle" = waiting for an explicit click on the confirm button below.
  // Simply loading this page — including automated link scanners that
  // pre-fetch links found in the notification email (Outlook Safe Links,
  // Gmail, corporate mail filters, etc.) — must never by itself capture,
  // void, or refund a payment. Only a real click on the button calls
  // manage-order with approve / decline. The summary read on load is
  // read-only.
  const [status, setStatus] = useState<"idle" | "invalid" | "loading" | "success" | "error">(hasParams ? "idle" : "invalid");
  const [message, setMessage] = useState(() => {
    if (!orderId || !action || !token) {
      return t("Missing required parameters. Please use the link from the notification email.", "Paramètres requis manquants. Veuillez utiliser le lien reçu dans l'e-mail de notification.");
    }
    if (!isValidAction) {
      return t("Invalid action. Must be 'approve', 'reject', or 'decline'.", "Action invalide. Elle doit être « approve », « reject » ou « decline ».");
    }
    return "";
  });
  const [summary, setSummary] = useState<Summary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(hasParams);

  const loadSummary = async (): Promise<Summary | null> => {
    const { data, error } = await supabase.functions.invoke("manage-order", { body: { orderId, action: "preview", token } });
    if (error) {
      const body = await extractFunctionErrorBody(error);
      if (body?.reason === "invalid_token" || body?.reason === "not_found") {
        setStatus("invalid");
        setMessage(t(
          "This link is no longer valid. Open the order from the admin instead.",
          "Ce lien n'est plus valable. Ouvrez la commande depuis l'admin.",
        ));
      }
      // Autre échec (réseau…) : la page reste utilisable sans l'aperçu.
      return null;
    }
    if (!data || typeof data.state !== "string") return null;
    const s = data as Summary;
    setSummary(s);
    return s;
  };

  useEffect(() => {
    if (!hasParams) return;
    let cancelled = false;
    loadSummary().finally(() => { if (!cancelled) setSummaryLoading(false); });
    return () => { cancelled = true; };
    // Chargé une seule fois par lien.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId, token, hasParams]);

  const execute = async () => {
    setStatus("loading");
    try {
      const { data, error } = await supabase.functions.invoke("manage-order", {
        body: { orderId, action, token },
      });

      if (error) {
        const body = await extractFunctionErrorBody(error);
        // Déjà décidée entre-temps (par l'autre email ou l'admin) : on
        // recharge l'état et on l'affiche, ce n'est pas une panne.
        if (body && (body.status === "approved" || body.status === "rejected" || body.alreadyDecided === true)) {
          const fresh = await loadSummary();
          if (fresh && fresh.state !== "pending") { setStatus("idle"); return; }
        }
        setStatus("error");
        setMessage(
          typeof body?.error === "string" && body.error
            ? body.error
            : t("The server could not be reached. Please try again or open the order in the admin.", "Le serveur n'a pas pu être joint. Réessayez ou ouvrez la commande dans l'admin."),
        );
        return;
      }

      if (data?.error) {
        setStatus("error");
        setMessage(data.error);
        return;
      }

      setStatus("success");
      if (!isDecline) {
        setMessage(t("Order approved! Payment has been captured and a calendar event has been created.", "Commande approuvée ! Le paiement a été capturé et un événement a été ajouté au calendrier."));
      } else {
        // A refusal NEVER refunds automatically — the refund is done by hand by
        // Bento Cake Studio in PostFinance Checkout. Show what actually has to
        // be done, using the values manage-order returns.
        const amount = Number(data?.refundDueAmount ?? 0).toFixed(2);
        if (data?.refundStatus === "to_refund") {
          setMessage(
            data?.fulfillmentType === "mixed"
              ? t(
                  `Cake part declined. The workshop stays confirmed. The CHF ${amount} refund still has to be issued manually in PostFinance Checkout. The customer has been notified of the refusal.`,
                  `Partie gâteau refusée. Le workshop reste confirmé. Le remboursement de CHF ${amount} reste à effectuer manuellement dans PostFinance Checkout. Le client a été informé du refus.`,
                )
              : t(
                  `Order declined. The CHF ${amount} refund still has to be issued manually in PostFinance Checkout. The customer has been notified of the refusal.`,
                  `Commande refusée. Le remboursement de CHF ${amount} reste à effectuer manuellement dans PostFinance Checkout. Le client a été informé du refus.`,
                )
          );
        } else {
          setMessage(t(
            "Order declined. No manual refund is needed for this order. The customer has been notified of the refusal.",
            "Commande refusée. Aucun remboursement manuel n'est nécessaire pour cette commande. Le client a été informé du refus.",
          ));
        }
      }
    } catch (err) {
      setStatus("error");
      setMessage(err instanceof Error ? err.message : t("Unknown error occurred.", "Une erreur inconnue est survenue."));
    }
  };

  // Déjà décidée (ou annulée) : plus de bouton, juste l'état.
  const alreadyDone = status === "idle" && !!summary && summary.state !== "pending";
  const when = decidedLabel(summary?.decidedAt ?? null);
  const whenText = when ? t(` on ${when.date} at ${when.time}`, ` le ${when.date} à ${when.time}`) : "";
  const alreadyTitle = summary?.state === "approved"
    ? t("Order already accepted", "Commande déjà acceptée")
    : summary?.state === "rejected"
      ? t("Order already declined", "Commande déjà refusée")
      : t("Order cancelled", "Commande annulée");
  const alreadyText = summary?.state === "approved"
    ? t(`It was accepted${whenText}. Nothing else to do.`, `Elle a été acceptée${whenText}. Rien d'autre à faire.`)
    : summary?.state === "rejected"
      ? t(`It was declined${whenText}. Nothing else to do.`, `Elle a été refusée${whenText}. Rien d'autre à faire.`)
      : t("This order is cancelled. Nothing else to do.", "Cette commande est annulée. Rien d'autre à faire.");
  const sameAsAsked = summary && ((summary.state === "approved" && !isDecline) || (summary.state === "rejected" && isDecline));
  const adminUrl = orderId ? `/admin/order/${orderId}${token ? `?token=${encodeURIComponent(token)}` : ""}` : "/admin";

  const summaryCard = summary && (
    <div className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm text-left" data-testid="order-action-summary">
      <p className="font-semibold text-foreground">{summary.orderNumber ?? t("Order", "Commande")}</p>
      <p className="text-muted-foreground">
        {[summary.customer, formatChfLabel(summary.total)].filter(Boolean).join(" · ")}
      </p>
    </div>
  );

  return (
    <div className="min-h-screen bg-muted/30 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-lg p-8 max-w-md w-full text-center space-y-6">
        <div className="flex justify-center">
          <div className="w-20 h-20 rounded-full flex items-center justify-center" style={{
            background: alreadyDone ? "#e0f2fe" :
              status === "idle" ? "#f3f4f6" :
              status === "loading" ? "#f3f4f6" :
              status === "success" && !isDecline ? "#d1fae5" :
              status === "success" && isDecline ? "#fef2f2" :
              "#fef3c7"
          }}>
            {alreadyDone && <Info className="w-10 h-10 text-sky-700" />}
            {status === "idle" && !alreadyDone && (isDecline
              ? <XCircle className="w-10 h-10 text-red-600" />
              : <CheckCircle className="w-10 h-10 text-emerald-600" />)}
            {status === "loading" && <Loader2 className="w-10 h-10 animate-spin text-muted-foreground" />}
            {status === "success" && !isDecline && <CheckCircle className="w-10 h-10 text-emerald-600" />}
            {status === "success" && isDecline && <XCircle className="w-10 h-10 text-red-600" />}
            {(status === "error" || status === "invalid") && <AlertTriangle className="w-10 h-10 text-amber-600" />}
          </div>
        </div>

        <h1 className="text-2xl font-serif text-foreground">
          {alreadyDone && alreadyTitle}
          {status === "idle" && !alreadyDone && (isDecline
            ? t("Decline this order?", "Refuser cette commande ?")
            : t("Approve this order?", "Approuver cette commande ?"))}
          {status === "loading" && t("Processing...", "Traitement en cours...")}
          {status === "success" && !isDecline && t("Order Confirmed ✅", "Commande confirmée ✅")}
          {status === "success" && isDecline && t("Order Declined ❌", "Commande refusée ❌")}
          {(status === "error" || status === "invalid") && t("Action Failed", "Échec de l'action")}
        </h1>

        {status !== "invalid" && summaryCard}

        {alreadyDone && (
          <div className="space-y-4">
            <p className="text-muted-foreground text-sm leading-relaxed">{alreadyText}</p>
            {!sameAsAsked && summary?.state !== "cancelled" && (
              <p className="text-xs text-amber-800">
                {isDecline
                  ? t("Your refusal was not applied.", "Votre refus n'a pas été appliqué.")
                  : t("Your acceptance was not applied.", "Votre acceptation n'a pas été appliquée.")}
              </p>
            )}
            <Link to={adminUrl} className="inline-block w-full rounded-lg border border-border py-3 px-6 text-sm font-medium hover:bg-muted transition-colors">
              {t("View the order", "Voir la commande")}
            </Link>
          </div>
        )}

        {status === "idle" && !alreadyDone && (
          <div className="space-y-4">
            <p className="text-muted-foreground text-sm leading-relaxed">
              {summaryLoading
                ? t("Loading the order…", "Chargement de la commande…")
                : t("Please confirm this action. Nothing happens until you click the button below.", "Merci de confirmer cette action. Rien ne se passe tant que vous n'avez pas cliqué sur le bouton ci-dessous.")}
            </p>
            <button
              onClick={execute}
              disabled={summaryLoading}
              className={
                (isDecline
                  ? "w-full rounded-lg bg-red-600 text-white font-medium py-3 px-6 hover:bg-red-700 transition-colors"
                  : "w-full rounded-lg bg-emerald-600 text-white font-medium py-3 px-6 hover:bg-emerald-700 transition-colors")
                + " disabled:opacity-50"
              }
            >
              {isDecline ? t("Confirm decline", "Confirmer le refus") : t("Confirm approval", "Confirmer l'acceptation")}
            </button>
          </div>
        )}

        {status === "success" && !isDecline ? (
          <div className="space-y-4">
            <p className="text-muted-foreground text-sm leading-relaxed">
              {t("Your order has been successfully placed and your payment has been processed.", "Votre commande a bien été enregistrée et votre paiement a été traité.")}
            </p>
            <p className="text-muted-foreground text-sm leading-relaxed">
              {t("We are now preparing your order.", "Nous préparons désormais votre commande.")}
            </p>
            <p className="text-muted-foreground text-sm leading-relaxed">
              {t("You may close this page.", "Vous pouvez fermer cette page.")}
            </p>
          </div>
        ) : status !== "idle" ? (
          <>
            <p className="text-muted-foreground text-sm leading-relaxed">{message}</p>
            {status === "success" && (
              <p className="text-xs text-muted-foreground">{t("You can close this page.", "Vous pouvez fermer cette page.")}</p>
            )}
            {(status === "error" || status === "invalid") && orderId && (
              <Link to={adminUrl} className="inline-block text-sm underline underline-offset-2">
                {t("Open the order in the admin", "Ouvrir la commande dans l'admin")}
              </Link>
            )}
          </>
        ) : null}

        <div className="pt-4 border-t border-border">
          <p className="text-xs text-muted-foreground">Bento Cake Studio · {t("Order Management", "Gestion des commandes")}</p>
        </div>
      </div>
    </div>
  );
};

const formatChfLabel = (n: number) => (Number.isFinite(n) && n > 0 ? `CHF ${formatChf(n)}` : "");

export default OrderAction;
