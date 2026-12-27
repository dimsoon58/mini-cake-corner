-- F52 (27.12.2026, Mel) — « Coffre Revolut » : pour chaque paiement reçu à la
-- main (TWINT, cash, virement…), qui l'a reçu (Mel, Eli ou directement sur le
-- Revolut Bento) et s'il a été mis sur le Revolut Bento.
--
-- Pur suivi : ne modifie aucun paiement, aucune commande, aucune vente ni
-- aucun total de la Compta. Rien n'est envoyé.
--
-- Une ligne par paiement, désignée par (source, source_id) :
--   payment  manual_order_payments (hors lien PostFinance)
--   order    commande manuelle payée avant l'historique des paiements
--   edit     supplément payé à la main (order_edits)
--   gift     bon cadeau vendu à la main (gift_cards)
-- Sans ligne ici, « reçu par » est déduit de la note du paiement (« twint
-- mel », « virement eli », « reçu par Mel »…) ; un choix explicite gagne.
--
-- Accès : Edge Function revolut-custody (service_role) uniquement.

create table if not exists public.payment_custody (
  source      text not null check (source in ('payment', 'order', 'edit', 'gift')),
  source_id   uuid not null,
  received_by text check (received_by in ('mel', 'eli', 'revolut')),
  on_revolut  boolean not null default false,
  revolut_on  date,                       -- null + on_revolut = date inconnue
  note        text,
  updated_at  timestamptz not null default now(),
  updated_by  text,
  primary key (source, source_id),
  check (on_revolut or revolut_on is null)
);
alter table public.payment_custody enable row level security;
revoke all on public.payment_custody from public, anon, authenticated;
grant select, insert, update, delete on public.payment_custody to service_role;

-- « Reçu par » lu dans la note : null si rien ou si les deux noms y sont.
create or replace function public._custody_receiver_from_note(p_note text)
returns text language sql immutable set search_path to 'public' as $$
  select case
    when p_note ~* 'directement sur (le )?revolut' then 'revolut'
    when p_note ~* 'reçu par mel\M' then 'mel'
    when p_note ~* 'reçu par eli\M' then 'eli'
    when p_note ~* '\mmel\M' and p_note !~* '\meli\M' then 'mel'
    when p_note ~* '\meli\M' and p_note !~* '\mmel\M' then 'eli'
  end
$$;

create or replace function public._custody_payments()
returns table (source text, source_id uuid, order_id uuid, order_number text, customer text, cake_date date,
               amount numeric, method text, paid_at timestamptz, payment_note text, order_status text)
language sql stable security definer set search_path to 'public' as $$
  with o as (
    select x.*, coalesce(nullif(btrim(coalesce(x.first_name, '') || ' ' || coalesce(x.last_name, '')), ''),
                         nullif(btrim(to_jsonb(x) ->> 'customer_instagram'), ''), nullif(btrim(x.phone), '')) as who
      from public.orders x where x.is_test is not true
  )
  select 'payment', p.id, o.id, o.order_number, o.who, o.pickup_delivery_date, p.amount, p.method, p.paid_at, p.note, o.payment_status::text
    from public.manual_order_payments p join o on o.id = p.order_id
   where p.status = 'recorded' and p.method <> 'postfinance'
  union all
  select 'order', o.id, o.id, o.order_number, o.who, o.pickup_delivery_date,
         round(o.paid_amount - coalesce(s.paid, 0), 2), o.payment_method, o.paid_at, o.payment_note, o.payment_status::text
    from o left join lateral (select sum(e.supplement_amount) as paid from public.order_edits e
                               where e.order_id = o.id and e.supplement_status = 'paid') s on true
   where o.created_via = 'admin' and o.paid_at is not null
     and o.payment_method in ('cash', 'twint', 'bank_transfer', 'card', 'other')
     and round(coalesce(o.paid_amount, 0) - coalesce(s.paid, 0), 2) > 0
     and not exists (select 1 from public.manual_order_payments p where p.order_id = o.id and p.status = 'recorded')
  union all
  select 'edit', e.id, o.id, o.order_number, o.who, o.pickup_delivery_date, e.supplement_amount, e.supplement_method,
         e.supplement_paid_at, e.supplement_note, o.payment_status::text
    from public.order_edits e join o on o.id = e.order_id
   where e.supplement_status = 'paid' and e.supplement_method <> 'postfinance' and e.supplement_amount > 0
  union all
  select 'gift', g.id, null, null, coalesce(nullif(btrim(g.buyer_name), ''), 'Bon cadeau'), null, g.initial_amount, g.payment_method,
         coalesce(g.paid_at, g.created_at), g.note, null
    from public.gift_cards g
   where g.source = 'manual' and g.offered is false and g.payment_method is not null and g.payment_method <> 'postfinance'
     and g.initial_amount > 0
