import { useState } from "react";
import { Loader2, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { extractFunctionErrorBody } from "@/lib/functionErrors";

// Commande manuelle — modifier les coordonnées du client (01.12.2026, Mel),
// payée ou non. Prénom, nom, e-mail, téléphone, Instagram ; enregistré par
// manage-manual-order « update_customer » (rien d'autre ne change, aucun
// e-mail envoyé). La fiche client liée reçoit seulement ses cases vides.

type Fields = { first_name: string; last_name: string; email: string; phone: string; customer_instagram: string };
type OrderLike = { id: string; first_name?: string | null; last_name?: string | null; email?: string | null; phone?: string | null; customer_instagram?: string | null };

const valuesOf = (o: OrderLike): Fields => ({
  first_name: String(o.first_name ?? "").trim(),
  last_name: String(o.last_name ?? "").trim(),
  email: String(o.email ?? "").trim(),
  phone: String(o.phone ?? "").trim(),
  customer_instagram: String(o.customer_instagram ?? "").trim(),
});

const SERVER_ERRORS: Record<string, string> = {
  "A valid email is required": "L'adresse e-mail n'est pas valide.",
  "Give at least a name or a contact: name, phone, email or Instagram": "Indiquez au moins un nom ou un contact : nom, téléphone, e-mail ou Instagram.",
  "The Instagram handle is not valid": "Le pseudo Instagram n'est pas valide.",
  "The customer details were changed meanwhile: reload the page": "Les coordonnées ont été modifiées entre-temps : rechargez la page.",
  "This order is cancelled": "Cette commande est annulée.",
};

const FIELD_NAMES: Record<string, string> = { first_name: "prénom", last_name: "nom", email: "e-mail", phone: "téléphone" };

export function CustomerDetailsEditor({ order, onSaved }: { order: OrderLike; onSaved: (message: string) => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Fields>(() => valuesOf(order));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = () => { setForm(valuesOf(order)); setError(null); setOpen(true); };
  const set = (k: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = form.email.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError(SERVER_ERRORS["A valid email is required"]); return; }
    if (!Object.values(form).some((v) => v.trim())) { setError(SERVER_ERRORS["Give at least a name or a contact: name, phone, email or Instagram"]); return; }
    setBusy(true); setError(null);
    try {
      const { data, error: err } = await supabase.functions.invoke("manage-manual-order", {
        body: { action: "update_customer", orderId: order.id, customer: form, expected: valuesOf(order) },
      });
      if (err) {
        const body = await extractFunctionErrorBody(err);
        const msg = typeof body?.error === "string" ? body.error : "";
        setError(SERVER_ERRORS[msg] ?? (msg || "Enregistrement impossible. Réessayez."));
        return;
      }
      if (data?.unchanged) { setOpen(false); onSaved("Aucun changement."); return; }
      const filled: string[] = Array.isArray(data?.customerFilled) ? data.customerFilled : [];
      const skipped: { field: string }[] = Array.isArray(data?.customerSkipped) ? data.customerSkipped : [];
      const parts = ["Coordonnées du client enregistrées."];
      if (filled.length) parts.push(`Fiche client complétée : ${filled.map((f) => FIELD_NAMES[f] ?? f).join(", ")}.`);
      if (skipped.length) parts.push(`Pas copié sur la fiche client (déjà sur une autre fiche, à fusionner depuis Clients) : ${skipped.map((s) => FIELD_NAMES[s.field] ?? s.field).join(", ")}.`);
      setOpen(false);
      onSaved(parts.join(" "));
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <Button type="button" variant="outline" size="sm" className="rounded-none h-8 mt-2" onClick={start} data-testid="edit-customer">
        <Pencil className="w-3.5 h-3.5 mr-1" />Modifier les coordonnées
      </Button>
    );
  }
  return (
    <form onSubmit={save} className="mt-3 space-y-3 border-t border-border/60 pt-3" data-testid="customer-form">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label className="text-xs" htmlFor="cust-first">Prénom</Label>
          <Input id="cust-first" value={form.first_name} onChange={set("first_name")} maxLength={100} className="rounded-none" autoComplete="off" />
        </div>
        <div className="space-y-1">
          <Label className="text-xs" htmlFor="cust-last">Nom</Label>
          <Input id="cust-last" value={form.last_name} onChange={set("last_name")} maxLength={100} className="rounded-none" autoComplete="off" />
        </div>
        <div className="space-y-1">
          <Label className="text-xs" htmlFor="cust-email">E-mail</Label>
          <Input id="cust-email" type="email" value={form.email} onChange={set("email")} maxLength={254} className="rounded-none" autoComplete="off" />
        </div>
        <div className="space-y-1">
          <Label className="text-xs" htmlFor="cust-phone">Téléphone</Label>
          <Input id="cust-phone" type="tel" value={form.phone} onChange={set("phone")} maxLength={40} className="rounded-none" autoComplete="off" />
        </div>
        <div className="space-y-1">
          <Label className="text-xs" htmlFor="cust-ig">Instagram</Label>
          <Input id="cust-ig" value={form.customer_instagram} onChange={set("customer_instagram")} maxLength={60} placeholder="@pseudo" className="rounded-none" autoComplete="off" />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Change seulement cette commande (aucun e-mail envoyé). La fiche client reçoit les informations qui lui manquent, sans rien écraser.
      </p>
      {error && <p className="text-sm text-amber-900 border border-amber-300 bg-amber-50 px-3 py-2" role="alert">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" className="rounded-none" disabled={busy}>{busy && <Loader2 className="w-4 h-4 mr-1 animate-spin" />}Enregistrer</Button>
        <Button type="button" size="sm" variant="outline" className="rounded-none" onClick={() => setOpen(false)} disabled={busy}>Annuler</Button>
      </div>
    </form>
  );
}
