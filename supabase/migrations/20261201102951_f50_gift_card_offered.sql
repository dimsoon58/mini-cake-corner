-- F50 (01.12.2026, Mel) — bons cadeaux faits à la main : « Offert » ou « Vendu ».
-- Un bon offert (influenceuse, geste pour une cliente pas contente) n'est pas
-- de l'argent reçu. La page Admin › Bons cadeaux les additionnait avec les
-- bons vendus en boutique dans « Créés à la main ».
--   • gift_cards.offered : true = offert, false = vendu, null = pas encore
--     précisé (anciens bons faits à la main). Un bon acheté en ligne n'est
--     jamais offert (false pour les existants ; null accepté pour les
--     nouveaux, la page les compte par « source = online »).
--   • gift_cards.payment_method : pour un bon vendu à la main (cash, twint,
--     bank_transfer, card, other — mêmes ids que les commandes manuelles).
--   • gift_card_create_manual : 2 paramètres en plus (offert, moyen de
--     paiement), avec valeur par défaut : l'ancienne fonction déployée
--     continue de marcher pendant le déploiement.
--   • gift_card_set_offered : préciser après coup (anciens bons).
--   • admin_gift_card_summary : « Vendus à la main », « Offerts »,
--     « À préciser » à part ; admin_gift_card_list : offered, paymentMethod.
-- Rien ne change pour l'utilisation des bons ni pour les paiements.

alter table public.gift_cards add column if not exists offered boolean;
alter table public.gift_cards add column if not exists payment_method text;

update public.gift_cards set offered = false where source = 'online' and offered is null;

alter table public.gift_cards drop constraint if exists gift_cards_offered_check;
alter table public.gift_cards add constraint gift_cards_offered_check check (
  -- create-gift-card-payment n'écrit pas « offered » : null accepté en ligne,
  -- jamais « offert ».
  (source <> 'online' or offered is distinct from true)
  and (payment_method is null or payment_method in ('cash', 'twint', 'bank_transfer', 'card', 'other'))
  and (offered is distinct from true or payment_method is null)
);

