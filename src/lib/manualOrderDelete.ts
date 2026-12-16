// « Supprimer la commande » (15.12.2026) — règles d'affichage partagées par
// la fiche commande et les tests. Le serveur (SQL manual_order_soft_delete)
// refait toutes les vérifications.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Order = Record<string, any>;

/** Un vrai paiement a été reçu (payée, acompte ou montant encaissé), hors commande offerte à CHF 0. */
export function orderHasRealPayment(o: Order): boolean {
  const paidAmount = Number(o.paid_amount ?? 0) || 0;
  const total = Number(o.total_amount ?? 0) || 0;
  if (paidAmount > 0) return true;
  return o.payment_status === "paid" && total > 0;
}

/** Peut-on proposer « Supprimer » ? Commande de l'Admin, pas déjà supprimée. */
export function canDeleteOrder(o: Order, employee: boolean): boolean {
  return !employee && o.created_via === "admin" && !o.deleted_at;
}

/** Message d'erreur en français / anglais selon la raison renvoyée par le serveur. */
export function deleteOrderErrorText(d: { error?: string; reason?: string } | null | undefined, t: (en: string, fr: string) => string): string {
  switch (d?.reason) {
    case "paid_needs_confirmation": return t("This order has a payment: tick the box to confirm.", "Cette commande a un paiement : cochez la case pour confirmer.");
    case "gift_card_or_reward": return t("Paid partly with a gift card or cashback: use « Cancel the order » instead.", "Payée en partie avec une carte cadeau ou la cagnotte : utilisez « Annuler la commande ».");
    case "not_manual": return t("Only orders created in the Admin can be deleted.", "Seules les commandes créées dans l'Admin se suppriment.");
    case "not_found": return t("Order not found.", "Commande introuvable.");
    default: return d?.error === "Invalid PIN" ? t("Wrong PIN.", "Code PIN incorrect.") : t(`The order was not deleted${d?.error ? ` (${d.error})` : ""}.`, `La commande n'a pas été supprimée${d?.error ? ` (${d.error})` : ""}.`);
  }
}
