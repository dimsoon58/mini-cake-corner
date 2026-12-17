// Supplément proposé au client (09.12.2026, Mel) — règles et e-mails.
//
// Rendu seul (aucun appel réseau sauf sendTeamNotice). Utilisé par
// manage-manual-order (proposer, renvoyer, retirer), supplement-proposal
// (page client, garder, appliquer au paiement) et les tests.
// Texte client : aucun tiret long.

import { getLogoEmailUrl, getSiteBaseUrl } from "./site-config.ts";
import { FORCE_LIGHT_META_TAGS, adminDarkModeStyle, brandDarkModeStyle, DARKMODE_META_TAGS } from "./email-darkmode.ts";
import { EMAIL_ACCENT_COLOR, EMAIL_BODY_COLOR, EMAIL_BODY_SIZE, EMAIL_FONT_STACK, EMAIL_LABEL_COLOR, EMAIL_SMALL_SIZE } from "./email-styles.ts";
import { orderDetailsBlockHtml, referenceImagesBlockHtml } from "./cake-order-confirmation-email.ts";
import { buildPaymentRecap } from "./payment-recap.ts";

/** Le client peut répondre jusqu'à 3 jours avant la date (inclus). */
export const PROPOSAL_DEADLINE_DAYS = 3;

/** Destinataires des avis à l'équipe (mêmes que les alertes, admin-alert.ts). */
const TEAM_EMAILS = ["naglemelodie@gmail.com", "e.potapushina@gmail.com"];

// deno-lint-ignore no-explicit-any
type Row = any;

