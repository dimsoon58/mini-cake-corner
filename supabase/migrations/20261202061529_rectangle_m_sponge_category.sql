-- The Rectangle Cake M (02.12.2026) : génoise 25 × 30 cm comptée à part du
-- Rectangle L. Ajoute la catégorie de production « rectangle_m » au stock de
-- génoises et à la validation des unités (case « Fait » de la Production).
-- Aucune donnée existante n'est modifiée.

alter table public.production_stock drop constraint if exists production_stock_product_category_check;
alter table public.production_stock add constraint production_stock_product_category_check
  check (product_category = any (array['bento_round', 'bento_heart', 'medium_round', 'medium_heart',
    'large_round', 'large_heart', 'rectangle', 'rectangle_m', 'dot_cake']::text[]));

create or replace function public.production_units_list(p jsonb)
 returns table(base text, category text, units integer)
 language plpgsql
 immutable
 set search_path to ''
as $function$
begin
  if p is null or jsonb_typeof(p) <> 'array' then return; end if;
  return query
    select e ->> 'base', e ->> 'category', sum((e ->> 'units')::integer)::integer
    from jsonb_array_elements(p) e
    where coalesce((e ->> 'units')::integer, 0) > 0
    group by 1, 2;
  if exists (select 1 from jsonb_array_elements(p) e
             where (e ->> 'base') not in ('vanilla', 'chocolate', 'red_velvet', 'vanilla_gf', 'chocolate_gf', 'red_velvet_gf')
                or (e ->> 'category') not in ('bento_round', 'bento_heart', 'medium_round', 'medium_heart', 'large_round', 'large_heart', 'rectangle', 'rectangle_m', 'dot_cake')
                or (e ->> 'units') !~ '^[0-9]+$') then
    raise exception 'Génoise invalide' using errcode = 'P0001';
  end if;
end $function$;
