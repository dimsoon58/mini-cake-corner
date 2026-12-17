import { useState, useEffect, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Loader2, Lock, ClipboardList, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import AdminLayout from "@/components/admin/AdminLayout";
import { useLang } from "@/context/LanguageContext";
import { useAuth } from "@/context/AuthContext";
import { isAdminEmail } from "@/lib/adminAccess";
import { useStaffRole } from "@/lib/staff";
import { extractFunctionErrorMessage } from "@/lib/functionErrors";
import { useScrollMemory } from "@/hooks/useScrollMemory";

type OrderSummary = {
  id: string;
  order_number: string | null;
  order_source: string | null;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  total_amount: number | null;
  payment_status: string | null;
  order_validation: string | null;
  physical_validation: string | null;
  fulfillment_type: string | null;
  order_failure_reason: string | null;
  pickup_delivery_date: string | null;
  delivery_method: string | null;
  created_at: string;
  // Derived server-side from a real order_items row (product = 'workshop'),
  // never from fulfillment_type — that column isn't reliably set for a
  // manually-created order. See list-orders/index.ts.
  hasWorkshopItem: boolean;
};

// 2026-09-19: order_number's "ORDM-" prefix (vs "ORD-" for a real website
// order) is the PRIMARY, unambiguous signal for a manual order — the Make
// scenario "Bento — Commandes manuelles instantanées" (7425367) mints it at
// creation and it never changes. order_source is checked as a fallback only
// (that same Make scenario does send a real source value — "Instagram",
// "WhatsApp", "manual order", etc. — but relying on it alone would mean any
// future gap in that flow silently mislabels a manual order as a website
// one). A missing/null order_source AND a non-"ORDM-" order_number (an old
// order from before order_source existed) still correctly defaults to Site
// rather than mislabeling real website history as manual.
const isManualOrder = (o: Pick<OrderSummary, "order_source" | "order_number">): boolean =>
  !!o.order_number?.startsWith("ORDM-") || (!!o.order_source && o.order_source !== "website");

// Site / Manual / Workshop badge — independent of decisionBadge (approval
// status) below. Workshop takes priority (a workshop item can coexist with
// physical items on a mixed order, but the "what kind of order is this"
// badge only needs to say ONE thing).
const sourceBadge = (o: OrderSummary, t: (en: string, fr: string) => string): { label: string; className: string } => {
  if (o.hasWorkshopItem) return { label: t("Workshop", "Workshop"), className: "bg-purple-100 text-purple-800" };
  if (isManualOrder(o)) return { label: t("Manual", "Manuel"), className: "bg-blue-100 text-blue-800" };
  return { label: t("Website", "Site"), className: "bg-secondary text-secondary-foreground" };
};

// PAYÉE / PAIEMENT EN ATTENTE — kept entirely separate from decisionBadge
// (order-acceptance status) below, never conflated: an order can be
// approved with payment still pending, or paid while still awaiting an
// admin decision. Any value other than "pending"/"paid"/"cancelled" is
// shown as-is (uppercased) rather than guessed at.
const paymentBadge = (o: OrderSummary, t: (en: string, fr: string) => string): { label: string; className: string } => {
  // Commande manuelle offerte (09.12.2026) : confirmée à CHF 0, sans paiement.
  if (o.payment_status === "paid" && isManualOrder(o) && o.total_amount != null && Number(o.total_amount) === 0) return { label: t("Offered", "Offerte"), className: "bg-pink-100 text-pink-800" };
  if (o.payment_status === "paid") return { label: t("Paid", "Payée"), className: "bg-emerald-100 text-emerald-800" };
  if (o.payment_status === "pending") return { label: t("Payment pending", "Paiement en attente"), className: "bg-amber-100 text-amber-800" };
  if (o.payment_status === "cancelled") return { label: t("Payment cancelled", "Paiement annulé"), className: "bg-red-100 text-red-800" };
  // F23 : l'employée reçoit seulement « payé / non payé ».
  if (o.payment_status === "unpaid") return { label: t("Not paid", "Non payée"), className: "bg-amber-100 text-amber-800" };
  return { label: (o.payment_status ?? "—").toUpperCase(), className: "bg-secondary text-secondary-foreground" };
};

const formatDateTime = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

// pending/approved/rejected/cancelled -> the French/English label actually
// shown. Kept as its own lookup (not a raw .toUpperCase() of the DB value)
// so the badge can read ACCEPTÉE/REFUSÉE/ANNULÉE in French instead of the
// English DB value.
const DECISION_STATE_LABEL: Record<string, [string, string]> = {
  pending: ["PENDING", "EN ATTENTE"],
  approved: ["APPROVED", "ACCEPTÉE"],
  rejected: ["REJECTED", "REFUSÉE"],
  cancelled: ["CANCELLED", "ANNULÉE"],
};
const decisionStateLabel = (state: string, t: (en: string, fr: string) => string): string => {
  const pair = DECISION_STATE_LABEL[state];
  return pair ? t(pair[0], pair[1]) : state.toUpperCase();
};

// Same decision-state logic as AdminOrder.tsx (kept as its own copy — a
// summary row here doesn't have the full item list to derive isWorkshopOnly
// from, so it reads fulfillment_type/order_failure_reason directly instead).
const decisionBadge = (o: OrderSummary, t: (en: string, fr: string) => string): { label: string; className: string } => {
  const isCancelled = o.order_validation === "cancelled" || !!o.order_failure_reason;
  if (isCancelled) return { label: decisionStateLabel("cancelled", t), className: "bg-red-100 text-red-800" };
  const isWorkshopOnly = o.fulfillment_type === "workshop_only";
  // A manual order is considered accepted the moment it's created (there is
  // no separate Accept/Refuse review step for it) — its acceptance lives on
  // order_validation, exactly like a workshop_only order's. physical_validation
  // is only ever written by the decide_order_physical RPC (manage-order's
  // Accept/Refuse flow), which a manually-inserted order never goes through —
  // plenty of older manual orders sit at order_validation='approved' with
  // physical_validation still stuck at its column default 'pending', which
  // would otherwise show as an incorrect, permanently-pending badge.
  const state = ((isWorkshopOnly || isManualOrder(o)) ? o.order_validation : o.physical_validation) ?? "pending";
  const className =
    state === "approved" ? "bg-emerald-100 text-emerald-800" :
    state === "pending" ? "bg-amber-100 text-amber-800" :
    "bg-red-100 text-red-800";
  const prefix = o.fulfillment_type === "mixed" ? "WS+CAKE · " : isWorkshopOnly ? "WORKSHOP · " : "";
  return { label: `${prefix}${decisionStateLabel(state, t)}`, className };
};

const AdminOrders = () => {
  const { t } = useLang();
  const { user, loading: authLoading } = useAuth();
  // F23 : l'employée consulte la liste sans montants (le serveur ne les envoie pas).
  const staff = useStaffRole();
  const employee = staff.isEmployee;
  const isAdmin = isAdminEmail(user?.email) || staff.can("orders.view");

  const [orders, setOrders] = useState<OrderSummary[]>([]);
  // Page and search kept in the URL (?page=&q=), so « Retour » from an order
  // comes back to the same results.
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(0, Number(searchParams.get("page")) || 0);
  const search = searchParams.get("q") ?? "";
  // 15.12.2026 : « Afficher les supprimées » (?deleted=1) — commandes supprimées seulement.
  const showDeleted = searchParams.get("deleted") === "1";
  const toggleDeleted = () => {
    const p = new URLSearchParams(searchParams);
    if (showDeleted) p.delete("deleted"); else p.set("deleted", "1");
    p.delete("page");
    setSearchParams(p, { replace: true });
  };
  const setListState = (next: { page?: number; search?: string }) => {
    const p = new URLSearchParams(searchParams);
    const nextPage = next.page ?? page;
    const nextSearch = next.search ?? search;
    if (nextPage > 0) p.set("page", String(nextPage)); else p.delete("page");
    if (nextSearch) p.set("q", nextSearch); else p.delete("q");
    setSearchParams(p, { replace: true });
  };
  const setPage = (update: (p: number) => number) => setListState({ page: update(page) });
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState(search);
  useScrollMemory("orders", !loading && orders.length > 0);

  useEffect(() => {
    document.title = "Admin – Orders – Bento Cake Studio";
    return () => { document.title = "Bento Cake Studio Geneva"; };
  }, []);

  useEffect(() => {
    if (authLoading || staff.loading || !isAdmin) { setLoading(authLoading || staff.loading); return; }
    let cancelled = false;
    const fetchOrders = async () => {
      setLoading(true);
      setLoadError(null);
      const { data, error } = await supabase.functions.invoke("list-orders", { body: { page, search, showDeleted } });
      if (cancelled) return;
      if (error) {
        const reason = await extractFunctionErrorMessage(error, "");
        console.error("list-orders failed:", reason || error);
        setLoadError(
          reason === "Admin sign-in required"
            ? t("Your admin session could not be verified. Please sign out and sign in again.", "Votre session administrateur n'a pas pu être vérifiée. Merci de vous déconnecter puis de vous reconnecter.")
            : t("Could not load orders. Please try again.", "Impossible de charger les commandes. Merci de réessayer.")
        );
      } else if (data?.error) {
        console.error("list-orders failed:", data.error);
        setLoadError(t("Could not load orders. Please try again.", "Impossible de charger les commandes. Merci de réessayer."));
      } else {
        setOrders(data.orders ?? []);
        setHasMore(!!data.hasMore);
      }
      setLoading(false);
    };
    fetchOrders();
    return () => { cancelled = true; };
  }, [page, search, showDeleted, authLoading, isAdmin, t, staff.loading]);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setListState({ page: 0, search: searchInput.trim() });
  };

  const handleSearchClear = () => {
    setSearchInput("");
    setListState({ page: 0, search: "" });
  };

  if (authLoading || staff.loading) {
    return (
      <AdminLayout>
        <main className="container mx-auto px-4 py-16 text-center">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-muted-foreground" />
        </main>
      </AdminLayout>
    );
  }

  if (!user) {
    return (
      <AdminLayout>
        <main className="max-w-md mx-auto px-6 py-24 text-center">
          <Lock className="w-8 h-8 mx-auto text-muted-foreground mb-4" />
          <h1 className="font-sans uppercase tracking-[0.105em] text-2xl text-foreground mb-4">
            {t("Admin sign-in required", "Connexion administrateur requise")}
          </h1>
          <p className="text-sm text-foreground/75 leading-relaxed mb-6">
            {t(
              "This page is restricted to Bento Cake Studio administrators. Please sign in to continue.",
              "Cette page est réservée aux administrateurs de Bento Cake Studio. Merci de vous connecter pour continuer."
            )}
          </p>
          <Button
            asChild
            className="rounded-none bg-primary hover:bg-primary/90 text-primary-foreground uppercase tracking-[0.105em] text-[13px] font-medium"
          >
            <Link to={`/login?redirect=${encodeURIComponent(`${window.location.pathname}${window.location.search}`)}`}>
              {t("Sign in", "Se connecter")}
            </Link>
          </Button>
        </main>
      </AdminLayout>
    );
  }

  if (!isAdmin) {
    return (
      <AdminLayout>
        <main className="max-w-md mx-auto px-6 py-24 text-center">
          <Lock className="w-8 h-8 mx-auto text-muted-foreground mb-4" />
          <h1 className="font-sans uppercase tracking-[0.105em] text-2xl text-foreground mb-4">
            {t("Access denied", "Accès refusé")}
          </h1>
          <p className="text-sm text-foreground/75 leading-relaxed">
            {t("Your account does not have access to this page.", "Votre compte n'a pas accès à cette page.")}
          </p>
        </main>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <main className="container mx-auto px-4 py-8 max-w-4xl">
        <h1 className="font-sans uppercase tracking-[0.105em] text-2xl md:text-3xl text-foreground mb-8 text-center font-semibold flex items-center justify-center gap-3">
          <ClipboardList className="w-6 h-6 text-primary" strokeWidth={1.5} />
          {t("All Orders", "Toutes les commandes")}
        </h1>

        <form onSubmit={handleSearchSubmit} className="flex gap-2 max-w-md mx-auto mb-6">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={employee
                ? t("Search by order number (ORD-... / ORDM-...)", "Rechercher par numéro de commande (ORD-... / ORDM-...)")
                : t("Order number, PAY-... reference or transaction number", "N° de commande, référence PAY-... ou n° de transaction")}
              className="rounded-none pl-9"
            />
          </div>
          <Button
            type="submit"
            variant="outline"
            className="rounded-none border-primary text-primary hover:bg-primary/5 uppercase tracking-[0.105em] text-[12px] font-medium shrink-0"
          >
            {t("Search", "Rechercher")}
          </Button>
          {search && (
            <Button type="button" variant="ghost" onClick={handleSearchClear} className="shrink-0" aria-label={t("Clear search", "Effacer la recherche")}>
              <X className="w-4 h-4" />
            </Button>
          )}
        </form>

        {!employee && (
          <div className="max-w-md mx-auto -mt-4 mb-4 text-right">
            <button type="button" onClick={toggleDeleted} className="text-xs text-muted-foreground hover:text-foreground underline" data-testid="toggle-deleted">
              {showDeleted ? t("Back to the orders", "Retour aux commandes") : t("Show deleted orders", "Afficher les supprimées")}
            </button>
          </div>
        )}
        {showDeleted && (
          <p className="text-sm text-center text-destructive mb-4">{t("Deleted orders only (kept in the database, hidden everywhere else).", "Commandes supprimées seulement (gardées en base, cachées partout ailleurs).")}</p>
        )}

        {/* No grand total shown — computing it would need the same
            expensive COUNT(*) that was just removed for speed. Just the
            page number, which costs nothing extra. */}
        {orders.length > 0 && (
          <p className="text-xs text-muted-foreground text-right mb-2">{t("Page", "Page")} {page + 1}</p>
        )}

        {loading ? (
          <div className="text-center py-16">
            <Loader2 className="w-8 h-8 animate-spin mx-auto text-muted-foreground" />
          </div>
        ) : loadError ? (
          <p className="text-center text-muted-foreground py-16">{loadError}</p>
        ) : orders.length === 0 ? (
          <p className="text-center text-muted-foreground py-16">
            {search
              ? t("No orders match this search.", "Aucune commande ne correspond à cette recherche.")
              : t("No orders yet.", "Aucune commande pour le moment.")}
          </p>
        ) : (
          <>
            <div className="space-y-2">
              {orders.map((o) => {
                const badge = decisionBadge(o, t);
                const source = sourceBadge(o, t);
                const payment = paymentBadge(o, t);
                const customerName = `${o.first_name || ""} ${o.last_name || ""}`.trim();
                return (
                  <Link
                    key={o.id}
                    to={`/admin/order/${o.id}`}
                    className="flex items-center gap-3 p-4 border border-border/60 bg-background hover:bg-secondary/30 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-3 flex-wrap">
                        <span className="font-sans text-[13px] tracking-[0.105em] font-semibold uppercase text-foreground truncate">
                          {o.order_number || `#${o.id.slice(0, 8).toUpperCase()}`}
                        </span>
                        <span className={`text-[11px] uppercase tracking-[0.105em] px-2 py-0.5 shrink-0 ${source.className}`}>
                          {source.label}
                        </span>
                        <span className={`text-[11px] uppercase tracking-[0.105em] px-2 py-0.5 shrink-0 ${badge.className}`}>
                          {badge.label}
                        </span>
                        {/* Payment status — deliberately separate from the
                            decision badge above, never conflated: an order
                            can be approved with payment still pending, or
                            paid while still awaiting a decision. */}
                        <span className={`text-[11px] uppercase tracking-[0.105em] px-2 py-0.5 shrink-0 ${payment.className}`}>
                          {payment.label}
                        </span>
                      </div>
                      <p className="text-sm text-muted-foreground truncate mt-0.5">
                        {customerName || o.email} · {formatDateTime(o.created_at)}
                      </p>
                    </div>
                    {!employee && (
                      <span className="font-bold text-foreground shrink-0">
                        CHF {o.total_amount != null ? Number(o.total_amount).toFixed(2) : "—"}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>

            <div className="flex items-center justify-between mt-6">
              <Button
                variant="outline"
                className="rounded-none border-primary text-primary hover:bg-primary/5 uppercase tracking-[0.105em] text-[12px] font-medium"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                {t("Previous", "Précédent")}
              </Button>
              <Button
                variant="outline"
                className="rounded-none border-primary text-primary hover:bg-primary/5 uppercase tracking-[0.105em] text-[12px] font-medium"
                disabled={!hasMore}
                onClick={() => setPage((p) => p + 1)}
              >
                {t("Next", "Suivant")}
              </Button>
            </div>
          </>
        )}
      </main>
    </AdminLayout>
  );
};

export default AdminOrders;
