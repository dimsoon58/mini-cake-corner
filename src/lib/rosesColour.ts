// Design « Roses Please » : la couleur des roses est gardée dans
// decoration_color sous la forme « pink, roses-dark-red » (« border-… » =
// bordure du Heart Bomb). Elle est obligatoire (27.12.2026).
export const ROSES_STYLE = "roses-please";

const tokensOf = (raw: string | null | undefined): string[] => {
  const v = String(raw ?? "").trim();
  if (v.startsWith("[")) {
    try { return (JSON.parse(v) as unknown[]).map((x) => String(x).trim()).filter(Boolean); } catch { /* texte brut */ }
  }
  return v.split(",").map((s) => s.trim()).filter(Boolean);
};

/** Couleur des roses choisie (id), ou "" si aucune. */
export const rosesColourOf = (raw: string | null | undefined): string =>
  tokensOf(raw).find((x) => x.startsWith("roses-"))?.slice(6) ?? "";

/** Couleurs de décoration sans la couleur des roses ni celle de la bordure. */
export const plainDecorationOf = (raw: string | null | undefined): string[] =>
  tokensOf(raw).filter((x) => !/^(roses|border)-/.test(x));

/** Remplace la couleur des roses ("" = la retirer) sans toucher aux autres. */
export const withRosesColour = (raw: string | null | undefined, id: string): string =>
  [...tokensOf(raw).filter((x) => !x.startsWith("roses-")), ...(id ? [`roses-${id}`] : [])].join(", ");

/** Remplace la couleur de décoration sans effacer les roses ni la bordure. */
export const withPlainDecoration = (raw: string | null | undefined, ids: string[]): string =>
  [...ids, ...tokensOf(raw).filter((x) => /^(roses|border)-/.test(x))].join(", ");

export const missingRosesColour = (design: string | null | undefined, raw: string | null | undefined): boolean =>
  design === ROSES_STYLE && !rosesColourOf(raw);
