-- Emily: instalación aditiva. No cambia ningún artículo ni operación existente.
begin;
create or replace function public.emily_ref_key_v1(s text) returns text
language sql immutable parallel safe set search_path='' as $$
 select case when btrim(coalesce(s,'')) ~ '^([0-9]{8}|[0-9]{12,14})$'
 then ltrim(btrim(s),'0') else upper(btrim(coalesce(s,''))) end
$$;
create or replace function public.emily_active_refs_v1(p jsonb) returns text[]
language sql immutable parallel safe set search_path='' as $$
 select array(select distinct public.emily_ref_key_v1(x) from unnest(array[p->>'id',p->>'codigoQR',p->>'codigoBarras']) x where btrim(coalesce(x,''))<>'')
$$;
create or replace function public.emily_retired_refs_v1(p jsonb) returns text[]
language sql immutable parallel safe set search_path='' as $$
 select array(select distinct public.emily_ref_key_v1(x) from jsonb_array_elements_text(case when jsonb_typeof(p->'retiredReferences')='array' then p->'retiredReferences' else '[]'::jsonb end) x where btrim(coalesce(x,''))<>'')
$$;
create unique index if not exists emily_sku_case_v1 on public.emily_products(upper(sku));
create index if not exists emily_active_refs_idx_v1 on public.emily_products using gin(public.emily_active_refs_v1(data));
create index if not exists emily_retired_refs_idx_v1 on public.emily_products using gin(public.emily_retired_refs_v1(data));
create index if not exists emily_stock_position_v1 on public.emily_products (((data->>'stock')::numeric),position);
create or replace function public.emily_admin_meta_v1(p_low integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r jsonb; s record;
begin
 perform public.emily_require_role(array['inventory','seller','cashier']);
 select version,initialized,demo into s from public.emily_state where id=1;
 select jsonb_build_object('models',count(*),'units',coalesce(sum((data->>'stock')::numeric),0),
 'low',count(*) filter(where (data->>'stock')::numeric between 1 and greatest(0,p_low)),
 'out',count(*) filter(where (data->>'stock')::numeric=0),
 'categories',coalesce(jsonb_agg(distinct data->>'categoria'),'[]'::jsonb))
 into r from public.emily_products;
 return r||jsonb_build_object('version',s.version,'demo',s.demo,'initialized',s.initialized);
end $$;
create or replace function public.emily_admin_page_v1(p_search text,p_category text,p_availability text,p_low integer,p_after bigint,p_limit integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r jsonb; v bigint; k integer:=least(100,greatest(1,coalesce(p_limit,24)));
 q text:=public.emily_catalog_normalize_v1(left(coalesce(p_search,''),160));
begin
 perform public.emily_require_role(array['inventory','seller','cashier']);
 select version into v from public.emily_state where id=1;
 with page as (
 select position,data from public.emily_products
 where (p_after is null or position>p_after)
 and (coalesce(p_category,'')='' or data->>'categoria'=p_category)
 and (q='' or public.emily_catalog_search_v1(data) like '%'||replace(replace(replace(q,chr(92),chr(92)||chr(92)),'%',chr(92)||'%'),'_',chr(92)||'_')||'%' escape chr(92))
 and (coalesce(p_availability,'')='' or case p_availability when 'in' then (data->>'stock')::numeric>p_low when 'low' then (data->>'stock')::numeric between 1 and p_low when 'out' then (data->>'stock')::numeric=0 else false end)
 order by position limit k+1
 ), limited as(select * from page order by position limit k)
 select jsonb_build_object('items',coalesce((select jsonb_agg(data order by position) from limited),'[]'::jsonb),
 'next',case when (select count(*) from page)>k then (select max(position) from limited) else null end,'version',v) into r;
 return r;
end $$;
create or replace function public.emily_admin_lookup_v1(p_raw text,p_id text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r jsonb; v bigint; keys text[]; n integer;
begin
 perform public.emily_require_role(array['inventory','seller','cashier']);
 if length(coalesce(p_raw,''))>512 or length(coalesce(p_id,''))>512 then raise exception 'Código demasiado largo.'; end if;
 select version into v from public.emily_state where id=1;
 keys:=array(select distinct public.emily_ref_key_v1(x) from unnest(array[p_raw,p_id]) x where btrim(coalesce(x,''))<>'');
 if exists(select 1 from public.emily_products where public.emily_retired_refs_v1(data)&&keys) then return jsonb_build_object('retired',true,'version',v); end if;
 select count(*), min(sku) into n,p_id from (select sku from public.emily_products where public.emily_active_refs_v1(data)&&keys limit 2) s;
 if n>1 then raise exception 'Código ambiguo: pertenece a más de un producto.'; end if;
 select data into r from public.emily_products where sku=p_id and n=1;
 return jsonb_build_object('item',r,'retired',false,'version',v);
end $$;
create or replace function emily_access.validate_incremental_product_v1(p jsonb)
returns void language plpgsql immutable set search_path='' as $$
declare k text; a jsonb; im text; qr text;
begin
 if jsonb_typeof(p) is distinct from 'object' or coalesce(p->>'id','') !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$' then raise exception 'Referencia inválida.'; end if;
 foreach k in array array['nombre','categoria','tipo','publico','detalle','imagen','color'] loop
  if jsonb_typeof(p->k) is distinct from 'string' then raise exception 'Ficha de producto incompleta.'; end if;
 end loop;
 if btrim(p->>'nombre')='' or length(p->>'nombre')>160 or btrim(p->>'categoria')='' or length(p->>'categoria')>80
 or lower(p->>'categoria')='todos' or length(p->>'tipo')>80 or length(p->>'detalle')>1500
 or p->>'publico' not in ('Mujer','Hombre','Unisex') or jsonb_typeof(p->'precio') is distinct from 'number' then raise exception 'Ficha inválida.'; end if;
 if (p->>'precio')::numeric<0 or (p->>'precio')::numeric>99999999 or (p->>'precio')::numeric<>round((p->>'precio')::numeric,2) then raise exception 'Precio inválido.'; end if;
 foreach k in array array['tallas','colores'] loop
  a:=p->k;
  if jsonb_typeof(a) is distinct from 'array' or jsonb_array_length(a) not between 1 and 30 then raise exception 'Tallas/colores inválidos.'; end if;
  if exists(select 1 from jsonb_array_elements(a) z(x) where jsonb_typeof(x)<>'string' or length(btrim(x#>>'{}')) not between 1 and 80)
  or exists(select 1 from jsonb_array_elements(a) z(x) group by x having count(*)>1) then raise exception 'Tallas/colores inválidos.'; end if;
 end loop;
 if p->>'color' is distinct from p->'colores'->>0 then raise exception 'Color inválido.'; end if;
 im:=p->>'imagen';
 if length(im)>1500000 or (im<>'' and im !~* '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$'
 and im !~* '^https://[^[:space:]<>]+$' and (im !~* '^assets/[A-Za-z0-9_./%\-]+\.(jpg|jpeg|png|webp|avif)$' or strpos(im,'..')>0)) then raise exception 'Fotografía inválida.'; end if;
 qr:=p->>'codigoQR';
 if p ? 'codigoQR' and (jsonb_typeof(p->'codigoQR') is distinct from 'string' or length(qr)>512 or btrim(qr)='') then raise exception 'Código inválido.'; end if;
 perform emily_access.validate_stock(p);
end $$;
revoke all on function emily_access.validate_incremental_product_v1(jsonb) from public,anon,authenticated;
create or replace function public.emily_publish_patch_v1(expected_version bigint,p_changes jsonb,p_demo boolean,p_import boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v bigint; was_demo boolean; was_init boolean; r text; ch jsonb; p jsonb; old jsonb; old_id text; new_id text; pos bigint; new_pos bigint;
 refs text[]; retired text[]; added integer:=0; changed integer:=0; skipped jsonb:='[]'; n integer; meta_changed boolean;
begin
 perform public.emily_require_role(array['inventory']);
 r:=public.emily_my_role();
 if jsonb_typeof(p_changes) is distinct from 'array' or jsonb_array_length(p_changes)>50 or p_demo is null or p_import is null then raise exception 'Lote inválido (máximo 50 fichas).'; end if;
 if p_import and r<>'admin' then raise exception 'Importación reservada a administración.'; end if;
 select version,demo,initialized into v,was_demo,was_init from public.emily_state where id=1 for update;
 if v is distinct from expected_version or expected_version is null then raise exception 'El catálogo cambió en otra sesión.' using errcode='40001'; end if;
 if r='inventory' and (not was_init or was_demo or p_demo is distinct from was_demo) then raise exception 'Solo administración puede activar o cambiar la demostración.'; end if;
 if p_import and (not was_init or p_demo is distinct from was_demo) then raise exception 'Publica primero la configuración de tienda.'; end if;
 select coalesce(max(position),0) into new_pos from public.emily_products;
 for ch in select value from jsonb_array_elements(p_changes) loop
  p:=ch->'data'; old_id:=nullif(ch->>'old_id','');new_id:=p->>'id'; old:=null;pos:=null;
  if jsonb_typeof(p) is distinct from 'object' or coalesce(new_id,'') !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$' then raise exception 'Referencia inválida.'; end if;
  if p_import and old_id is not null then raise exception 'La importación solo agrega productos nuevos.'; end if;
  if old_id is not null then
   select data,position into old,pos from public.emily_products where sku=old_id;
   if not found then raise exception 'No existe el artículo anterior: %',old_id; end if;
  elsif p_import and exists(select 1 from public.emily_products where upper(sku)=upper(new_id)) then
   skipped:=skipped||jsonb_build_array(new_id);continue;
  end if;
  if old is not null and old=p then continue; end if;
  if r='inventory' and old is not null and (old_id<>new_id or (old-'stock'-'inventario') is distinct from (p-'stock'-'inventario') or jsonb_typeof(old->'inventario') is distinct from jsonb_typeof(p->'inventario')) then raise exception 'Inventario solo puede cambiar existencias de productos existentes.'; end if;
  if old is not null and (old-'stock'-'inventario') is not distinct from (p-'stock'-'inventario') then
   perform emily_access.validate_stock(p);
  else
   perform emily_access.validate_incremental_product_v1(p);
  end if;
  refs:=public.emily_active_refs_v1(p);retired:=public.emily_retired_refs_v1(p);
  if old is null and cardinality(retired)>0 then raise exception 'No se admiten referencias retiradas en altas nuevas: %',new_id; end if;
  if old is not null and old_id=new_id and coalesce(old->'retiredReferences','[]'::jsonb) is distinct from coalesce(p->'retiredReferences','[]'::jsonb) then raise exception 'No se pueden modificar las referencias retiradas.'; end if;
  if old is not null and old_id<>new_id then
   if r<>'admin' or not (retired @> public.emily_retired_refs_v1(old) and retired @> public.emily_active_refs_v1(old)) then raise exception 'El reemplazo debe retirar las referencias anteriores.'; end if;
  end if;
  if refs&&retired or exists(select 1 from public.emily_products x where x.sku is distinct from old_id and (public.emily_active_refs_v1(x.data)&&refs or public.emily_retired_refs_v1(x.data)&&refs or public.emily_active_refs_v1(x.data)&&retired)) then
   raise exception 'Referencia o código duplicado o retirado: %',new_id;
  end if;
  if not p_demo and (not was_demo or not was_init) then
   insert into public.emily_movements(sku,name,size,color,before_stock,after_stock,kind,actor)
   with prior as (select z.* from public.emily_stock_pools(old) z where old is not null),
   incoming as (select z.* from public.emily_stock_pools(p) z)
   select coalesce(n.sku,o.sku),coalesce(n.name,o.name),coalesce(n.size,o.size),coalesce(n.color,o.color),coalesce(o.units,0),coalesce(n.units,0),
   case when coalesce(n.units,0)>coalesce(o.units,0) then 'entry' else 'adjustment_out' end,auth.uid()
   from prior o full join incoming n using(sku,size,color) where coalesce(o.units,0)<>coalesce(n.units,0);
  end if;
  if old is null then
   new_pos:=new_pos+1; insert into public.emily_products(sku,position,data) values(new_id,new_pos,p);added:=added+1;
  elsif old_id=new_id then
   update public.emily_products set data=p where sku=old_id;changed:=changed+1;
  else
   -- Explicit replacement only. Do not touch costs, galleries or unrelated records.
   delete from public.emily_products where sku=old_id;
   insert into public.emily_products(sku,position,data) values(new_id,pos,p);changed:=changed+1;
  end if;
 end loop;
 if added+changed>0 or p_demo is distinct from was_demo or not was_init then
  update public.emily_state set version=version+1,initialized=true,demo=p_demo where id=1 returning version into v;
 end if;
 return jsonb_build_object('version',v,'added',added,'changed',changed,'skipped',skipped);
end $$;
revoke all on function public.emily_admin_meta_v1(integer),public.emily_admin_page_v1(text,text,text,integer,bigint,integer),public.emily_admin_lookup_v1(text,text),public.emily_publish_patch_v1(bigint,jsonb,boolean,boolean) from public,anon,authenticated;
grant execute on function public.emily_admin_meta_v1(integer),public.emily_admin_page_v1(text,text,text,integer,bigint,integer),public.emily_admin_lookup_v1(text,text),public.emily_publish_patch_v1(bigint,jsonb,boolean,boolean) to authenticated;
commit;
