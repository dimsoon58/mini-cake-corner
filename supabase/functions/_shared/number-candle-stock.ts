// Bougies chiffres épuisées (03.12.2026, Mel) — même liste que le site
// (src/lib/numberCandleStock.ts) : refusées au paiement pour une commande
// datée jusqu'à NUMBER_CANDLE_SOLD_OUT_UNTIL inclus. Vider la liste au réassort.

export const SOLD_OUT_NUMBER_DIGITS: string[] = ["1", "2"];
export const NUMBER_CANDLE_SOLD_OUT_UNTIL = "2027-01-03";

/** Chiffres épuisés utilisés par ces bougies pour cette date (YYYY-MM-DD). */
export function soldOutNumberDigits(candles: unknown, date: string | null | undefined): string[] {
  if (!date || String(date).slice(0, 10) > NUMBER_CANDLE_SOLD_OUT_UNTIL) return [];
  const list = Array.isArray(candles) ? candles : [];
  const used = list
    .filter((c) => c && typeof c === "object" && (c as { id?: unknown }).id === "number-candle")
    .flatMap((c) => {
      const e = c as { digits?: unknown; digit?: unknown };
      return Array.isArray(e.digits) && e.digits.length ? e.digits.map(String) : e.digit ? [String(e.digit)] : [];
    });
  return [...new Set(used.filter((d) => SOLD_OUT_NUMBER_DIGITS.includes(d)))].sort();
}
