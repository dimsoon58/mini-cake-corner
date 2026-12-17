import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Loader2, Search, UserCheck, X } from "lucide-react";
import { useLang } from "@/context/LanguageContext";
import { customersApi, fullName, type CustomerList, type CustomerRow } from "@/lib/customers";
import { recordDiff, sameContact, type ContactFields, type PickedCustomer } from "@/lib/customerPicker";
import { cn } from "@/lib/utils";

// Commande manuelle — « Rechercher un client existant » (09.12.2026, Mel).
// Recherche dans Clients (nom, e-mail, téléphone), choix d'une fiche
// (préremplit et rattache la commande à cette fiche), bandeau de la fiche
// choisie, case « Mettre aussi à jour la fiche client », et avertissement
// quand l'e-mail ou le téléphone tapé appartient déjà à une fiche.

const rowToPicked = (r: CustomerRow): PickedCustomer => ({
  id: r.id, firstName: r.firstName, lastName: r.lastName, email: r.email, phone: r.phone, company: r.company,
  hasAccount: r.hasAccount, ordersCount: r.ordersCount, lastOrderAt: r.lastOrderAt,
});

const fmtDate = (iso: string | null | undefined) => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString("fr-CH", { day: "2-digit", month: "2-digit", year: "numeric" });
};

function Summary({ c }: { c: PickedCustomer }) {
  const { t } = useLang();
  const last = fmtDate(c.lastOrderAt);
  return (
    <span className="min-w-0">
      <span className="font-bold">{fullName(c)}</span>
      {c.hasAccount && <span className="ml-2 px-1.5 py-0.5 text-[10px] uppercase tracking-wide bg-primary/10 text-primary">{t("account", "compte")}</span>}
      <span className="block text-xs text-muted-foreground break-words">
        {[c.email || t("no email", "sans e-mail"), c.phone || t("no phone", "sans téléphone")].join(" · ")}
        {c.ordersCount != null && (
          <> · {t(`${c.ordersCount} order(s)`, `${c.ordersCount} commande(s)`)}{last ? ` · ${t("last", "dernière")} ${last}` : ""}</>
        )}
      </span>
    </span>
  );
}

async function search(q: string, size = 8): Promise<CustomerRow[]> {
  const r = await customersApi<CustomerList>({ action: "list", search: q, sort: "last_order", desc: true, page: 1, size });
  return r?.rows ?? [];
}

