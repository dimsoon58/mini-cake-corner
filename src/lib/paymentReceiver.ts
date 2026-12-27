// « Reçu par » (F52, 27.12.2026, Mel) : Mel, Eli ou directement sur le Revolut
// Bento. Sans aucune dépendance : utilisé par les formulaires de paiement et
// par le « Coffre Revolut ».
export type Receiver = "mel" | "eli" | "revolut";

export const RECEIVERS: { id: Receiver; en: string; fr: string }[] = [
  { id: "mel", en: "Mel", fr: "Mel" },
  { id: "eli", en: "Eli", fr: "Eli" },
  { id: "revolut", en: "Directly on Revolut", fr: "Directement sur Revolut" },
];

/**
 * « Reçu par » choisi en enregistrant un paiement : écrit dans la note du
 * paiement (« reçu par Mel »), que le Coffre Revolut relit.
 */
export function withReceiver(note: string, by: Receiver | "" | null | undefined): string {
  const n = note.trim();
  if (!by) return n;
  const tag = by === "revolut" ? "reçu directement sur Revolut" : `reçu par ${by === "mel" ? "Mel" : "Eli"}`;
  return n ? `${tag} - ${n}` : tag;
}
