import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { Copy, History, Loader2, Mail, Pencil, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { ReceivedBySelect } from "@/components/admin/ReceivedBySelect";
import { withReceiver, type Receiver } from "@/lib/paymentReceiver";
import { supabase } from "@/integrations/supabase/client";
import { useLang } from "@/context/LanguageContext";
import { useSessionPin } from "@/lib/adminSession";
import { formatChf, PAYMENT_METHODS } from "@/lib/manualOrders";

// F47 (17.11.2026) — Fiche commande : « Modifier la commande » (commande du
// site, ou manuelle déjà payée), historique des modifications, supplément
// encore à payer (lien à copier ou à envoyer, ou paiement reçu à la main).
// 09.12.2026 — supplément proposé au client : « en attente » (lien, renvoi,
// retrait) puis la réponse (payé, garde sa commande, expirée, retirée).

const field = "w-full border border-input bg-background px-2 py-1.5 text-sm rounded-none";

interface Edit {
  id: string; created_at: string; author_name: string | null; summary: string | null; note: string | null;
  old_total: number; new_total: number; price_change: number; settlement: "none" | "supplement" | "refund" | "kept";
  kept_amount: number; absorbed_amount: number; refund_amount: number;
  supplement_amount: number; supplement_status: "due" | "paid" | "replaced" | null; supplement_paid_at: string | null; supplement_method: string | null;
}
interface Proposal {
  id: string; state: "open" | "expired" | "applying" | "paid" | "kept" | "withdrawn" | "failed"; supplement_amount: number; new_total: number; deadline: string;
  summary: string | null; message: string | null; created_at: string; created_by_name: string | null;
  email_sent_at: string | null; email_sent_to: string | null; email_sent_count: number; answered_at: string | null; detail: string | null; url: string | null;
}
interface Data { edits: Edit[]; dueEditId: string | null; link: { url: string; emailSentAt: string | null; emailSentTo: string | null; emailSentCount: number } | null; proposal?: Proposal | null }

const dayCH = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : "—");

const zurichToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich" }).format(new Date());