export function CustomerPicker({ record, form, updateRecord, onSelect, onDetach, onUpdateRecord, savedOrder = false }: {
  record: PickedCustomer | null;
  /** Commande déjà enregistrée : « Détacher » devient « Changer de fiche » (elle reste rattachée tant qu'on n'en choisit pas une autre). */
  savedOrder?: boolean;
  form: ContactFields;
  updateRecord: boolean;
  onSelect: (c: PickedCustomer) => void;
  onDetach: () => void;
  onUpdateRecord: (v: boolean) => void;
}) {
  const { t } = useLang();
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<CustomerRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [others, setOthers] = useState<{ c: PickedCustomer; on: ("email" | "phone")[] }[]>([]);

  // Recherche (300 ms après la dernière frappe, 2 caractères minimum).
  useEffect(() => {
    const s = q.trim();
    if (s.length < 2) { setRows(null); setErr(null); return; }
    let stop = false;
    const h = setTimeout(async () => {
      setBusy(true);
      try { const r = await search(s); if (!stop) { setRows(r); setErr(null); } }
      catch (e) { if (!stop) setErr(e instanceof Error ? e.message : String(e)); }
      finally { if (!stop) setBusy(false); }
    }, 300);
    return () => { stop = true; clearTimeout(h); };
  }, [q]);

  // E-mail ou téléphone tapé déjà présent sur une AUTRE fiche : on le signale.
  const email = form.email.trim();
  const phoneDigits = form.phone.replace(/[^0-9]/g, "");
  useEffect(() => {
    const probes = [/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null, phoneDigits.length >= 9 ? phoneDigits : null].filter(Boolean) as string[];
    if (!probes.length) { setOthers([]); return; }
    let stop = false;
    const h = setTimeout(async () => {
      try {
        const found = new Map<string, PickedCustomer>();
        for (const p of probes) for (const r of await search(p, 5)) found.set(r.id, rowToPicked(r));
        const list = [...found.values()]
          .filter((c) => c.id !== record?.id)
          .map((c) => ({ c, on: sameContact({ email, phone: form.phone }, c) }))
          .filter((x) => x.on.length > 0);
        if (!stop) setOthers(list);
      } catch { if (!stop) setOthers([]); }
    }, 500);
    return () => { stop = true; clearTimeout(h); };
  }, [email, phoneDigits, form.phone, record?.id]);

  const pick = (c: PickedCustomer) => { onSelect(c); setQ(""); setRows(null); };

  if (record) {
    const diff = recordDiff(form, record);
    return (
      <div className="mx-4 mt-4 space-y-2" data-testid="customer-record">
        <div className="flex items-start gap-3 border border-emerald-300 bg-emerald-50 p-3 text-sm">
          <UserCheck className="w-4 h-4 mt-0.5 shrink-0 text-emerald-700" />
          <div className="flex-1 min-w-0">
            <span className="block text-[11px] uppercase tracking-wide text-emerald-800">{t("Customer record", "Fiche client")}</span>
            <Summary c={record} />
          </div>
          <Link to={`/admin/customers/${record.id}`} target="_blank" className="text-xs underline shrink-0">{t("Open", "Ouvrir")}</Link>
          <button type="button" onClick={onDetach} className="text-xs underline shrink-0 inline-flex items-center gap-1" data-testid="customer-detach">
            <X className="w-3 h-3" /> {savedOrder ? t("Change record", "Changer de fiche") : t("Detach", "Détacher")}
          </button>
        </div>
        <p className="text-xs text-muted-foreground">
          {t("Edit the fields below for THIS order only. Empty fields of the record are completed automatically.",
            "Modifiez les champs ci-dessous pour CETTE commande seulement. Les cases vides de la fiche sont complétées automatiquement.")}
        </p>
        {diff.update.length > 0 && (
          <label className="flex items-start gap-2 border border-border p-3 text-sm" data-testid="customer-update-record">
            <input type="checkbox" className="mt-0.5" checked={updateRecord} onChange={(e) => onUpdateRecord(e.target.checked)} />
            <span>
              <b>{t("Also update the customer record", "Mettre aussi à jour la fiche client")}</b>
              <span className="block text-xs text-muted-foreground">
                {diff.update.map((k) => {
                  const lab = { first_name: t("first name", "prénom"), last_name: t("last name", "nom"), phone: t("phone", "téléphone") }[k];
                  const before = k === "first_name" ? record.firstName : k === "last_name" ? record.lastName : record.phone;
                  return `${lab} : ${before} → ${form[k].trim()}`;
                }).join(" · ")}
              </span>
            </span>
          </label>
        )}
        {diff.emailDiffers && (
          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-300 px-3 py-2">
            {t(`This order will use ${email}. The record keeps ${record.email}: to change it, Customers › « Change the email address ».`,
              `Cette commande utilisera ${email}. La fiche garde ${record.email} : pour la changer, Clients › « Modifier l'adresse email ».`)}
          </p>
        )}
        {others.length > 0 && <OthersWarning others={others} onUse={pick} />}
      </div>
    );
  }

  return (
    <div className="mx-4 mt-4 space-y-2" data-testid="customer-search">
      <label className="block text-xs font-bold uppercase tracking-[0.08em] text-foreground">{t("Existing customer", "Client existant")}</label>
      <div className="relative">
        <Search className="w-4 h-4 absolute left-2 top-2 text-muted-foreground" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("Search by name, email or phone", "Rechercher par nom, e-mail ou téléphone")}
          aria-label={t("Search an existing customer", "Rechercher un client existant")}
          className="w-full border border-input bg-background pl-8 pr-8 py-1.5 text-sm rounded-none"
        />
        {busy && <Loader2 className="w-4 h-4 absolute right-2 top-2 animate-spin text-muted-foreground" />}
      </div>
      {err && <p className="text-xs text-destructive">{err}</p>}
      {rows && (
        rows.length === 0
          ? <p className="text-xs text-muted-foreground">{t("No record found: fill in the fields below, a new record will be created.", "Aucune fiche trouvée : remplissez les champs ci-dessous, une nouvelle fiche sera créée.")}</p>
          : (
            <ul className="border border-border divide-y divide-border max-h-72 overflow-y-auto" data-testid="customer-results">
              {rows.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => pick(rowToPicked(r))} className="w-full text-left px-3 py-2 text-sm hover:bg-secondary/40 flex">
                    <Summary c={rowToPicked(r)} />
                  </button>
                </li>
              ))}
            </ul>
          )
      )}
      {!rows && (
        <p className="text-xs text-muted-foreground">
          {savedOrder
            ? t("The order stays linked to its current record until you choose another one.",
              "La commande reste rattachée à sa fiche actuelle tant que vous n'en choisissez pas une autre.")
            : t("Optional. Choosing a record fills in the fields and links the order to it, even without an email.",
              "Facultatif. Choisir une fiche remplit les champs et y rattache la commande, même sans e-mail.")}
        </p>
      )}
      {others.length > 0 && <OthersWarning others={others} onUse={pick} />}
    </div>
  );
}

function OthersWarning({ others, onUse }: { others: { c: PickedCustomer; on: ("email" | "phone")[] }[]; onUse: (c: PickedCustomer) => void }) {
  const { t } = useLang();
  return (
    <div className="border border-amber-300 bg-amber-50 p-3 text-sm space-y-2" data-testid="customer-others">
      <p className="flex items-start gap-2 text-amber-900">
        <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
        {t("This email or phone already belongs to a customer record:", "Cet e-mail ou ce téléphone appartient déjà à une fiche client :")}
      </p>
      {others.map(({ c, on }) => (
        <div key={c.id} className={cn("flex items-center gap-2")}>
          <div className="flex-1 min-w-0">
            <Summary c={c} />
            <span className="block text-[11px] text-amber-800">{t("same", "même")} {on.map((k) => (k === "email" ? t("email", "e-mail") : t("phone", "téléphone"))).join(" + ")}</span>
          </div>
          <button type="button" onClick={() => onUse(c)} className="text-xs underline shrink-0">{t("Use this record", "Utiliser cette fiche")}</button>
        </div>
      ))}
    </div>
  );
}