-- Historique : nouvelle action « set_offered » (mêmes actions qu'en production + celle-ci).
alter table public.gift_card_events drop constraint if exists gift_card_events_action_check;
alter table public.gift_card_events add constraint gift_card_events_action_check
  check (action = any (array['create_manual', 'disable', 'enable', 'expiry', 'recredit', 'email_resent', 'set_offered']));

-- ── Création à la main : offert / vendu ──────────────────────────────────
drop function if exists public.gift_card_create_manual(text, numeric, text, text, text, text, text, integer, text, text, text, text, integer);

create or replace function public.gift_card_create_manual(
  p_code text, p_amount numeric, p_buyer_name text, p_buyer_email text, p_recipient text,
  p_message text, p_lang text, p_months integer, p_note text, p_by text,
  p_kind text default 'amount', p_workshop_type text default null, p_workshop_places integer default null,
  p_offered boolean default null, p_payment_method text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_row public.gift_cards%rowtype;
begin
  if p_amount is null or p_amount <= 0 or p_amount > 2000 then raise exception 'Montant invalide (1 à 2000 CHF)' using errcode = 'P0001'; end if;
  if nullif(btrim(coalesce(p_buyer_name, '')), '') is null then raise exception 'Nom obligatoire' using errcode = 'P0001'; end if;
  if p_months is null or p_months < 1 or p_months > 36 then raise exception 'Validité invalide (1 à 36 mois)' using errcode = 'P0001'; end if;
  if coalesce(p_kind, 'amount') = 'workshop' and (p_workshop_type not in ('signature', 'piping', 'paint') or p_workshop_places is null or p_workshop_places not between 1 and 6) then
    raise exception 'Workshop ou nombre de places invalide' using errcode = 'P0001';
  end if;
  if p_payment_method is not null and p_payment_method not in ('cash', 'twint', 'bank_transfer', 'card', 'other') then
    raise exception 'Moyen de paiement invalide' using errcode = 'P0001';
  end if;
  insert into public.gift_cards (code, initial_amount, balance, status, source, buyer_name, buyer_email, recipient_name, message, lang,
                                 paid_at, expires_at, email_status, note, created_by, kind, workshop_type, workshop_places,
                                 offered, payment_method)
  values (p_code, round(p_amount, 2), round(p_amount, 2), 'active', 'manual', btrim(p_buyer_name), nullif(lower(btrim(coalesce(p_buyer_email, ''))), ''),
          nullif(btrim(coalesce(p_recipient, '')), ''), nullif(btrim(coalesce(p_message, '')), ''), case when p_lang = 'en' then 'en' else 'fr' end,
          now(), now() + make_interval(months => p_months), 'pending', nullif(btrim(coalesce(p_note, '')), ''), p_by,
          case when p_kind = 'workshop' then 'workshop' else 'amount' end,
          case when p_kind = 'workshop' then p_workshop_type end,
          case when p_kind = 'workshop' then p_workshop_places end,
          p_offered,
          case when p_offered is false then p_payment_method end)
  returning * into v_row;
  insert into public.gift_card_events (gift_card_id, action, amount, detail, actor)
  values (v_row.id, 'create_manual', v_row.initial_amount,
          jsonb_build_object('months', p_months, 'kind', v_row.kind, 'offered', v_row.offered, 'paymentMethod', v_row.payment_method), p_by);
  return to_jsonb(v_row);
end;
$$;

-- ── Préciser après coup (bons faits à la main seulement) ─────────────────
create or replace function public.gift_card_set_offered(p_id uuid, p_offered boolean, p_payment_method text, p_by text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_row public.gift_cards%rowtype;
begin
  if p_offered is null then raise exception 'Choisissez Offert ou Vendu' using errcode = 'P0001'; end if;
  if p_payment_method is not null and p_payment_method not in ('cash', 'twint', 'bank_transfer', 'card', 'other') then
    raise exception 'Moyen de paiement invalide' using errcode = 'P0001';
  end if;
  select * into v_row from public.gift_cards where id = p_id for update;
  if not found or v_row.status not in ('active', 'disabled') then raise exception 'Bon cadeau introuvable' using errcode = 'P0002'; end if;
  if v_row.source <> 'manual' then raise exception 'Un bon acheté en ligne est toujours vendu' using errcode = 'P0001'; end if;
  update public.gift_cards
     set offered = p_offered, payment_method = case when p_offered then null else p_payment_method end, updated_at = now()
   where id = p_id returning * into v_row;
  insert into public.gift_card_events (gift_card_id, action, detail, actor)
  values (p_id, 'set_offered', jsonb_build_object('offered', v_row.offered, 'paymentMethod', v_row.payment_method), p_by);
  return to_jsonb(v_row);
end;
$$;

-- ── Résumé : offerts / vendus à la main / à préciser à part ─────────────
create or replace function public.admin_gift_card_summary(p_from date, p_to date)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $$
  with manual as (
    select g.offered, g.initial_amount from public.gift_cards g
     where g.source = 'manual' and (g.created_at at time zone 'Europe/Zurich')::date between p_from and p_to
  )
  select jsonb_build_object(
    'from', p_from, 'to', p_to,
    'sold', jsonb_build_object(
      'count', (select count(*) from public.gift_cards g where g.source = 'online' and g.status in ('active', 'disabled')
                 and (g.paid_at at time zone 'Europe/Zurich')::date between p_from and p_to),
      'amount', (select coalesce(sum(g.initial_amount), 0) from public.gift_cards g where g.source = 'online' and g.status in ('active', 'disabled')
                 and (g.paid_at at time zone 'Europe/Zurich')::date between p_from and p_to)),
    'manual', jsonb_build_object(
      'count', (select count(*) from manual), 'amount', (select coalesce(sum(initial_amount), 0) from manual)),
    'manualSold', jsonb_build_object(
      'count', (select count(*) from manual where offered = false), 'amount', (select coalesce(sum(initial_amount), 0) from manual where offered = false)),
    'offered', jsonb_build_object(
      'count', (select count(*) from manual where offered = true), 'amount', (select coalesce(sum(initial_amount), 0) from manual where offered = true)),
    'unspecified', jsonb_build_object(
      'count', (select count(*) from manual where offered is null), 'amount', (select coalesce(sum(initial_amount), 0) from manual where offered is null)),
    'used', (select coalesce(sum(r.amount - r.recredited_amount), 0) from public.gift_card_reservations r
              where r.status in ('consumed', 'recredited') and (r.consumed_at at time zone 'Europe/Zurich')::date between p_from and p_to),
    'expiredUnused', (select coalesce(sum(g.balance), 0) from public.gift_cards g where g.status = 'active' and g.balance > 0
              and (g.expires_at at time zone 'Europe/Zurich')::date between p_from and p_to and g.expires_at <= now()),
    'outstanding', (select coalesce(sum(g.balance), 0) from public.gift_cards g where g.status = 'active' and g.expires_at > now()),
    'outstandingCount', (select count(*) from public.gift_cards g where g.status = 'active' and g.expires_at > now() and g.balance > 0)
  );
$$;

-- ── Liste : offered + paymentMethod ─────────────────────────────────────
create or replace function public.admin_gift_card_list(p_search text default null, p_status text default 'all')
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $$
  select coalesce(jsonb_agg(x order by (x ->> 'paidAt') desc nulls last, x ->> 'createdAt' desc), '[]'::jsonb) from (
    select jsonb_build_object(
      'id', g.id, 'code', g.code, 'initialAmount', g.initial_amount, 'balance', g.balance, 'status', g.status, 'source', g.source,
      'buyerName', g.buyer_name, 'buyerEmail', g.buyer_email, 'recipientName', g.recipient_name, 'message', g.message, 'note', g.note,
      'lang', g.lang, 'kind', g.kind, 'workshopType', g.workshop_type, 'workshopPlaces', g.workshop_places, 'paidAt', g.paid_at, 'expiresAt', g.expires_at, 'createdAt', g.created_at, 'createdBy', g.created_by,
      'offered', g.offered, 'paymentMethod', g.payment_method,
      'emailStatus', g.email_status, 'emailSentAt', g.email_sent_at,
      'expired', g.expires_at is not null and g.expires_at <= now(),
      'uses', coalesce((
        select jsonb_agg(jsonb_build_object(
          'orderId', r.order_id, 'orderNumber', o.order_number, 'amount', r.amount, 'recredited', r.recredited_amount,
          'status', r.status, 'at', coalesce(r.consumed_at, r.created_at),
          'customer', nullif(btrim(coalesce(o.first_name, '') || ' ' || coalesce(o.last_name, '')), '')) order by r.created_at)
        from public.gift_card_reservations r left join public.orders o on o.id = r.order_id
        where r.gift_card_id = g.id and r.status <> 'released'), '[]'::jsonb),
      'events', coalesce((
        select jsonb_agg(jsonb_build_object('action', e.action, 'amount', e.amount, 'orderId', e.order_id, 'detail', e.detail, 'actor', e.actor, 'at', e.created_at) order by e.created_at)
        from public.gift_card_events e where e.gift_card_id = g.id), '[]'::jsonb)
    ) as x
    from public.gift_cards g
    where g.status in ('active', 'disabled')
      and (p_search is null or btrim(p_search) = ''
           or g.code ilike '%' || btrim(p_search) || '%'
           or g.buyer_name ilike '%' || btrim(p_search) || '%'
           or coalesce(g.buyer_email, '') ilike '%' || btrim(p_search) || '%'
           or coalesce(g.recipient_name, '') ilike '%' || btrim(p_search) || '%')
      and (coalesce(p_status, 'all') = 'all'
           or (p_status = 'active' and g.status = 'active' and g.expires_at > now() and g.balance > 0)
           or (p_status = 'used' and g.status = 'active' and g.balance <= 0)
           or (p_status = 'expired' and g.status = 'active' and g.expires_at <= now() and g.balance > 0)
           or (p_status = 'disabled' and g.status = 'disabled'))
    limit 500
  ) t;
$$;

-- Service role seulement (comme toutes les fonctions des bons cadeaux).
do $$
declare f text;
begin
  foreach f in array array[
    'public.gift_card_create_manual(text, numeric, text, text, text, text, text, integer, text, text, text, text, integer, boolean, text)',
    'public.gift_card_set_offered(uuid, boolean, text, text)',
    'public.admin_gift_card_summary(date, date)',
    'public.admin_gift_card_list(text, text)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