export function OrderEditsPanel({ orderId, canEdit, reloadKey, onChanged }: { orderId: string; canEdit: boolean; reloadKey: number; onChanged: () => void }) {
  const { t } = useLang();
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState<"link" | "email" | "pay" | "proposal" | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [method, setMethod] = useState("twint");
  const [paidOn, setPaidOn] = useState(zurichToday());
  const [note, setNote] = useState("");
  const [receivedBy, setReceivedBy] = useState<Receiver | "">("");
  const [pin, setPin, pinBySession] = useSessionPin();

  useEffect(() => {
    // Silencieux si la fonction n'est pas encore déployée.
    supabase.functions.invoke("manage-manual-order", { body: { action: "edits", orderId } })
      .then(({ data: d, error }) => { if (!error && d?.data) setData(d.data as Data); })
      .catch(() => {});
  }, [orderId, reloadKey]);

  const call = async (action: string, extra: Record<string, unknown>) => {
    const { data: d, error } = await supabase.functions.invoke("manage-manual-order", { body: { action, orderId, editId: data?.dueEditId, pin, ...extra } });
    if (error || d?.error) {
      let p: { error?: string; reason?: string } | null = d ?? null;
      if (error) { try { p = await (error as { context?: Response }).context?.json(); } catch { /* ignore */ } }
      return { ok: false as const, error: p?.error === "Invalid PIN" ? t("Wrong PIN.", "Code PIN incorrect.") : p?.reason === "already_sent" ? t("Already sent.", "Déjà envoyé.") : (p?.error ?? t("Error", "Erreur")) };
    }
    return { ok: true as const, data: d.data };
  };

  const due = data?.edits.find((e) => e.id === data.dueEditId) ?? null;
  const edits = data?.edits ?? [];

  const copyLink = async () => {
    let url = data?.link?.url;
    if (!url) {
      setBusy("link");
      const r = await call("supplement_link", {});
      setBusy(null);
      if (!r.ok) { toast.error(r.error); return; }
      url = r.data.url;
      onChanged();
    }
    try { await navigator.clipboard.writeText(url!); toast.success(t("Link copied", "Lien copié")); } catch { toast.message(url!); }
  };
  const sendEmail = async () => {
    const count = data?.link?.emailSentCount ?? 0;
    if (count > 0 && !window.confirm(t("Send the link again by email?", "Renvoyer le lien par e-mail ?"))) return;
    setBusy("email");
    const r = await call("supplement_email", { resend: count > 0, expectedCount: count });
    setBusy(null);
    if (!r.ok) { toast.error(r.error); return; }
    setPin("");
    toast.success(t(`Email sent to ${r.data.to}`, `E-mail envoyé à ${r.data.to}`));
    onChanged();
  };
  const recordPaid = async () => {
    if (!pinBySession && !pin.trim()) { toast.error(t("Enter the admin PIN.", "Saisissez le code PIN administrateur.")); return; }
    setBusy("pay");
    const r = await call("supplement_record", { paymentMethod: method, paidOn, note: withReceiver(note, receivedBy) || null });
    setBusy(null);
    if (!r.ok) { toast.error(r.error); return; }
    setPin(""); setPayOpen(false); setNote(""); setReceivedBy("");
    toast.success(t("Supplement recorded as paid.", "Supplément enregistré comme payé."));
    onChanged();
  };

  // ── Supplément proposé au client ──────────────────────────────────────
  const proposal = data?.proposal ?? null;
  const copyProposalLink = async () => {
    if (!proposal?.url) return;
    try { await navigator.clipboard.writeText(proposal.url); toast.success(t("Link copied", "Lien copié")); } catch { toast.message(proposal.url); }
  };
  const resendProposal = async () => {
    if (!proposal) return;
    const count = Number(proposal.email_sent_count ?? 0);
    if (count > 0 && !window.confirm(t("Send the suggestion again by email?", "Renvoyer la proposition par e-mail ?"))) return;
    if (!pinBySession && !pin.trim()) { toast.error(t("Enter the admin PIN.", "Saisissez le code PIN administrateur.")); return; }
    setBusy("proposal");
    const r = await call("proposal_email", { proposalId: proposal.id, resend: count > 0, expectedCount: count });
    setBusy(null);
    if (!r.ok) { toast.error(r.error); return; }
    setPin("");
    toast.success(t(`Email sent to ${r.data.to}`, `E-mail envoyé à ${r.data.to}`));
    onChanged();
  };
  const withdrawProposal = async () => {
    if (!proposal || !window.confirm(t("Withdraw the suggestion? The customer's link stops working.", "Retirer la proposition ? Le lien du client ne marchera plus."))) return;
    setBusy("proposal");
    const r = await call("proposal_withdraw", { proposalId: proposal.id });
    setBusy(null);
    if (!r.ok) { toast.error(r.error); return; }
    toast.success(t("Suggestion withdrawn.", "Proposition retirée."));
    onChanged();
  };

  const settlementText = (e: Edit) => {
    if (e.settlement === "refund") return t(`refund CHF ${Number(e.refund_amount).toFixed(2)} (in « Refunds »)`, `remboursement CHF ${Number(e.refund_amount).toFixed(2)} (dans « Remboursements »)`);
    if (e.settlement === "kept") return t(`difference kept CHF ${Number(e.kept_amount).toFixed(2)}`, `différence gardée CHF ${Number(e.kept_amount).toFixed(2)}`);
    if (e.supplement_status === "due") return t(`supplement CHF ${Number(e.supplement_amount).toFixed(2)} to pay`, `supplément CHF ${Number(e.supplement_amount).toFixed(2)} à payer`);
    if (e.supplement_status === "paid") return t(`supplement CHF ${Number(e.supplement_amount).toFixed(2)} paid${e.supplement_method ? ` (${e.supplement_method})` : ""}`, `supplément CHF ${Number(e.supplement_amount).toFixed(2)} payé${e.supplement_method ? ` (${e.supplement_method})` : ""}`);
    if (e.supplement_status === "replaced") return t("supplement replaced by a later change", "supplément remplacé par une modification suivante");
    return Number(e.price_change) === 0 ? t("price unchanged", "prix inchangé") : "";
  };

  if (!canEdit && edits.length === 0 && !proposal) return null;
  return (
    <div className="border border-border/60 p-4 space-y-3" data-testid="order-edits">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <p className="text-xs font-semibold uppercase tracking-[0.105em] flex items-center gap-1.5"><History className="w-3.5 h-3.5" /> {t("Changes to the order", "Modifications de la commande")}</p>
        {canEdit && (
          <Button asChild size="sm" variant="outline" className="rounded-none">
            <Link to={`/admin/manual-orders/${orderId}/edit`}><Pencil className="w-4 h-4 mr-1" /> {t("Edit the order", "Modifier la commande")}</Link>
          </Button>
        )}
      </div>

      {due && (
        <div className="border border-amber-300 bg-amber-50 px-3 py-2 space-y-2 text-sm">
          <p className="font-semibold text-amber-900">{t(`Supplement to pay: ${formatChf(Number(due.supplement_amount))}`, `Supplément à payer : ${formatChf(Number(due.supplement_amount))}`)}</p>
          {data?.link?.emailSentAt && (
            <p className="text-xs text-amber-900">{t("Link emailed", "Lien envoyé")} {format(new Date(data.link.emailSentAt), "dd.MM.yyyy HH:mm")} → {data.link.emailSentTo}{data.link.emailSentCount > 1 ? ` (${data.link.emailSentCount}×)` : ""}</p>
          )}
          {!pinBySession && (
            <div className="max-w-[220px]">
              <label className="block text-xs mb-1" htmlFor="sup-pin">{t("Admin PIN", "Code PIN administrateur")}</label>
              <PasswordInput id="sup-pin" value={pin} onChange={(e) => setPin(e.target.value)} className={field} autoComplete="off" />
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" className="rounded-none" onClick={copyLink} disabled={!!busy}>
              {busy === "link" ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Copy className="w-4 h-4 mr-1" />} {t("Copy the payment link", "Copier le lien de paiement")}
            </Button>
            <Button size="sm" variant="outline" className="rounded-none" onClick={sendEmail} disabled={!!busy}>
              {busy === "email" ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Mail className="w-4 h-4 mr-1" />} {(data?.link?.emailSentCount ?? 0) > 0 ? t("Send the link again", "Renvoyer le lien") : t("Email the link", "Envoyer le lien par e-mail")}
            </Button>
            <Button size="sm" variant="outline" className="rounded-none" onClick={() => setPayOpen((v) => !v)} disabled={!!busy}>
              {t("Paid by hand (TWINT, cash…)", "Payé à la main (TWINT, cash…)")}
            </Button>
          </div>
          {payOpen && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <select value={method} onChange={(e) => setMethod(e.target.value)} className={field} aria-label={t("Payment method", "Moyen de paiement")}>
                {PAYMENT_METHODS.map((m) => <option key={m.id} value={m.id}>{t(m.en, m.fr)}</option>)}
              </select>
              <input type="date" value={paidOn} max={zurichToday()} onChange={(e) => setPaidOn(e.target.value)} className={field} aria-label={t("Payment date", "Date du paiement")} />
              <ReceivedBySelect value={receivedBy} onChange={setReceivedBy} className={field} />
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("Note (optional)", "Note (facultatif)")} className={field} />
              <Button size="sm" className="rounded-none sm:col-span-2 bg-primary hover:bg-primary/90 text-primary-foreground" onClick={recordPaid} disabled={!!busy}>
                {busy === "pay" && <Loader2 className="w-4 h-4 animate-spin mr-1" />} {t(`Record ${formatChf(Number(due.supplement_amount))} received`, `Enregistrer ${formatChf(Number(due.supplement_amount))} reçus`)}
              </Button>
            </div>
          )}
        </div>
      )}

      {proposal && (proposal.state === "open" || proposal.state === "applying") && (
        <div className="border border-amber-300 bg-amber-50 px-3 py-2 space-y-2 text-sm" data-testid="proposal-open">
          <p className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 text-[10px] uppercase tracking-wide bg-amber-200 text-amber-900">{t("Supplement suggested — waiting", "Supplément proposé — en attente")}</span>
            <b className="text-amber-900">{formatChf(Number(proposal.supplement_amount))}</b>
          </p>
          <p className="text-xs text-amber-900">
            {proposal.state === "applying"
              ? t("The customer is paying right now.", "Le client est en train de payer.")
              : t(`The order does not change until the customer pays. Answer possible until ${dayCH(proposal.deadline)}.`, `La commande ne change pas tant que le client n'a pas payé. Réponse possible jusqu'au ${dayCH(proposal.deadline)}.`)}
          </p>
          {(proposal.summary ?? "").split("\n").filter(Boolean).map((line) => <p key={line} className="text-xs">{line}</p>)}
          <p className="text-xs text-amber-900">
            {proposal.email_sent_at
              ? `${t("Emailed", "Envoyée")} ${format(new Date(proposal.email_sent_at), "dd.MM.yyyy HH:mm")} → ${proposal.email_sent_to}${proposal.email_sent_count > 1 ? ` (${proposal.email_sent_count}×)` : ""}`
              : t("Not emailed: copy the link for the customer.", "Pas envoyée par e-mail : copiez le lien pour le client.")}
          </p>
          {proposal.state === "open" && (
            <>
              {!pinBySession && (
                <div className="max-w-[220px]">
                  <label className="block text-xs mb-1" htmlFor="prop-pin">{t("Admin PIN (to send the email)", "Code PIN (pour envoyer l'e-mail)")}</label>
                  <PasswordInput id="prop-pin" value={pin} onChange={(e) => setPin(e.target.value)} className={field} autoComplete="off" />
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                {proposal.url && (
                  <Button size="sm" variant="outline" className="rounded-none" onClick={copyProposalLink} disabled={!!busy}>
                    <Copy className="w-4 h-4 mr-1" /> {t("Copy the customer's link", "Copier le lien du client")}
                  </Button>
                )}
                <Button size="sm" variant="outline" className="rounded-none" onClick={resendProposal} disabled={!!busy}>
                  {busy === "proposal" ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Mail className="w-4 h-4 mr-1" />} {proposal.email_sent_count > 0 ? t("Send again", "Renvoyer l'e-mail") : t("Send by email", "Envoyer par e-mail")}
                </Button>
                <Button size="sm" variant="outline" className="rounded-none" onClick={withdrawProposal} disabled={!!busy} data-testid="proposal-withdraw">
                  <Undo2 className="w-4 h-4 mr-1" /> {t("Withdraw", "Retirer la proposition")}
                </Button>
              </div>
            </>
          )}
        </div>
      )}
      {proposal && !(proposal.state === "open" || proposal.state === "applying") && (
        <p className={`text-xs border px-3 py-2 ${proposal.state === "paid" ? "border-emerald-300 bg-emerald-50 text-emerald-900" : proposal.state === "failed" ? "border-red-300 bg-red-50 text-red-900" : "border-border bg-secondary/30"}`} data-testid="proposal-answer">
          {t("Supplement suggested", "Supplément proposé")} {formatChf(Number(proposal.supplement_amount))} ({format(new Date(proposal.created_at), "dd.MM.yyyy")}) :{" "}
          {proposal.state === "paid" ? t(`paid by the customer${proposal.answered_at ? ` on ${format(new Date(proposal.answered_at), "dd.MM.yyyy HH:mm")}` : ""}, order updated.`, `payé par le client${proposal.answered_at ? ` le ${format(new Date(proposal.answered_at), "dd.MM.yyyy HH:mm")}` : ""}, commande mise à jour.`)
            : proposal.state === "kept" ? t(`the customer keeps the order${proposal.answered_at ? ` (${format(new Date(proposal.answered_at), "dd.MM.yyyy")})` : ""}: nothing changed.`, `le client garde sa commande${proposal.answered_at ? ` (${format(new Date(proposal.answered_at), "dd.MM.yyyy")})` : ""} : rien n'a changé.`)
            : proposal.state === "expired" ? t("no answer before the deadline: nothing changed.", "pas de réponse avant le délai : rien n'a changé.")
            : proposal.state === "withdrawn" ? t("withdrawn.", "retirée.")
            : t(`payment cancelled, the change could no longer apply (${proposal.detail ?? "—"}). Nothing was charged.`, `paiement annulé, la modification ne pouvait plus s'appliquer (${proposal.detail ?? "—"}). Rien n'a été débité.`)}
        </p>
      )}

      {edits.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t("No change yet.", "Aucune modification pour l'instant.")}</p>
      ) : (
        <ul className="space-y-2">
          {[...edits].reverse().map((e) => (
            <li key={e.id} className="border-l-2 border-border pl-3 text-xs space-y-0.5">
              <p className="text-muted-foreground">
                {format(new Date(e.created_at), "dd.MM.yyyy HH:mm")} · {e.author_name ?? "—"} · {formatChf(Number(e.old_total))} → <b className="text-foreground">{formatChf(Number(e.new_total))}</b>
                {settlementText(e) ? ` · ${settlementText(e)}` : ""}
              </p>
              {(e.summary ?? "").split("\n").filter(Boolean).map((line) => <p key={line}>{line}</p>)}
              {e.note && <p className="italic text-muted-foreground">« {e.note} »</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
