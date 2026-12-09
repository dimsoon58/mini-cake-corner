-- Supplément proposé au client (09.12.2026, Mel).
--
-- L'admin modifie le gâteau dans « Modifier » (F47) et, si le prix monte,
-- clique « Proposer au client » : RIEN ne change sur la commande. Le client
-- reçoit un e-mail avec deux choix :
--   [Payer le supplément] → PostFinance ; à l'autorisation, la modification
--                           est enregistrée (order_edit_commit) puis le
--                           supplément est encaissé. Si elle ne peut plus
--                           s'appliquer (commande changée entre-temps),
--                           l'autorisation est annulée : rien n'est débité.
--   [Garder ma commande]  → rien ne change.
-- Réponse possible jusqu'au délai (3 jours avant la date), ensuite le lien
-- est inactif. L'équipe est prévenue dans les deux cas.
--
-- Additif : une table, une colonne, payment_link_begin étendue (branche
-- « proposition » ; les liens de solde et de supplément F47 sont identiques).

-- ── 1. Propositions ────────────────────────────────────────────────────
create table if not exists public.order_edit_proposals (
  id                uuid primary key default gen_random_uuid(),
  order_id          uuid not null references public.orders(id) on delete cascade,
  status            text not null default 'proposed'
                    check (status in ('proposed', 'applying', 'paid', 'kept', 'withdrawn', 'expired', 'failed')),
  supplement_amount numeric(10,2) not null check (supplement_amount > 0),
  price_change      numeric(10,2) not null,
  -- Total de la commande lu au moment de la proposition (doit être le même au paiement).
  expected_total    numeric(10,2) not null,
  new_total         numeric(10,2) not null,
  -- Dernier jour pour répondre (date − 3 jours, heure de Genève).
  deadline          date not null,
  -- Requête « Modifier » enregistrée telle quelle (sans PIN), rejouée au paiement.
  body              jsonb not null,
  -- Articles / dates / champs après la modification, pour l'e-mail et la page.
  after_items       jsonb,
  after_fulfillments jsonb,
  after_order       jsonb,
  summary           text,
  message           text check (message is null or length(message) <= 1000),
  created_by        text not null,
  created_by_name   text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  email_sent_at     timestamptz,
  email_sent_to     text,
  email_sent_count  integer not null default 0,
  answered_at       timestamptz,
  answered_by       text,
  edit_id           uuid references public.order_edits(id),
  attempt_id        uuid references public.order_payment_attempts(id),
  detail            text
);
create index if not exists order_edit_proposals_order_idx on public.order_edit_proposals (order_id, created_at);
-- Une seule proposition ouverte à la fois par commande.
create unique index if not exists order_edit_proposals_one_open
  on public.order_edit_proposals (order_id) where status in ('proposed', 'applying');

alter table public.order_edit_proposals enable row level security;
revoke all on table public.order_edit_proposals from public, anon, authenticated;
grant all on table public.order_edit_proposals to service_role;

alter table public.order_payment_links add column if not exists proposal_id uuid references public.order_edit_proposals(id);

-- ── 2. payment_link_begin : aussi pour une proposition ─────────────────
create or replace function public.payment_link_begin(p_token text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_link    public.order_payment_links%rowtype;
  v_order   public.orders%rowtype;
  v_edit    public.order_edits%rowtype;
  v_prop    public.order_edit_proposals%rowtype;
  v_balance numeric;
  v_att     public.order_payment_attempts%rowtype;
begin
  select * into v_link from public.order_payment_links where token = p_token for update;
  if not found then raise exception 'Lien introuvable' using errcode = 'P0002'; end if;
  if v_link.status <> 'active' then
    raise exception 'link_%', v_link.status using errcode = 'P0015';
  end if;

  select * into v_order from public.orders where id = v_link.order_id for update;
  if v_link.proposal_id is not null then
    if v_order.order_validation in ('cancelled', 'rejected') or v_order.order_failure_reason is not null then
      raise exception 'link_unpayable' using errcode = 'P0015';
    end if;
    select * into v_prop from public.order_edit_proposals where id = v_link.proposal_id for update;
    if v_prop.status = 'paid' then raise exception 'link_paid' using errcode = 'P0015'; end if;
    if v_prop.status is distinct from 'proposed' or (now() at time zone 'Europe/Zurich')::date > v_prop.deadline then
      raise exception 'link_disabled' using errcode = 'P0015';
    end if;
    v_balance := round(v_prop.supplement_amount, 2);
  elsif v_link.edit_id is not null then
    if v_order.order_validation in ('cancelled', 'rejected') or v_order.order_failure_reason is not null then
      raise exception 'link_unpayable' using errcode = 'P0015';
    end if;
    select * into v_edit from public.order_edits where id = v_link.edit_id for update;
    if v_edit.supplement_status = 'paid' then raise exception 'link_paid' using errcode = 'P0015'; end if;
    if v_edit.supplement_status is distinct from 'due' then raise exception 'link_disabled' using errcode = 'P0015'; end if;
    v_balance := round(v_edit.supplement_amount, 2);
  else
    begin
      perform public._manual_order_check_payable(v_order);
    exception when others then
      raise exception 'link_unpayable' using errcode = 'P0015';
    end;
    v_balance := round(coalesce(v_order.total_amount, 0) - public._manual_order_paid_sum(v_order.id), 2);
  end if;
  if v_balance <= 0 then raise exception 'link_paid' using errcode = 'P0015'; end if;

  select * into v_att from public.order_payment_attempts
  where link_id = v_link.id and status in ('creating', 'pending') and created_at > now() - interval '30 minutes'
  order by created_at desc limit 1;
  if found then
    if v_att.status = 'creating' and v_att.created_at > now() - interval '2 minutes' then
      return jsonb_build_object('in_progress', true);
    end if;
    if v_att.status = 'pending' and v_att.amount = v_balance and v_att.transaction_id is not null then
      return jsonb_build_object('reuse', true, 'attempt_id', v_att.id, 'transaction_id', v_att.transaction_id, 'amount', v_att.amount);
    end if;
  end if;

  insert into public.order_payment_attempts (link_id, order_id, amount)
  values (v_link.id, v_order.id, v_balance) returning * into v_att;
  return jsonb_build_object('attempt_id', v_att.id, 'amount', v_balance, 'order_id', v_order.id,
    'order_number', v_order.order_number, 'email', v_order.email, 'lang', v_order.lang,
    'supplement', v_link.edit_id is not null or v_link.proposal_id is not null,
    'proposal', v_link.proposal_id is not null);
end $$;

revoke all on function public.payment_link_begin(text) from public, anon, authenticated;
grant execute on function public.payment_link_begin(text) to service_role;

-- Contrôles (attendu : 0 | 0) :
-- select count(*) from public.order_edit_proposals;
-- select count(*) from public.order_payment_links where proposal_id is not null;
--
-- ROLLBACK (avant toute vraie proposition) : remettre payment_link_begin de
-- 20261117114909_f47_order_edits.sql (section 5), puis
-- alter table public.order_payment_links drop column proposal_id;
-- drop table public.order_edit_proposals;
