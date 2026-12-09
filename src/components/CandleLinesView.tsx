import type { CandleLine } from "@/lib/candleLines";

// Bougies d'un article, une ligne par variante : quantité en gras d'abord
// (« 2 × »), puis modèle, chiffre et couleur. Même texte que les e-mails,
// la facture et les étiquettes (src/lib/candleLines.ts).
export function CandleLinesView({ lines, className }: { lines: CandleLine[]; className?: string }) {
  if (!lines.length) return null;
  return (
    <ul className={className ?? "space-y-0.5"}>
      {lines.map((l, i) => (
        <li key={i} className="flex gap-1.5">
          {l.quantity != null && <span className="font-bold tabular-nums shrink-0 min-w-[2.25rem]">{l.quantity} ×</span>}
          <span>{l.label}</span>
        </li>
      ))}
    </ul>
  );
}
