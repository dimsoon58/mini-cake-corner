import { useLang } from "@/context/LanguageContext";
import { RECEIVERS, type Receiver } from "@/lib/paymentReceiver";

// « Reçu par » (Mel, Eli, directement sur Revolut, PostFinance Bento) à l'enregistrement d'un paiement.
export function ReceivedBySelect({ value, onChange, className }: { value: Receiver | ""; onChange: (v: Receiver | "") => void; className?: string }) {
  const { t } = useLang();
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as Receiver | "")} className={className} aria-label={t("Received by", "Reçu par")} data-testid="received-by">
      <option value="">{t("Received by…", "Reçu par…")}</option>
      {RECEIVERS.map((r) => <option key={r.id} value={r.id}>{t(r.en, r.fr)}</option>)}
    </select>
  );
}
