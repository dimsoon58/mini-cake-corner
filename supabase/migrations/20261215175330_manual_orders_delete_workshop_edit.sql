-- Commandes manuelles (15.12.2026, Mel) :
--   1. « Supprimer la commande » : suppression LOGIQUE (rien n'est effacé).
--   2. Workshops modifiables sur une commande payée : les places de la
--      réservation suivent la ligne (participants, session), sous verrou.
--
-- Rien n'est remboursé automatiquement. Les paiements, factures et
-- l'historique restent en base.

-- ── 1. Suppression logique ───────────────────────────────────────────────
alter table public.orders
  add column if not exists deleted_at     timestamptz,
  add column if not exists deleted_by     text,
  add column if not exists deleted_reason text;

create index if not exists orders_deleted_at_idx on public.orders (deleted_at) where deleted_at is not null;

-- Supprime une commande créée depuis l'Admin. La commande passe « annulée »
-- (places de workshop libérées par le trigger existant, retirée de
-- Aujourd'hui / Production / Planning / Étiquettes), ses articles « annulés »,
-- ses liens de paiement et propositions fermés, puis elle est marquée
-- supprimée (cachée de la liste des commandes).
-- Paiement réel reçu : refus tant que p_confirm_paid n'est pas vrai ;
-- l'encaissé reste en compta, aucun remboursement n'est créé. La
-- proposition automatique de l'annulation (sync_cancel_decision) est
-- aussitôt annulée « à la main » : la Compta compte alors « 0 à rembourser »
-- (même règle F26 qu'une proposition annulée par Mel), l'argent reste vendu.
create or replace function public.manual_order_soft_delete(
  p_order_id uuid, p_by text, p_reason text, p_confirm_paid boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_order     public.orders%rowtype;
  v_collected numeric;
  v_seats     integer := 0;
  v_before    uuid[];
  v_dec       uuid;
  v_by        text := coalesce(nullif(btrim(coalesce(p_by, '')), ''), 'admin');
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Commande introuvable' using errcode = 'P0002'; end if;
  if v_order.created_via is distinct from 'admin' then
    raise exception 'Seules les commandes créées dans l''Admin se suppriment' using errcode = 'P0030';
  end if;
  if v_order.deleted_at is not null then
    return jsonb_build_object('deleted', true, 'already', true, 'deleted_at', v_order.deleted_at);
  end if;
  if coalesce((to_jsonb(v_order) ->> 'gift_card_amount')::numeric, 0) > 0
     or coalesce((to_jsonb(v_order) ->> 'reward_amount_used')::numeric, 0) > 0 then
    raise exception 'Commande payée en partie avec une carte cadeau ou la cagnotte : utilisez « Annuler la commande »' using errcode = 'P0031';
  end if;

  v_collected := greatest(coalesce(public.order_collected_amount(p_order_id), 0), coalesce(public._manual_order_paid_sum(p_order_id), 0));
  if v_collected > 0 and not coalesce(p_confirm_paid, false) then
    raise exception 'Cette commande a un paiement reçu (CHF %) : confirmez la suppression', v_collected using errcode = 'P0032';
  end if;

  select coalesce(sum(purchased_seats - cancelled_seats), 0) into v_seats
  from public.workshop_reservations
  where order_id = p_order_id and status in ('pending', 'confirmed', 'partially_cancelled');

  select coalesce(array_agg(id), '{}') into v_before
  from public.order_refund_decisions where order_id = p_order_id;

  update public.orders
  set deleted_at = now(), deleted_by = v_by,
      deleted_reason = nullif(btrim(coalesce(p_reason, '')), ''),
      is_draft = false
  where id = p_order_id;

  if v_order.order_validation is distinct from 'cancelled' then
    update public.orders
    set order_validation = 'cancelled', cancelled_at = coalesce(cancelled_at, now())
    where id = p_order_id;
  end if;
  -- Brouillon ou commande jamais validée : les places sont fermées quand même.
  update public.workshop_reservations
  set status = 'cancelled', updated_at = now()
  where order_id = p_order_id and status in ('pending', 'confirmed', 'partially_cancelled');

  update public.order_items
  set production_status = 'cancelled'
  where order_id = p_order_id and production_status is distinct from 'cancelled';

  -- Aucun remboursement : les propositions créées par cette annulation sont annulées.
  for v_dec in
    select id from public.order_refund_decisions
    where order_id = p_order_id and voided_at is null and source = 'admin_cancel'
      and decided_by = 'system' and not (id = any (v_before))
  loop
    perform public.void_refund_decision(v_dec, 'Commande supprimée : montant gardé, aucun remboursement', v_by);
  end loop;

  update public.order_payment_links
  set status = 'disabled', disabled_at = now(), disabled_by = v_by,
      disabled_reason = 'Commande supprimée'
  where order_id = p_order_id and status = 'active';

  update public.order_edit_proposals
  set status = 'withdrawn', updated_at = now()
  where order_id = p_order_id and status = 'proposed';

  return jsonb_build_object('deleted', true, 'already', false, 'collected', v_collected, 'seats_released', v_seats);
end;
$function$;

revoke all on function public.manual_order_soft_delete(uuid, text, text, boolean) from public, anon, authenticated;
grant execute on function public.manual_order_soft_delete(uuid, text, text, boolean) to service_role;

-- ── 2. Places de workshop d'une commande modifiée ────────────────────────
-- Après la modification d'une commande payée, chaque réservation suit sa
-- ligne : session (date, heure, type), nombre de participants (places
-- annulées gardées à part), note. Une nouvelle ligne de workshop reçoit sa
-- réservation (confirmée, la commande est déjà payée). Sous verrou des
-- sessions : jamais plus de places que la capacité (P0004), jamais une
-- nouvelle session fermée (P0003). Le prix n'est PAS touché ici (il vient de
-- la modification elle-même : places offertes comprises).
create or replace function public.workshop_reservations_resync(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_sid      text;
  v_item     record;
  v_res      public.workshop_reservations%rowtype;
  v_sess     public.workshop_sessions%rowtype;
  v_occupied integer;
  v_changed  integer := 0;
  v_created  integer := 0;
  v_ref      text;
  v_status   text;
begin
  perform 1 from public.orders where id = p_order_id for update;
  if not found then raise exception 'Commande introuvable' using errcode = 'P0002'; end if;

  -- Sessions des lignes ET des réservations actuelles, toujours dans le même ordre.
  for v_sid in
    select s from (
      select oi.workshop_session_id as s from public.order_items oi
      where oi.order_id = p_order_id and oi.product = 'workshop' and oi.workshop_session_id is not null
      union
      select wr.workshop_session_id from public.workshop_reservations wr where wr.order_id = p_order_id
    ) x order by 1
  loop
    perform 1 from public.workshop_sessions where id = v_sid for update;
  end loop;

  for v_item in
    select oi.* from public.order_items oi
    where oi.order_id = p_order_id and oi.product = 'workshop'
      and oi.production_status is distinct from 'cancelled'
    order by oi.id
  loop
    if v_item.workshop_session_id is null or coalesce(v_item.workshop_participants, 0) < 1 then
      raise exception 'Workshop sans session ou sans participant' using errcode = 'P0001';
    end if;
    select * into v_sess from public.workshop_sessions where id = v_item.workshop_session_id;
    if not found then raise exception 'Session de workshop inconnue : %', v_item.workshop_session_id using errcode = 'P0002'; end if;

    select * into v_res from public.workshop_reservations where order_item_id = v_item.id;

    if found then
      if v_res.status in ('cancelled', 'rejected') then continue; end if;
      if v_res.workshop_session_id = v_item.workshop_session_id
         and v_res.purchased_seats - v_res.cancelled_seats = v_item.workshop_participants
         and v_res.item_comment is not distinct from nullif(btrim(coalesce(v_item.item_comment, '')), '')
         and v_res.has_minor = coalesce(v_item.workshop_has_minor, false) then
        continue;
      end if;
      if v_res.workshop_session_id <> v_item.workshop_session_id and not v_sess.is_open then
        raise exception 'La session % est fermée', v_item.workshop_session_id using errcode = 'P0003';
      end if;
      if v_res.workshop_session_id <> v_item.workshop_session_id
         or v_item.workshop_participants > v_res.purchased_seats - v_res.cancelled_seats then
        select coalesce(sum(wr.purchased_seats - wr.cancelled_seats), 0) into v_occupied
        from public.workshop_reservations wr
        where wr.workshop_session_id = v_item.workshop_session_id
          and wr.status in ('pending', 'confirmed', 'partially_cancelled')
          and wr.id <> v_res.id;
        if v_occupied + v_item.workshop_participants > v_sess.max_capacity then
          raise exception 'Session % complète : % places prises, % demandées, % au maximum',
            v_item.workshop_session_id, v_occupied, v_item.workshop_participants, v_sess.max_capacity using errcode = 'P0004';
        end if;
      end if;
      update public.workshop_reservations
      set workshop_session_id = v_item.workshop_session_id,
          workshop_type       = v_sess.workshop_type,
          purchased_seats     = v_item.workshop_participants + cancelled_seats,
          unit_price          = case when workshop_session_id = v_item.workshop_session_id then unit_price else v_sess.unit_price end,
          item_comment        = nullif(btrim(coalesce(v_item.item_comment, '')), ''),
          has_minor           = coalesce(v_item.workshop_has_minor, false),
          minor_consent_confirmed = coalesce(v_item.workshop_minor_consent_confirmed, false),
          updated_at          = now()
      where id = v_res.id;
      v_changed := v_changed + 1;
    else
      -- Nouvelle ligne de workshop sur une commande déjà payée.
      if not v_sess.is_open then
        raise exception 'La session % est fermée', v_item.workshop_session_id using errcode = 'P0003';
      end if;
      if coalesce(v_item.workshop_has_minor, false) and not coalesce(v_item.workshop_minor_consent_confirmed, false) then
        raise exception 'Participant mineur sans accord du représentant légal' using errcode = 'P0007';
      end if;
      select coalesce(sum(wr.purchased_seats - wr.cancelled_seats), 0) into v_occupied
      from public.workshop_reservations wr
      where wr.workshop_session_id = v_item.workshop_session_id
        and wr.status in ('pending', 'confirmed', 'partially_cancelled');
      if v_occupied + v_item.workshop_participants > v_sess.max_capacity then
        raise exception 'Session % complète : % places prises, % demandées, % au maximum',
          v_item.workshop_session_id, v_occupied, v_item.workshop_participants, v_sess.max_capacity using errcode = 'P0004';
      end if;
      -- Même statut que les autres places de la commande (confirmées si elle est acceptée).
      select case when exists (select 1 from public.workshop_reservations w where w.order_id = p_order_id and w.status = 'pending')
                    or (select o.order_validation from public.orders o where o.id = p_order_id) = 'pending'
                  then 'pending' else 'confirmed' end into v_status;
      v_ref := public.generate_workshop_reference();
      insert into public.workshop_reservations (
        workshop_reference, order_id, order_item_id, workshop_session_id, workshop_type,
        purchased_seats, unit_price, item_comment, has_minor, minor_consent_confirmed, status, reward_amount_used
      ) values (
        v_ref, p_order_id, v_item.id, v_item.workshop_session_id, v_sess.workshop_type,
        v_item.workshop_participants, v_sess.unit_price, nullif(btrim(coalesce(v_item.item_comment, '')), ''),
        coalesce(v_item.workshop_has_minor, false), coalesce(v_item.workshop_minor_consent_confirmed, false), v_status, 0
      );
      update public.order_items set workshop_reference = v_ref where id = v_item.id;
      v_created := v_created + 1;
    end if;
  end loop;

  return jsonb_build_object('changed', v_changed, 'created', v_created);
end;
$function$;

revoke all on function public.workshop_reservations_resync(uuid) from public, anon, authenticated;
grant execute on function public.workshop_reservations_resync(uuid) to service_role;
