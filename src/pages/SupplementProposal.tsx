import { useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { CheckCircle, Loader2, XCircle } from "lucide-react";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useLang } from "@/context/LanguageContext";
import { cn } from "@/lib/utils";

// Supplément proposé (09.12.2026, Mel) — page /supplement/<jeton>, ouverte
// depuis l'e-mail « notre proposition ». Le client voit sa commande actuelle
// et la commande proposée, puis choisit :
//   Payer le supplément → PostFinance (pay-order-link, même jeton) ; au
//                          retour (?a=<tentative>) on attend la confirmation.
//   Garder ma commande  → rien ne change (supplement-proposal, keep).
// ?choix=payer / ?choix=garder (boutons de l'e-mail) ne font que mettre le
// choix en avant : rien ne se passe sans un clic sur la page.
// Textes dans la langue de la commande, sans tiret long.

type RecapLine = { label: string; amount: number };
type Recap = { groups: { title: string | null; lines: RecapLine[] }[]; extras: RecapLine[]; total: number };
type State = "open" | "expired" | "applying" | "paid" | "kept" | "withdrawn" | "failed" | "cancelled";
type View = {
  orderNumber: string | null; firstName: string | null; lang: "fr" | "en"; state: State;
  amount: number; currentTotal: number; newTotal: number; deadline: string; message: string | null;
  before: Recap | null; after: Recap | null;
};
type Phase = "loading" | "ready" | "redirecting" | "confirming" | "slow" | "notfound" | "error";

const POLL_MS = 2500;
const MAX_TRIES = 16;
const chf = (n: number) => `CHF ${Number(n).toFixed(2)}`;
const dayCH = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;

const invoke = async (fn: string, body: Record<string, unknown>) => {
  const { data, error } = await supabase.functions.invoke(fn, { body });
  if (error) {
    let detail: { error?: string; reason?: string; data?: View } | null = null;
    try { detail = await (error as { context?: Response }).context?.json(); } catch { /* not JSON */ }
    return { ok: false as const, status: (error as { context?: Response }).context?.status ?? 0, detail };
  }
  return { ok: true as const, data };
};

function RecapBox({ title, recap, tone, t }: { title: string; recap: Recap; tone: "muted" | "primary"; t: (en: string, fr: string) => string }) {
  return (
    <div className={cn("p-1.5 text-left", tone === "primary" ? "border-[3px] border-primary" : "border border-border")}>
      <div className={cn("px-4 py-3 space-y-2 text-sm", tone === "primary" ? "border border-primary" : "")}>
        <p className="text-[11px] uppercase tracking-[0.1em] font-semibold">{title}</p>
        {recap.groups.map((g, gi) => (
          <div key={gi} className="space-y-1">
            {g.title && <p className="text-[11px] uppercase tracking-[0.1em] text-muted-foreground">{g.title}</p>}
            {g.lines.map((l, li) => (
              <div key={li} className="flex justify-between gap-3"><span>{l.label}</span><span className="whitespace-nowrap">{chf(l.amount)}</span></div>
            ))}
          </div>
        ))}
        {recap.extras.map((l, li) => (
          <div key={li} className="flex justify-between gap-3 text-muted-foreground"><span>{l.label}</span><span className="whitespace-nowrap">{l.amount < 0 ? `- ${chf(-l.amount)}` : chf(l.amount)}</span></div>
        ))}
        <div className="flex justify-between font-semibold border-t border-primary/30 pt-2"><span>{t("Total", "Total")}</span><span>{chf(recap.total)}</span></div>
      </div>
    </div>
  );
}

