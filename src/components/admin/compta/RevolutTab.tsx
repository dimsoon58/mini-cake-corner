import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { frDate, money } from "@/lib/compta";
import {
  custodyNote, custodyOverview, custodyReceiver, custodyRevolut, rowsOf, sumOf,
  type CustodyFilter, type CustodyRow,
} from "@/lib/revolutCustody";
import { RECEIVERS, type Receiver } from "@/lib/paymentReceiver";
import { PAYMENT_METHODS } from "@/lib/manualOrders";
import { cn } from "@/lib/utils";

// Compta > « Coffre Revolut » (F52, 27.12.2026, Mel) : l'argent reçu à la main
// par Mel ou Eli, et ce qui reste à mettre sur le Revolut Bento. On coche une
// ligne quand c'est fait ; tout se corrige. Aucun virement n'est déclenché et
// aucun total de la Compta ne change.

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich" }).format(new Date());
const FILTERS: { key: CustodyFilter; label: string }[] = [
  { key: "eli", label: "Eli" }, { key: "mel", label: "Mel" }, { key: "unknown", label: "Reçu par qui ?" },
  { key: "postfinance", label: "PostFinance Bento" },
];
const methodLabel = (m: string) => PAYMENT_METHODS.find((x) => x.id === m)?.fr ?? m;
const keyOf = (r: CustodyRow) => `${r.source}:${r.id}`;
const small = "border border-input bg-background px-1.5 py-1 text-xs rounded-none";

