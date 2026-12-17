-- Étapes Monter et Froster (03.12.2026, Mel) — avant Déco, sur tous les gâteaux.
--
-- Ordre : Monter → Froster → Déco → Texte → Extra → Emballé → Donné.
-- Monter / Froster → in_progress (comme Déco).
-- Stock (F15) : désormais pris au cochage de Monter (production_mark_done)
-- et proposé au retour au décochage de Monter (production_mark_undone) ;
-- Déco ne touche plus au stock. production_mark_done ne prend jamais deux
-- fois (préparation active → rejoué) : un gâteau dont le stock a été pris
-- au cochage de Déco avant ce changement ne perd rien en cochant Monter.
-- Lecture des gâteaux d'avant F42 (étapes vides) : Monter et Froster cochés
-- avec le reste. Aucune donnée existante n'est réécrite.

begin;

create or replace function public.production_effective_steps(p_steps jsonb, p_status text)
returns jsonb language sql immutable set search_path to '' as $$
  select case
    when coalesce(p_steps, '{}'::jsonb) <> '{}'::jsonb then p_steps
    when p_status in ('completed', 'ready_for_pickup') then
      jsonb_build_object('monter', '{"legacy": true}'::jsonb, 'froster', '{"legacy": true}'::jsonb,
                         'deco', '{"legacy": true}'::jsonb, 'texte', '{"legacy": true}'::jsonb,
                         'extra', '{"legacy": true}'::jsonb, 'emballe', '{"legacy": true}'::jsonb)
    when p_status in ('delivered', 'picked_up') then
      jsonb_build_object('monter', '{"legacy": true}'::jsonb, 'froster', '{"legacy": true}'::jsonb,
                         'deco', '{"legacy": true}'::jsonb, 'texte', '{"legacy": true}'::jsonb,
                         'extra', '{"legacy": true}'::jsonb, 'emballe', '{"legacy": true}'::jsonb,
                         'donne', '{"legacy": true}'::jsonb)
    else '{}'::jsonb
  end;
$$;

create or replace function public.production_status_from_steps(p_steps jsonb, p_delivery boolean)
returns text language sql immutable set search_path to '' as $$
  select case
    when p_steps ? 'donne' then case when p_delivery then 'delivered' else 'picked_up' end
    when p_steps ? 'emballe' then 'ready_for_pickup'
    when p_steps ?| array['monter', 'froster', 'deco', 'texte', 'extra'] then 'in_progress'
    else 'to_assign'
  end;
$$;

create or replace function public.production_set_step(p_item uuid, p_step text, p_on boolean, p_by text, p_delivery boolean,
  p_mode text default 'fresh', p_needs jsonb default '[]'::jsonb, p_unknown integer default 0,
  p_return jsonb default '[]'::jsonb, p_note text default null)
returns jsonb language plpgsql set search_path to '' as $function$
declare
  v_item public.order_items;
  v_steps jsonb;
  v_status text;
  v_stock jsonb := null;
begin
  if p_step not in ('monter', 'froster', 'deco', 'texte', 'extra', 'emballe', 'donne') then
    raise exception 'Étape invalide' using errcode = 'P0001';
  end if;
  select * into v_item from public.order_items where id = p_item for update;
  if not found then raise exception 'Article introuvable' using errcode = 'P0002'; end if;
  if v_item.product = 'workshop' then raise exception 'Les workshops n''ont pas d''étapes' using errcode = 'P0001'; end if;
  if v_item.production_status = 'cancelled' then raise exception 'Ce gâteau est annulé' using errcode = 'P0001'; end if;
  v_steps := public.production_effective_steps(v_item.production_steps, v_item.production_status::text);
  if p_on = (v_steps ? p_step) then
    return jsonb_build_object('steps', v_steps, 'productionStatus', v_item.production_status::text, 'replayed', true);
  end if;
  -- Lien stock (F15) : sur Monter (03.12.2026), plus sur Déco.
  if p_step = 'monter' then
    if p_on then
      v_stock := public.production_mark_done(p_item, coalesce(p_mode, 'fresh'), p_needs, p_unknown, p_by);
    else
      v_stock := public.production_mark_undone(p_item, p_return, p_note, p_by);
    end if;
  end if;
  if p_on then
    v_steps := v_steps || jsonb_build_object(p_step, jsonb_build_object('at', now(), 'by', p_by));
  else
    v_steps := v_steps - p_step;
  end if;
  v_status := public.production_status_from_steps(v_steps, coalesce(p_delivery, false));
  update public.order_items
     set production_steps = v_steps, production_status = v_status::public.production_status
   where id = p_item and production_status <> 'cancelled';
  return jsonb_build_object('steps', v_steps, 'productionStatus', v_status, 'stock', v_stock, 'replayed', false);
end $function$;

commit;
