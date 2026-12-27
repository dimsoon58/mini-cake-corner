// « Reçu par » (F52, 27.12.2026, Mel) : Mel, Eli, directement sur le Revolut
// Bento ou sur le compte PostFinance Bento. Sans aucune dépendance : utilisé par les formulaires de paiement et
// par le « Coffre Revolut ».
export type Receiver = "mel" | "eli" | "revolut" | "postfinance";

export const RECEIVERS: { id: Receiver; en: string; fr: string }[] = [
  { id: "mel", en: "Mel", fr: "Mel" },
  { id: "eli", en: "Eli", fr: "Eli" },
  { id: "revolut", en: "Directly on Revolut", fr: "Directement sur Revolut" },
  { id: "postfinance", en: "Bento PostFinance account", fr: "PostFinance Bento" },
];

/**
 * « Reçu par » choisi en enregistrant un paiement : écrit dans la note du
 * paiement (« reçu par Mel »), que le Coffre Revolut relit.
 */
export function withReceiver(note: string, by: Receiver | "" | null | undefined): string {
  const n = note.trim();
  if (!by) return n;
  const tag = by === "revolut" ? "reçu directement sur Revolut" : by === "postfinance" ? "reçu sur PostFinance Bento" : `reçu par ${by === "mel" ? "Mel" : "Eli"}`;
  return n ? `${tag} - ${n}` : tag;
}