export default function RevolutTab() {
  const [rows, setRows] = useState<CustodyRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<CustodyFilter>("eli");
  const [done, setDone] = useState(false);
  const [on, setOn] = useState(today);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setRows(await custodyOverview()); setError(null); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const act = async (r: CustodyRow, fn: () => Promise<unknown>) => {
    setBusy(keyOf(r));
    try { await fn(); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(null); }
  };

  if (!rows) return error
    ? <p className="border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="alert">{error}</p>
    : <div className="py-8 text-center"><Loader2 className="w-6 h-6 animate-spin mx-auto text-muted-foreground" /></div>;

  const pf = filter === "postfinance";
  const todo = rowsOf(rows, filter, false), ok = rowsOf(rows, filter, true);
  const list = done || pf ? ok : todo;
  const badDate = !/^\d{4}-\d{2}-\d{2}$/.test(on) || on > today();
  return (
    <section className="space-y-4" data-testid="revolut-tab">
      <p className="text-sm text-muted-foreground">
        Argent reçu à la main (TWINT, cash, virement). Cochez une ligne quand l'argent est sur le Revolut Bento. Les paiements par carte ou par lien n'apparaissent pas ici.
      </p>
      {error && <p className="border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="alert">{error}</p>}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {FILTERS.map((f) => {
          const direct = f.key === "postfinance", left = rowsOf(rows, f.key, direct);
          return (
            <button key={f.key} type="button" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)} data-testid={`custody-${f.key}`}
              className={cn("border px-3 py-2 text-left min-w-0", filter === f.key ? "border-primary bg-primary/5" : "border-border/60")}>
              <span className="block text-sm font-semibold">{f.label}</span>
              <span className={cn("block text-base sm:text-lg font-bold tabular-nums", !direct && left.length > 0 && "text-amber-700")}>{money(sumOf(left))}</span>
              <span className="block text-[11px] text-muted-foreground">{direct ? "rien à mettre" : "reste à mettre"} · {left.length}</span>
            </button>
          );
        })}
      </div>

      {pf ? <p className="text-sm text-muted-foreground">Reçu directement sur le compte PostFinance de Bento : rien à mettre au coffre.</p> : <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <div className="flex" role="group" aria-label="Liste">
          <button type="button" aria-pressed={!done} onClick={() => setDone(false)} className={cn("border px-3 py-1.5", !done ? "border-primary bg-primary text-primary-foreground" : "border-border")}>Reste à mettre ({todo.length})</button>
          <button type="button" aria-pressed={done} onClick={() => setDone(true)} className={cn("border border-l-0 px-3 py-1.5", done ? "border-primary bg-primary text-primary-foreground" : "border-border")}>Au coffre ({ok.length} · {money(sumOf(ok))})</button>
        </div>
        {!done && (
          <label className="flex items-center gap-2">Mis au coffre le
            <input type="date" value={on} max={today()} onChange={(e) => setOn(e.target.value)} className={cn(small, badDate && "border-red-500")} />
          </label>
        )}
      </div>}
      {!pf && !done && badDate && <p className="text-xs text-red-700" role="alert">Choisissez une date, aujourd'hui au plus tard.</p>}

      {list.length === 0 ? (
        <p className="border border-border/60 px-3 py-6 text-center text-sm text-muted-foreground">{pf ? "Aucun paiement dans cette liste." : done ? "Rien au coffre dans cette liste." : "Rien à mettre au coffre dans cette liste."}</p>
      ) : (
        <ul className="border border-border/60 divide-y divide-border/60" data-testid="custody-list">
          {list.map((r) => {
            const wait = busy === keyOf(r);
            const name = r.customer || r.orderNumber || "Sans nom";
            return (
              <li key={keyOf(r)} className="flex items-start gap-3 px-3 py-2.5 text-sm">
                {wait ? <Loader2 className="w-5 h-5 mt-0.5 animate-spin text-muted-foreground shrink-0" /> : !pf && (
                  <input type="checkbox" checked={r.onRevolut} disabled={busy !== null || r.receivedBy === "revolut" || (!r.onRevolut && badDate)}
                    onChange={() => act(r, () => custodyRevolut(r, !r.onRevolut, on))}
                    className="w-5 h-5 mt-0.5 shrink-0 accent-primary" aria-label={`${name}, ${money(Number(r.amount))} : au coffre`} />
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-medium break-words">
                    {r.orderId ? <Link to={`/admin/order/${r.orderId}`} className="hover:underline">{name}</Link> : name}
                    {r.orderStatus === "refunded" && <span className="ml-2 text-xs text-red-700">commande remboursée</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {[r.cakeDate && `gâteau du ${frDate(r.cakeDate)}`, methodLabel(r.method), r.source === "edit" && "supplément", r.source === "gift" && "bon cadeau", r.paidOn && `payé le ${frDate(r.paidOn)}`, r.orderNumber].filter(Boolean).join(" · ")}
                  </p>
                  {r.paymentNote && <p className="text-xs text-muted-foreground">« {r.paymentNote} »</p>}
                  {r.onRevolut && <p className="text-xs text-emerald-800">Au coffre{r.revolutOn ? ` le ${frDate(r.revolutOn)}` : ", date inconnue"}</p>}
                  <div className="flex flex-wrap items-center gap-2">
                    <select value={r.receivedBy ?? ""} disabled={busy !== null} className={small} aria-label={`Reçu par (${name})`}
                      onChange={(e) => act(r, () => custodyReceiver(r, (e.target.value || null) as Receiver | null))}>
                      <option value="" disabled>Reçu par…</option>
                      {RECEIVERS.map((x) => <option key={x.id} value={x.id}>{x.id === "revolut" ? x.fr : x.id === "postfinance" ? `Reçu sur ${x.fr}` : `Reçu par ${x.fr}`}</option>)}
                    </select>
                    <input key={r.note ?? ""} defaultValue={r.note ?? ""} placeholder="Remarque" maxLength={500} disabled={busy !== null} aria-label={`Remarque (${name})`}
                      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                      onBlur={(e) => { const v = e.target.value.trim(); if (v !== (r.note ?? "")) void act(r, () => custodyNote(r, v)); }}
                      className={cn(small, "flex-1 min-w-[8rem]")} />
                  </div>
                </div>
                <span className="font-semibold tabular-nums whitespace-nowrap">{money(Number(r.amount))}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