const r2 = (n: unknown) => Math.round((Number(n ?? 0) || 0) * 100) / 100;
const esc = (v: unknown) => String(v ?? "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const chf = (n: unknown) => `CHF ${r2(n).toFixed(2)}`;
export const dateCH = (iso?: string | null) => {
  if (!iso) return "";
  const [y, m, d] = String(iso).slice(0, 10).split("-");
  return y && m && d ? `${d}.${m}.${y}` : String(iso);
};

/** AAAA-MM-JJ moins n jours. */
export function minusDays(iso: string, n: number): string {
  const t = Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) - n * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

/** Dernier jour pour répondre : la date la plus proche (avant ou après la modification) − 3 jours. */
export function proposalDeadline(dates: (string | null | undefined)[]): string | null {
  const ok = dates.map((d) => String(d ?? "").slice(0, 10)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  return ok.length ? minusDays(ok[0], PROPOSAL_DEADLINE_DAYS) : null;
}

export type ProposalState = "open" | "expired" | "applying" | "paid" | "kept" | "withdrawn" | "failed";

/** Zurich : AAAA-MM-JJ. */
export const zurichDate = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich" }).format(new Date());

/** Propositions sans réponse après le délai → « expired » (lien du client désactivé). */
// deno-lint-ignore no-explicit-any
export async function closeExpiredProposals(supabase: any, orderId: string): Promise<void> {
  const { data } = await supabase.from("order_edit_proposals")
    .update({ status: "expired", updated_at: new Date().toISOString() })
    .eq("order_id", orderId).eq("status", "proposed").lt("deadline", zurichDate()).select("id");
  for (const r of (data ?? []) as { id: string }[]) {
    await supabase.from("order_payment_links")
      .update({ status: "disabled", disabled_at: new Date().toISOString(), disabled_by: "système", disabled_reason: "Proposition expirée" })
      .eq("proposal_id", r.id).eq("status", "active");
  }
}

/** État affiché : « proposed » après le délai = expirée (aucune tâche planifiée). */
export function proposalState(p: Row, today: string): ProposalState {
  if (!p) return "withdrawn";
  if (p.status === "proposed") return today > String(p.deadline).slice(0, 10) ? "expired" : "open";
  return p.status as ProposalState;
}

export const proposalUrl = (token: string) => `${getSiteBaseUrl()}/supplement/${token}`;

/** Commande telle qu'elle serait après la modification (pour les récapitulatifs). */
export function proposedOrder(order: Row, p: Row): Row {
  return { ...order, ...(p?.after_order ?? {}), total_amount: r2(p?.new_total) };
}

/** Récapitulatifs « actuelle » et « proposée », comme la page de paiement. */
export function proposalRecaps(order: Row, items: Row[], fuls: Row[], p: Row) {
  return {
    before: buildPaymentRecap(order, items, fuls),
    after: buildPaymentRecap(proposedOrder(order, p), p?.after_items ?? [], p?.after_fulfillments ?? []),
  };
}

// ── E-mail au client ─────────────────────────────────────────────────────
export function renderProposalEmail(order: Row, p: Row, token: string): { subject: string; html: string } {
  const lang: "en" | "fr" = order?.lang === "en" ? "en" : "fr";
  const tr = (en: string, fr: string) => (lang === "fr" ? fr : en);
  const orderNumber = esc(order.order_number || String(order.id).slice(0, 8).toUpperCase());
  const firstName = esc(order.first_name || "");
  const amount = r2(p.supplement_amount);
  const url = proposalUrl(token);
  const payUrl = `${url}?choix=payer`;
  const keepUrl = `${url}?choix=garder`;

  const after = (p.after_items ?? []) as Row[];
  const physical = after.filter((it) => it.product !== "workshop" && it.production_status !== "cancelled");
  const detailsHtml = (orderDetailsBlockHtml(physical, lang) + referenceImagesBlockHtml(physical, lang))
    .replace(/ — /g, " · ").replace(/—/g, "-");

  const cell = `padding:10px 14px;font-size:${EMAIL_SMALL_SIZE};font-family:${EMAIL_FONT_STACK};`;
  const rowBorder = `border-bottom:1px solid ${EMAIL_ACCENT_COLOR};`;
  const row = (label: string, value: string) =>
    `<tr style="${rowBorder}"><td class="bcs-label bcs-row-label" style="${cell}color:${EMAIL_LABEL_COLOR};width:55%;">${label}</td><td class="bcs-text bcs-row-value" style="${cell}color:${EMAIL_BODY_COLOR};font-weight:700;">${value}</td></tr>`;
  const button = (href: string, label: string, primary: boolean) => primary
    ? `<td bgcolor="#78020C" class="bcs-accent-bg" style="background-color:#78020C!important;background-image:linear-gradient(#78020C,#78020C)!important;">
        <a href="${esc(href)}" class="bcs-accent-text" style="display:inline-block;padding:14px 26px;color:#FFF9DB;-webkit-text-fill-color:#FFF9DB!important;font-family:${EMAIL_FONT_STACK};font-size:${EMAIL_BODY_SIZE};font-weight:700;letter-spacing:0.08em;text-transform:uppercase;text-decoration:none;">${label}</a></td>`
    : `<td style="border:2px solid #78020C;">
        <a href="${esc(href)}" style="display:inline-block;padding:12px 24px;color:#78020C;-webkit-text-fill-color:#78020C!important;font-family:${EMAIL_FONT_STACK};font-size:${EMAIL_BODY_SIZE};font-weight:700;letter-spacing:0.08em;text-transform:uppercase;text-decoration:none;">${label}</a></td>`;
  const buttons = `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto 10px;">
    <tr>${button(payUrl, tr(`Pay the supplement ${chf(amount)}`, `Payer le supplément ${chf(amount)}`), true)}</tr></table>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto 12px;">
    <tr>${button(keepUrl, tr("Keep my order", "Garder ma commande"), false)}</tr></table>`;
  const message = String(p.message ?? "").trim();
  const subject = tr(`Your order ${orderNumber}: our suggestion`, `Votre commande ${orderNumber} : notre proposition`);
  const deadline = dateCH(p.deadline);

  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${FORCE_LIGHT_META_TAGS}<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Montserrat:wght@400;500;600;700&display=swap" rel="stylesheet">
${brandDarkModeStyle()}
</head>
<body style="margin:0;padding:0;background-color:#78020C!important;font-family:'Montserrat','Helvetica Neue',Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#78020C" class="bcs-outer" style="background-color:#78020C!important;background-image:linear-gradient(#78020C,#78020C)!important;">
  <tr><td align="center" style="padding:0;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;margin:0 auto;">
  <tr><td style="padding:0 20px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFF9DB" class="bcs-card" style="background-color:#FFF9DB!important;background-image:linear-gradient(#FFF9DB,#FFF9DB)!important;">
  <tr><td>
      <div class="bcs-content-pad" style="padding:36px 40px 0;text-align:center;">
        <img class="bcs-logo" src="${getLogoEmailUrl()}" alt="Bento Cake Studio" style="width:240px;height:auto;display:block;margin:0 auto 28px;" />
      </div>

      <div class="bcs-text bcs-content-pad" style="padding:0 40px 36px;">
        <p style="color:#351E13;font-size:15px;line-height:1.8;margin:0 0 12px;">${tr("Hello", "Bonjour")} ${firstName},</p>
        <p style="color:#351E13;font-size:15px;line-height:1.8;margin:0 0 20px;">
          ${tr(`After reading your order <strong>#${orderNumber}</strong>, we suggest a small change so that your cake matches what you would like 🤍`,
               `Après lecture de votre commande <strong>n° ${orderNumber}</strong>, nous vous proposons une petite modification pour que votre gâteau corresponde à ce que vous souhaitez 🤍`)}
        </p>
        ${message ? `<p style="color:#351E13;font-size:15px;line-height:1.8;margin:0 0 20px;white-space:pre-line;">${esc(message)}</p>` : ""}

        <div class="bcs-callout" style="border-left:3px solid #78020C;background-color:#FFFFFF!important;background-image:linear-gradient(#FFFFFF,#FFFFFF)!important;padding:14px 18px;margin:0 0 24px;">
          <p style="color:#351E13;font-size:15px;line-height:1.7;margin:0;">
            ${tr(`This change requires a <strong>supplement of ${chf(amount)}</strong>. It is your choice:`,
                 `Cette modification demande un <strong>supplément de ${chf(amount)}</strong>. C'est vous qui choisissez :`)}
          </p>
          <ul style="color:#351E13;font-size:14px;line-height:1.7;margin:8px 0 0;padding-left:18px;">
            <li>${tr("if you pay the supplement, your order is updated automatically;", "si vous payez le supplément, votre commande est mise à jour automatiquement ;")}</li>
            <li>${tr("if you keep your order, nothing changes.", "si vous gardez votre commande, rien ne change.")}</li>
          </ul>
        </div>

        ${buttons}
        <p class="bcs-label" style="color:${EMAIL_LABEL_COLOR};font-size:12px;line-height:1.6;margin:0 0 28px;text-align:center;">
          ${deadline ? tr(`You can answer until ${deadline}.`, `Vous pouvez répondre jusqu'au ${deadline}.`) + "<br>" : ""}
          ${tr("Secure payment with PostFinance. If the buttons do not work, copy this link:", "Paiement sécurisé avec PostFinance. Si les boutons ne fonctionnent pas, copiez ce lien :")}<br>
          <a href="${esc(url)}" style="color:${EMAIL_ACCENT_COLOR};word-break:break-all;">${esc(url)}</a>
        </p>

        <p class="bcs-title" style="color:${EMAIL_ACCENT_COLOR};font-family:${EMAIL_FONT_STACK};font-size:${EMAIL_BODY_SIZE};font-weight:700;letter-spacing:0.06em;text-transform:uppercase;margin:0 0 8px;">
          ${tr("The suggested order", "La commande proposée")}
        </p>
        ${detailsHtml}

        <table style="border-collapse:collapse;width:100%;border:1px solid ${EMAIL_ACCENT_COLOR};margin-top:8px;">
          ${row(tr("Order number", "Numéro de commande"), orderNumber)}
          ${row(tr("Current total (already paid)", "Total actuel (déjà payé)"), chf(p.expected_total))}
          ${row(tr("Total with the change", "Total avec la modification"), chf(p.new_total))}
          <tr bgcolor="#78020C" class="bcs-accent-bg" style="background-color:#78020C!important;background-image:linear-gradient(#78020C,#78020C)!important;">
            <td class="bcs-accent-text" style="padding:10px 14px;color:#FFF9DB;-webkit-text-fill-color:#FFF9DB!important;font-size:11px;letter-spacing:0.05em;text-transform:uppercase;font-family:${EMAIL_FONT_STACK};">${tr("Supplement", "Supplément")}</td>
            <td class="bcs-accent-text" style="padding:10px 14px;color:#FFF9DB;-webkit-text-fill-color:#FFF9DB!important;font-size:15px;font-weight:700;font-family:${EMAIL_FONT_STACK};">${chf(amount)}</td>
          </tr>
        </table>

        <p style="color:#351E13;font-size:13px;line-height:1.7;margin:24px 0 0;border-top:1px solid ${EMAIL_ACCENT_COLOR};padding-top:20px;">
          ${tr("If you have any question, simply reply to this email.", "Pour toute question, il vous suffit de répondre à cet email.")}
        </p>
        <p style="color:#351E13;font-size:15px;line-height:1.8;margin:24px 0 0;">
          ${tr("Thank you for your trust,", "Merci pour votre confiance,")}<br>
          <strong>Bento Cake Studio</strong> 🤍
        </p>
      </div>
  </td></tr>
  </table>
  </td></tr>
  <tr><td bgcolor="#78020C" class="bcs-spacer" style="height:24px;line-height:24px;font-size:1px;background-color:#78020C!important;background-image:linear-gradient(#78020C,#78020C)!important;">&nbsp;</td></tr>
  </table>
  </td></tr>
  </table>
</body>
</html>`;
  return { subject, html };
}

// ── Avis à l'équipe (payé / garde sa commande / échec) ───────────────────
export function renderTeamNotice(title: string, lines: string[], tone: "ok" | "info" | "warn"): string {
  const color = tone === "ok" ? "#047857" : tone === "warn" ? "#b45309" : "#351E13";
  const body = lines.map((l) => `<tr><td class="bcs-a-text" style="padding:4px 12px;font-size:14px;color:#333;">${esc(l)}</td></tr>`).join("");
  return `<!DOCTYPE html><html><head><meta charset="utf-8">${DARKMODE_META_TAGS}
${adminDarkModeStyle()}
</head><body class="bcs-a-card" style="font-family:Helvetica,Arial,sans-serif;background-color:#fff;">
    <h2 style="color:${color};font-size:18px;margin:0 0 12px;">${esc(title)}</h2>
    <table style="border-collapse:collapse;width:100%;max-width:560px;">${body}</table>
    <p class="bcs-a-muted" style="color:#999;font-size:12px;margin-top:16px;">Bento Cake Studio — supplément proposé</p>
  </body></html>`;
}

/** Best-effort : ne lève jamais. Renvoie true si Resend a accepté l'envoi. */
export async function sendTeamNotice(title: string, lines: string[], tone: "ok" | "info" | "warn", idempotencyKey?: string): Promise<boolean> {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) { console.error("sendTeamNotice: RESEND_API_KEY missing:", title); return false; }
  try {
    const resp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}) },
      body: JSON.stringify({ from: "contact@bentocakestudio.ch", to: TEAM_EMAILS, subject: title, html: renderTeamNotice(title, lines, tone) }),
    });
    if (!resp.ok) console.error(`sendTeamNotice: Resend ${resp.status}`, await resp.text().catch(() => ""));
    return resp.ok;
  } catch (e) {
    console.error("sendTeamNotice failed:", e);
    return false;
  }
}