const SupplementProposal = () => {
  const { lang: siteLang } = useLang();
  const { token = "" } = useParams();
  const [params] = useSearchParams();
  const attempt = params.get("a");
  const failedReturn = params.get("payment") === "failed";
  const wantsKeep = params.get("choix") === "garder";
  const [view, setView] = useState<View | null>(null);
  const [phase, setPhase] = useState<Phase>(attempt ? "confirming" : "loading");
  const [notice, setNotice] = useState<string | null>(null);
  const [voided, setVoided] = useState(false);
  const [keepStep, setKeepStep] = useState(wantsKeep);
  const [keeping, setKeeping] = useState(false);
  const started = useRef(false);

  const l = view?.lang ?? (siteLang === "en" ? "en" : "fr");
  const t = (en: string, fr: string) => (l === "en" ? en : fr);

  const load = async () => {
    const r = await invoke("supplement-proposal", { action: "get", token });
    if (!r.ok) { setPhase(r.status === 404 ? "notfound" : "error"); return null; }
    setView(r.data.data as View);
    return r.data.data as View;
  };

  // Chargement, ou retour de PostFinance (attente de la confirmation).
  useEffect(() => {
    let alive = true;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout>;
    const run = async () => {
      tries += 1;
      if (!attempt) { if (await load() && alive) setPhase("ready"); return; }
      const r = await invoke("pay-order-link", { token, action: "status", attempt });
      if (!alive) return;
      if (!r.ok) { setPhase(r.status === 404 ? "notfound" : "error"); return; }
      const st = r.data.data?.attempt?.status as string | undefined;
      if (r.data.data?.state === "paid" || st === "paid") { await load(); if (alive) setPhase("ready"); return; }
      if (st === "voided" || st === "failed" || st === "to_refund") { setVoided(st !== "to_refund"); await load(); if (alive) setPhase("ready"); return; }
      if (tries >= MAX_TRIES) { setPhase("slow"); return; }
      timer = setTimeout(run, POLL_MS);
    };
    void run();
    return () => { alive = false; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, attempt]);

  const pay = async () => {
    if (started.current) return;
    started.current = true;
    setNotice(null);
    setPhase("redirecting");
    const r = await invoke("pay-order-link", { token, action: "start" });
    if (r.ok && r.data?.data?.paymentPageUrl) { window.location.href = r.data.data.paymentPageUrl; return; }
    started.current = false;
    setPhase("ready");
    const reason = r.ok ? "error" : r.detail?.reason;
    if (reason === "closed" || reason === "paid") await load();
    setNotice(
      reason === "in_progress" ? t("A payment is already in progress. Please wait a moment and refresh the page.", "Un paiement est déjà en cours. Patientez un instant puis actualisez la page.")
      : reason === "paid" ? t("This supplement is already paid.", "Ce supplément est déjà payé.")
      : reason === "closed" ? t("This suggestion is no longer active. Please contact us.", "Cette proposition n'est plus active. Merci de nous contacter.")
      : t("The payment page could not open. Please try again.", "La page de paiement n'a pas pu s'ouvrir. Merci de réessayer."),
    );
  };

  const keep = async () => {
    setKeeping(true);
    setNotice(null);
    const r = await invoke("supplement-proposal", { action: "keep", token });
    setKeeping(false);
    if (r.ok) { setView(r.data.data as View); return; }
    if (r.detail?.data) setView(r.detail.data);
    else setNotice(t("Your answer could not be saved. Please try again.", "Votre réponse n'a pas pu être enregistrée. Merci de réessayer."));
  };

  const closedText = (s: State) =>
    s === "expired" ? t("The deadline to answer this suggestion has passed: your order stays as it is. If you have a question, please contact us.", "Le délai pour répondre à cette proposition est passé : votre commande reste comme elle était. Pour toute question, contactez-nous.")
    : s === "applying" ? t("Your payment is being confirmed.", "Votre paiement est en cours de confirmation.")
    : t("This suggestion is no longer active. Please contact us.", "Cette proposition n'est plus active. Merci de nous contacter.");

  return (
    <Layout>
      <section className="container mx-auto px-4 sm:px-6 py-16 md:py-24 max-w-xl text-center">
        {(phase === "loading" || phase === "confirming") && (
          <>
            <Loader2 className="w-8 h-8 animate-spin text-primary mx-auto mb-4" />
            <p className="text-muted-foreground">{phase === "confirming" ? t("We are confirming your payment…", "Nous confirmons votre paiement…") : t("Loading…", "Chargement…")}</p>
          </>
        )}
        {phase === "notfound" && <p className="text-foreground">{t("This link doesn't exist. Please check the link or contact us.", "Ce lien n'existe pas. Vérifiez le lien ou contactez-nous.")}</p>}
        {phase === "error" && <p className="text-foreground">{t("The page could not load. Please try again in a moment.", "La page n'a pas pu se charger. Merci de réessayer dans un instant.")}</p>}
        {phase === "slow" && (
          <>
            <p className="text-foreground mb-2">{t("Your payment is still being confirmed.", "Votre paiement est encore en cours de confirmation.")}</p>
            <p className="text-muted-foreground text-sm">{t("No need to pay again: your order will be updated as soon as it is done.", "Inutile de payer une deuxième fois : votre commande sera mise à jour dès que ce sera fait.")}</p>
          </>
        )}

        {(phase === "ready" || phase === "redirecting") && view && (
          view.state === "paid" ? (
            <div data-testid="proposal-paid">
              <CheckCircle className="w-10 h-10 text-primary mx-auto mb-4" strokeWidth={1.5} />
              <h1 className="font-sans text-2xl md:text-3xl tracking-[0.105em] uppercase font-semibold mb-4">{t("Thank you!", "Merci !")}</h1>
              <p className="text-foreground mb-2">{t(`The supplement is paid and order ${view.orderNumber ?? ""} is updated.`, `Le supplément est payé et la commande ${view.orderNumber ?? ""} est mise à jour.`)}</p>
              <p className="text-muted-foreground text-sm">{t("We look forward to seeing you!", "Nous nous réjouissons de vous retrouver !")}</p>
              <Button asChild variant="outline" className="rounded-none mt-8 uppercase tracking-[0.105em]"><Link to="/">{t("Back to the site", "Retour au site")}</Link></Button>
            </div>
          ) : view.state === "kept" ? (
            <div data-testid="proposal-kept">
              <CheckCircle className="w-10 h-10 text-primary mx-auto mb-4" strokeWidth={1.5} />
              <h1 className="font-sans text-2xl md:text-3xl tracking-[0.105em] uppercase font-semibold mb-4">{t("Noted!", "C'est noté !")}</h1>
              <p className="text-foreground mb-2">{t(`Order ${view.orderNumber ?? ""} stays as it was. Nothing else to do.`, `La commande ${view.orderNumber ?? ""} reste comme elle était. Vous n'avez rien d'autre à faire.`)}</p>
              <Button asChild variant="outline" className="rounded-none mt-8 uppercase tracking-[0.105em]"><Link to="/">{t("Back to the site", "Retour au site")}</Link></Button>
            </div>
          ) : view.state !== "open" ? (
            <p className="text-foreground" data-testid="proposal-closed">{closedText(view.state)}</p>
          ) : (
            <div data-testid="proposal-open">
              {(failedReturn || voided) && (
                <p className="mb-6 border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm flex items-start gap-2 text-left">
                  <XCircle className="w-4 h-4 mt-0.5 shrink-0 text-destructive" />
                  {t("The payment did not go through. Nothing was charged. You can try again.", "Le paiement n'a pas abouti. Rien n'a été prélevé. Vous pouvez réessayer.")}
                </p>
              )}
              <h1 className="font-sans text-xl md:text-2xl tracking-[0.105em] uppercase font-semibold mb-2">{t("Our suggestion", "Notre proposition")}</h1>
              <p className="text-muted-foreground mb-4">
                {view.firstName ? t(`Hello ${view.firstName}, `, `Bonjour ${view.firstName}, `) : ""}
                {t(`after reading your order ${view.orderNumber ?? ""}, we suggest a small change so that your cake matches what you would like.`,
                  `après lecture de votre commande ${view.orderNumber ?? ""}, nous vous proposons une petite modification pour que votre gâteau corresponde à ce que vous souhaitez.`)}
              </p>
              {view.message && <p className="mb-6 text-sm whitespace-pre-line border-l-2 border-primary pl-3 text-left">{view.message}</p>}

              <div className="space-y-4 mb-6">
                {view.before && <RecapBox title={t("Your current order (paid)", "Votre commande actuelle (payée)")} recap={view.before} tone="muted" t={t} />}
                {view.after && <RecapBox title={t("The suggested order", "La commande proposée")} recap={view.after} tone="primary" t={t} />}
              </div>

              <div className="border border-primary px-4 py-3 mb-6 text-sm text-left space-y-1">
                <div className="flex justify-between font-semibold text-base"><span>{t("Supplement", "Supplément")}</span><span>{chf(view.amount)}</span></div>
                <p className="text-xs text-muted-foreground">{t(`You can answer until ${dayCH(view.deadline)}.`, `Vous pouvez répondre jusqu'au ${dayCH(view.deadline)}.`)}</p>
              </div>

              <Button onClick={pay} disabled={phase === "redirecting" || keeping} data-testid="proposal-pay"
                className={cn("rounded-none w-full h-12 uppercase tracking-[0.105em] bg-primary hover:bg-primary/90 text-primary-foreground", wantsKeep && "opacity-90")}>
                {phase === "redirecting" && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
                {t(`Pay the supplement ${chf(view.amount)}`, `Payer le supplément ${chf(view.amount)}`)}
              </Button>
              <p className="mt-2 mb-4 text-xs text-muted-foreground">{t("Your order is then updated automatically. Secure payment with PostFinance.", "Votre commande est alors mise à jour automatiquement. Paiement sécurisé avec PostFinance.")}</p>

              {!keepStep ? (
                <Button onClick={() => setKeepStep(true)} variant="outline" disabled={phase === "redirecting" || keeping} data-testid="proposal-keep"
                  className="rounded-none w-full h-12 uppercase tracking-[0.105em] border-primary text-primary">
                  {t("Keep my order", "Garder ma commande")}
                </Button>
              ) : (
                <div className="border border-primary p-3 space-y-2" data-testid="proposal-keep-confirm">
                  <p className="text-sm">{t("Keep your order as it is? Nothing will change and you pay nothing more.", "Garder votre commande telle quelle ? Rien ne changera et vous ne payez rien de plus.")}</p>
                  <div className="flex gap-2">
                    <Button onClick={keep} disabled={keeping || phase === "redirecting"} className="flex-1 rounded-none uppercase tracking-[0.08em] bg-primary hover:bg-primary/90 text-primary-foreground">
                      {keeping && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
                      {t("Yes, keep my order", "Oui, garder ma commande")}
                    </Button>
                    {!wantsKeep && (
                      <Button onClick={() => setKeepStep(false)} variant="outline" disabled={keeping} className="rounded-none">{t("Back", "Retour")}</Button>
                    )}
                  </div>
                </div>
              )}
              {notice && <p className="mt-4 text-sm text-destructive">{notice}</p>}
            </div>
          )
        )}
      </section>
    </Layout>
  );
};

export default SupplementProposal;
