-- F52 bis (27.12.2026, Mel) — « Reçu par » : quatrième choix « PostFinance
-- Bento » pour l'argent arrivé directement sur le compte PostFinance de Bento.
-- Rien à mettre au coffre pour ces paiements. Suivi seulement.

alter table public.payment_custody drop constraint if exists payment_custody_received_by_check;
alter table public.payment_custody add constraint payment_custody_received_by_check
  check (received_by in ('mel', 'eli', 'revolut', 'postfinance'));

create or replace function public._custody_receiver_from_note(p_note text)
returns text language sql immutable set search_path to 'public' as $$
  select case
    when p_note ~* 'reçu (directement )?sur (le compte )?postfinance' then 'postfinance'
    when p_note ~* 'directement sur (le )?revolut' then 'revolut'
    when p_note ~* 'reçu par mel\M' then 'mel'
    when p_note ~* 'reçu par eli\M' then 'eli'
    when p_note ~* '\mmel\M' and p_note !~* '\meli\M' then 'mel'
    when p_note ~* '\meli\M' and p_note !~* '\mmel\M' then 'eli'
  end
$$;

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
    if p_value is not null and p_value not in ('mel', 'eli', 'revolut', 'postfinance') then raise exception 'Reçu par : choix inconnu' using errcode = 'P0001'; end if;
    update public.payment_custody set received_by = p_value,
           on_revolut = on_revolut and p_value is distinct from 'postfinance',
           revolut_on = case when p_value is distinct from 'postfinance' then revolut_on end
     where source = p_source and source_id = p_id;
  elsif p_what = 'revolut' then
    if p_value = 'yes' then
      if v_old.received_by = 'postfinance' then raise exception 'Déjà reçu sur PostFinance Bento : rien à mettre au coffre' using errcode = 'P0001'; end if;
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
