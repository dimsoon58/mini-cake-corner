// Commande manuelle — fiche client choisie dans l'éditeur (09.12.2026, Mel).
// Règles pures, partagées par CustomerPicker et ses tests. Le serveur
// (manage-manual-order/customer-link.ts) applique les mêmes règles.

export interface PickedCustomer {
  id: string;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  company?: string | null;
  hasAccount?: boolean;
  ordersCount?: number;
  lastOrderAt?: string | null;
}

export interface ContactFields {
  first_name: string; last_name: string; phone: string; email: string; company: string;
}

/** Même règle que norm_phone en SQL (customers.phone_norm). */
export function normPhone(p: string | null | undefined): string | null {
  let s = String(p ?? "").replace(/[^0-9+]/g, "");
  if (s === "" || s === "+") return null;
  s = s.startsWith("+") ? "+" + s.slice(1).replace(/\+/g, "") : s.replace(/\+/g, "");
  if (s.startsWith("00")) s = "+" + s.slice(2);
  else if (s.startsWith("0") && s.length === 10) s = "+41" + s.slice(1);
  return s;
}

const v = (x: string | null | undefined) => String(x ?? "").trim();

/**
 * Sélection d'une fiche : ses coordonnées remplissent le formulaire. Une case
 * vide de la fiche garde ce qui était déjà tapé (compléter, jamais effacer).
 */
export function prefillFromRecord<T extends ContactFields>(form: T, c: PickedCustomer): T {
  return {
    ...form,
    first_name: v(c.firstName) || form.first_name,
    last_name: v(c.lastName) || form.last_name,
    phone: v(c.phone) || form.phone,
    email: v(c.email) || form.email,
    company: v(c.company) || form.company,
  };
}

export type RecordDiff = {
  /** Cases vides de la fiche que la commande complétera (toujours). */
  fill: ("first_name" | "last_name" | "phone" | "email")[];
  /** Différences que « Mettre aussi à jour la fiche » reporterait. */
  update: ("first_name" | "last_name" | "phone")[];
  /** E-mail différent de celui de la fiche : jamais changé ici. */
  emailDiffers: boolean;
};

/** Ce que la commande en cours changerait sur la fiche choisie. */
export function recordDiff(form: ContactFields, c: PickedCustomer): RecordDiff {
  const out: RecordDiff = { fill: [], update: [], emailDiffers: false };
  const pairs = [["first_name", c.firstName], ["last_name", c.lastName], ["phone", c.phone], ["email", c.email]] as const;
  for (const [k, rec] of pairs) {
    const next = v(form[k]);
    if (!next) continue;
    if (!v(rec)) { out.fill.push(k); continue; }
    if (k === "email") { out.emailDiffers = next.toLowerCase() !== v(rec).toLowerCase(); continue; }
    const same = k === "phone" ? normPhone(next) === normPhone(rec) : next === v(rec);
    if (!same) out.update.push(k);
  }
  return out;
}

/** Une autre fiche a-t-elle ce même e-mail ou ce même téléphone ? */
export function sameContact(form: Pick<ContactFields, "email" | "phone">, c: PickedCustomer): ("email" | "phone")[] {
  const out: ("email" | "phone")[] = [];
  if (v(form.email) && v(c.email) && v(form.email).toLowerCase() === v(c.email).toLowerCase()) out.push("email");
  const a = normPhone(form.phone);
  if (a && a === normPhone(c.phone)) out.push("phone");
  return out;
}
