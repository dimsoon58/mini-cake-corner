// Couleurs retirées du catalogue (10.12.2026, Mel) : plus proposées nulle
// part (site, kit, ateliers, admin), mais toujours reconnues pour afficher les
// commandes déjà passées (étiquettes, production, préparation des couleurs).
export const RETIRED_COLOUR_IDS: readonly string[] = ["forest-green", "midnight-blue", "plum"];
export const isRetiredColour = (id: string | null | undefined) => RETIRED_COLOUR_IDS.includes(String(id ?? "").trim().toLowerCase());