$$;

create or replace function public.payment_custody_overview()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'source', p.source, 'id', p.source_id, 'orderId', p.order_id, 'orderNumber', p.order_number, 'customer', p.customer,
    'cakeDate', p.cake_date, 'amount', p.amount, 'method', p.method,
    'paidOn', (p.paid_at at time zone 'Europe/Zurich')::date, 'paymentNote', p.payment_note, 'orderStatus', p.order_status,
    'receivedBy', coalesce(c.received_by, public._custody_receiver_from_note(p.payment_note)),
    'guessed', c.received_by is null,
    'onRevolut', coalesce(c.on_revolut, false) or coalesce(c.received_by, public._custody_receiver_from_note(p.payment_note)) is not distinct from 'revolut',
    'revolutOn', case when c.on_revolut then c.revolut_on
                      when coalesce(c.received_by, public._custody_receiver_from_note(p.payment_note)) = 'revolut' then (p.paid_at at time zone 'Europe/Zurich')::date end,
    'note', c.note, 'updatedAt', c.updated_at, 'updatedBy', c.updated_by
  ) order by p.cake_date nulls last, p.paid_at, p.source_id), '[]'::jsonb)
  from public._custody_payments() p
  left join public.payment_custody c on c.source = p.source and c.source_id = p.source_id
$$;

-- Une action à la fois : 'receiver' (p_value = mel | eli | revolut | null),
-- 'revolut' (p_value = 'yes' + p_on, ou 'no') ou 'note' (p_value = texte).
create or replace function public.payment_custody_set(p_source text, p_id uuid, p_what text, p_value text, p_on date, p_by text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_old public.payment_custody%rowtype; v_new public.payment_custody%rowtype;
begin
  if not exists (select 1 from public._custody_payments() x where x.source = p_source and x.source_id = p_id) then
    raise exception 'Paiement introuvable : actualisez la page' using errcode = 'P0002';
  end if;
  insert into public.payment_custody (source, source_id, updated_by) values (p_source, p_id, p_by) on conflict do nothing;
  select * into v_old from public.payment_custody where source = p_source and source_id = p_id for update;
  if p_what = 'receiver' then
    if p_value is not null and p_value not in ('mel', 'eli', 'revolut') then raise exception 'Reçu par : choix inconnu' using errcode = 'P0001'; end if;
    update public.payment_custody set received_by = p_value where source = p_source and source_id = p_id;
  elsif p_what = 'revolut' then
    if p_value = 'yes' then
      if p_on > (now() at time zone 'Europe/Zurich')::date then raise exception 'La date est dans le futur' using errcode = 'P0001'; end if;
      update public.payment_custody set on_revolut = true, revolut_on = p_on where source = p_source and source_id = p_id;
    elsif p_value = 'no' then
      update public.payment_custody set on_revolut = false, revolut_on = null where source = p_source and source_id = p_id;
    else raise exception 'Choix inconnu' using errcode = 'P0001'; end if;
  elsif p_what = 'note' then
    update public.payment_custody set note = nullif(btrim(coalesce(p_value, '')), '') where source = p_source and source_id = p_id;
  else raise exception 'Action inconnue' using errcode = 'P0001'; end if;
  update public.payment_custody set updated_at = now(), updated_by = p_by
   where source = p_source and source_id = p_id returning * into v_new;
  insert into public.compta_audit (table_name, row_id, action, before, after, actor)
  values ('payment_custody', p_source || ':' || p_id, p_what, to_jsonb(v_old), to_jsonb(v_new), p_by);
  return to_jsonb(v_new);
end $$;

revoke all on function public._custody_receiver_from_note(text) from public, anon, authenticated;
revoke all on function public._custody_payments() from public, anon, authenticated;
revoke all on function public.payment_custody_overview() from public, anon, authenticated;
revoke all on function public.payment_custody_set(text, uuid, text, text, date, text) from public, anon, authenticated;
grant execute on function public._custody_receiver_from_note(text), public._custody_payments(), public.payment_custody_overview(),
  public.payment_custody_set(text, uuid, text, text, date, text) to service_role;
