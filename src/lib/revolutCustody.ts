// « Coffre Revolut » (F52, 27.12.2026, Mel) : qui a reçu chaque paiement à la
// main, et s'il a été mis sur le Revolut Bento. Suivi seulement : aucun total
// de la Compta n'en dépend.
import { comptaApi } from "@/lib/compta";
import type { Receiver } from "@/lib/paymentReceiver";

export interface CustodyRow {
  source: "payment" | "order" | "edit" | "gift"; id: string;
  orderId: string | null; orderNumber: string | null; customer: string | null; cakeDate: string | null;
  amount: number; method: string; paidOn: string | null; paymentNote: string | null; orderStatus: string | null;
  receivedBy: Receiver | null; guessed: boolean; onRevolut: boolean; revolutOn: string | null;
  note: string | null; updatedAt: string | null; updatedBy: string | null;
}
export type CustodyFilter = "eli" | "mel" | "unknown" | "postfinance";

const api = <T = unknown>(body: Record<string, unknown>) => comptaApi<T>(body, "revolut-custody");
const set = (r: CustodyRow, patch: Record<string, unknown>) => api({ action: "set", source: r.source, id: r.id, ...patch });
export const custodyOverview = () => api<CustodyRow[]>({ action: "overview" });
export const custodyReceiver = (r: CustodyRow, value: Receiver | null) => set(r, { what: "receiver", value });
export const custodyRevolut = (r: CustodyRow, value: boolean, on?: string) => set(r, { what: "revolut", value, on });
export const custodyNote = (r: CustodyRow, value: string) => set(r, { what: "note", value });

/** Lignes d'une liste. « Directement sur Revolut » n'est jamais à mettre : rangé avec « ? » côté « au coffre ».
 *  « PostFinance Bento » a sa propre liste : rien à mettre. */
export const rowsOf = (rows: CustodyRow[], f: CustodyFilter, done: boolean) =>
  f === "postfinance" ? (done ? rows.filter((r) => r.receivedBy === f) : [])
  : rows.filter((r) => r.receivedBy !== "postfinance" && r.onRevolut === done && (f === "unknown" ? r.receivedBy === null || r.receivedBy === "revolut" : r.receivedBy === f));
export const sumOf = (rows: CustodyRow[]) => Math.round(rows.reduce((s, r) => s + Number(r.amount) * 100, 0)) / 100;
