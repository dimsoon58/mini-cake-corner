// Bougies chiffres épuisées (03.12.2026, Mel) : stock à zéro pour ces
// chiffres. Refusés pour toute commande datée jusqu'à SOLD_OUT_UNTIL
// inclus ; une commande datée plus tard les garde. Mel dira quand le
// réassort arrive : vider SOLD_OUT_NUMBER_DIGITS (ici ET dans
// supabase/functions/_shared/number-candle-stock.ts, vérifié au paiement).

export const SOLD_OUT_NUMBER_DIGITS: string[] = ["1", "2"];
export const NUMBER_CANDLE_SOLD_OUT_UNTIL = "2027-01-03";

const isoDay = (d: string | Date | null | undefined): string | null => {
  if (!d) return null;
  if (d instanceof Date) {
    if (Number.isNaN(d.getTime())) return null;
    const p = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
  return String(d).slice(0, 10) || null;
};

/** Chiffre épuisé pour cette date ? Sans date choisie : épuisé (prudence). */
export const digitSoldOut = (digit: string, orderDate?: string | Date | null): boolean => {
  if (!SOLD_OUT_NUMBER_DIGITS.includes(String(digit))) return false;
  const day = isoDay(orderDate);
  return !day || day <= NUMBER_CANDLE_SOLD_OUT_UNTIL;
};

/** Chiffres épuisés présents dans des bougies (format du panier), pour cette date. */
export const soldOutDigitsIn = (
  candles: { id: string; digits?: string[] | null; digit?: string | null }[] | null | undefined,
  orderDate?: string | Date | null,
): string[] => {
  const used = (candles ?? []).filter((c) => c.id === "number-candle").flatMap((c) => (c.digits?.length ? c.digits : c.digit ? [c.digit] : []));
  return [...new Set(used.filter((d) => digitSoldOut(d, orderDate)))].sort();
};

/** Libellé du chiffre dans le menu. */
export const digitOptionLabel = (digit: string, orderDate: string | Date | null | undefined, lang: "en" | "fr") =>
  digitSoldOut(digit, orderDate) ? `${digit} · ${lang === "fr" ? "épuisé" : "sold out"}` : digit;

/** Phrase sous le choix des chiffres (null si rien d'épuisé). */
export const soldOutDigitsNotice = (lang: "en" | "fr"): string | null => {
  if (SOLD_OUT_NUMBER_DIGITS.length === 0) return null;
  const list = SOLD_OUT_NUMBER_DIGITS.join(lang === "fr" ? " et " : " and ");
  const until = NUMBER_CANDLE_SOLD_OUT_UNTIL.split("-").reverse().join(".");
  return lang === "fr"
    ? `Chiffres ${list} épuisés pour les commandes jusqu'au ${until}.`
    : `Digits ${list} sold out for orders until ${until}.`;
};
