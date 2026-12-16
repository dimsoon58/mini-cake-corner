import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { supabase } from "@/integrations/supabase/client";
import { useLang } from "@/context/LanguageContext";
import { useSessionPin } from "@/lib/adminSession";
import { deleteOrderErrorText, orderHasRealPayment } from "@/lib/manualOrderDelete";

// « Supprimer la commande » (15.12.2026, Mel) — commande créée dans l'Admin
// seulement. Suppression LOGIQUE (manage-manual-order action delete) : la
// commande est cachée partout, ses places de workshop libérées ; paiements,
// factures et historique restent en base. Aucun remboursement, aucun e-mail.

const field = "w-full border border-input bg-background px-2 py-1.5 text-sm rounded-none";

type Props = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  order: Record<string, any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  items: Record<string, any>[];
  onChanged: () => void;
};

export const DeleteManualOrderPanel = ({ order, items, onChanged }: Props) => {
  const { t } = useLang();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [paidOk, setPaidOk] = useState(false);
  const [pin, setPin, pinBySession] = useSessionPin();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const paid = orderHasRealPayment(order);
  const seats = items.filter((it) => it.product === "workshop" && it.production_status !== "cancelled")
    .reduce((s, it) => s + (Number(it.workshop_participants) || 0), 0);

  if (order.deleted_at) {
    return (
      <div className="border border-destructive/40 bg-destructive/5 p-4 text-sm space-y-1" data-testid="order-deleted-banner">
        <p className="font-semibold text-destructive inline-flex items-center gap-1.5"><Trash2 className="w-4 h-4" />{t("Deleted order", "Commande supprimée")}</p>
        <p className="text-muted-foreground">
          {new Date(order.deleted_at).toLocaleString("fr-CH")}{order.deleted_by ? ` · ${order.deleted_by}` : ""}{order.deleted_reason ? ` · ${order.deleted_reason}` : ""}
        </p>
        <p className="text-xs text-muted-foreground">{t("Kept in the database (payments and invoices included). Hidden from every list.", "Gardée en base (paiements et factures compris). Cachée de toutes les listes.")}</p>
      </div>
    );
  }

  const run = async () => {
    setError(null);
    if (!pin.trim()) { setError(t("Please enter the admin PIN.", "Veuillez saisir le code PIN administrateur.")); return; }
    if (paid && !paidOk) { setError(t("Tick the box: this order has a payment.", "Cochez la case : cette commande a un paiement.")); return; }
    if (!window.confirm(t(`Delete ${order.order_number}? It disappears from every view.`, `Supprimer ${order.order_number} ? Elle disparaît de toutes les vues.`))) return;
    setBusy(true);
    const { data, error: err } = await supabase.functions.invoke("manage-manual-order", {
      body: { action: "delete", orderId: order.id, reason: reason.trim() || null, confirmPaid: paid && paidOk, pin },
    });
    setBusy(false);
    if (err || data?.error) {
      let detail = data;
      if (!detail?.error) { try { detail = await (err as { context?: Response }).context?.json(); } catch { detail = null; } }
      setError(deleteOrderErrorText(detail, t));
      return;
    }
    setPin("");
    onChanged();
    navigate("/admin/orders");
  };

  return (
    <div className="border border-border p-4 space-y-3" data-testid="delete-order-panel">
      {!open ? (
        <Button variant="outline" size="sm" className="rounded-none text-destructive border-destructive/40 hover:bg-destructive/5" onClick={() => setOpen(true)}>
          <Trash2 className="w-4 h-4 mr-1" />{t("Delete the order", "Supprimer la commande")}
        </Button>
      ) : (
        <div className="space-y-3">
          <p className="text-sm font-semibold inline-flex items-center gap-1.5"><Trash2 className="w-4 h-4 text-destructive" />{t("Delete the order", "Supprimer la commande")}</p>
          <ul className="text-xs text-muted-foreground list-disc pl-4 space-y-0.5">
            <li>{t("Removed from Today, Production, Planning, labels and the order lists.", "Retirée de Aujourd'hui, Production, Planning, étiquettes et listes de commandes.")}</li>
            {seats > 0 && <li>{t(`${seats} workshop seat(s) released.`, `${seats} place(s) de workshop libérée(s).`)}</li>}
            <li>{t("Nothing is erased: the order stays in the database. No email, no refund.", "Rien n'est effacé : la commande reste en base. Aucun e-mail, aucun remboursement.")}</li>
          </ul>
          {paid && (
            <div className="border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 space-y-2" data-testid="delete-paid-warning">
              <p className="font-semibold inline-flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" />{t("This order has a real payment.", "Cette commande a un vrai paiement.")}</p>
              <p>{t("The money stays recorded as received in the accounts. Nothing is refunded: to refund the customer, use « Cancel the order » instead.",
                "L'argent reste enregistré comme encaissé en compta. Rien n'est remboursé : pour rembourser la cliente, utilisez plutôt « Annuler la commande ».")}</p>
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={paidOk} onChange={(e) => setPaidOk(e.target.checked)} />
                {t("I understand, delete anyway", "J'ai compris, supprimer quand même")}
              </label>
            </div>
          )}
          <div>
            <label className="text-xs text-muted-foreground">{t("Reason (optional)", "Motif (facultatif)")}</label>
            <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} className={field} placeholder={t("Duplicate, mistake…", "Doublon, erreur…")} />
          </div>
          {!pinBySession && (
            <div>
              <label className="text-xs text-muted-foreground">{t("Admin PIN", "Code PIN administrateur")}</label>
              <PasswordInput value={pin} onChange={(e) => setPin(e.target.value)} className={field} autoComplete="off" />
            </div>
          )}
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="flex gap-2">
            <Button variant="destructive" size="sm" className="rounded-none" disabled={busy || (paid && !paidOk)} onClick={run}>
              {busy ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Trash2 className="w-4 h-4 mr-1" />}{t("Delete", "Supprimer")}
            </Button>
            <Button variant="ghost" size="sm" className="rounded-none" disabled={busy} onClick={() => { setOpen(false); setError(null); }}>
              {t("Keep the order", "Garder la commande")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
