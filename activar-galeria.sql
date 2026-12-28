-- Emily: instala las galerías en un proyecto NUEVO tras recuperar el catálogo.
begin;
create table if not exists public.emily_product_gallery (
 sku text not null primary key check(sku ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$'),
 product_name text not null, version bigint not null default 1 check(version>0),
 items jsonb not null default '[]'::jsonb check(jsonb_typeof(items)='array' and jsonb_array_length(items)<=10),
 cover_path text, updated_at timestamptz not null default now()
);
alter table public.emily_product_gallery enable row level security;
revoke all on public.emily_product_gallery from public,anon,authenticated;
grant select on public.emily_product_gallery to anon,authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('emily-product-media','emily-product-media',true,10485760,array['image/jpeg','video/mp4'])
on conflict(id) do nothing;
drop policy if exists "emily_gallery_admin_read" on public.emily_product_gallery;
create policy "emily_gallery_admin_read" ON public.emily_product_gallery AS PERMISSIVE FOR SELECT TO authenticated USING ((( SELECT emily_my_role() AS emily_my_role) = 'admin'::text));
drop policy if exists "emily_gallery_public_read" on public.emily_product_gallery;
create policy "emily_gallery_public_read" ON public.emily_product_gallery AS PERMISSIVE FOR SELECT TO anon,authenticated USING ((EXISTS ( SELECT 1
   FROM emily_products p
  WHERE ((p.sku = emily_product_gallery.sku) AND ((p.data ->> 'nombre'::text) = emily_product_gallery.product_name)))));
drop policy if exists "emily_gallery_storage_admin_select" on storage.objects;
create policy "emily_gallery_storage_admin_select" ON storage.objects AS PERMISSIVE FOR SELECT TO authenticated USING (((bucket_id = 'emily-product-media'::text) AND (( SELECT emily_my_role() AS emily_my_role) = 'admin'::text)));
drop policy if exists "emily_gallery_storage_delete_unused" on storage.objects;
create policy "emily_gallery_storage_delete_unused" ON storage.objects AS PERMISSIVE FOR DELETE TO authenticated USING (((bucket_id = 'emily-product-media'::text) AND (( SELECT emily_my_role() AS emily_my_role) = 'admin'::text) AND (NOT (EXISTS ( SELECT 1
   FROM (emily_product_gallery g
     CROSS JOIN LATERAL jsonb_array_elements(g.items) i(value))
  WHERE ((i.value ->> 'path'::text) = objects.name))))));
drop policy if exists "emily_gallery_storage_insert" on storage.objects;
create policy "emily_gallery_storage_insert" ON storage.objects AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (((bucket_id = 'emily-product-media'::text) AND (( SELECT emily_my_role() AS emily_my_role) = 'admin'::text) AND (name ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|mp4)$'::text) AND (EXISTS ( SELECT 1
   FROM emily_products p
  WHERE (p.sku = split_part(objects.name, '/'::text, 1))))));
CREATE OR REPLACE FUNCTION public.emily_gallery_save(p_sku text, p_product_name text, p_version bigint, p_items jsonb, p_cover text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  row_version bigint;
  current_name text;
  item jsonb;
  item_path text;
  item_kind text;
  photos int:=0;
  videos int:=0;
  seen text[]:='{}';
  row_result public.emily_product_gallery%rowtype;
begin
  if public.emily_my_role() is distinct from 'admin' then raise exception 'Solo administración puede modificar la galería.'; end if;
  if p_sku is null or p_sku !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$' or p_version is null or p_version<0 then raise exception 'Referencia o versión inválida.'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_sku,2311));
  select data->>'nombre' into current_name from public.emily_products where sku=p_sku;
  if current_name is null or current_name is distinct from p_product_name then raise exception 'El producto cambió o no está publicado. Actualiza el catálogo.'; end if;
  select version into row_version from public.emily_product_gallery where sku=p_sku for update;
  if coalesce(row_version,0)<>p_version then raise exception 'Otra sesión actualizó esta galería. Vuelve a abrirla antes de guardar.'; end if;
  if p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)>10 then raise exception 'Máximo 8 fotografías y 2 videos.'; end if;
  for item in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(item)<>'object' or (item - 'path' - 'type')<>'{}'::jsonb then raise exception 'Archivo inválido.'; end if;
    item_path:=item->>'path'; item_kind:=item->>'type';
    if item_path is null or item_kind is null or item_kind not in ('image','video') or split_part(item_path,'/',1)<>p_sku
      or item_path !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|mp4)$'
      or item_path=any(seen) then raise exception 'Archivo inválido o duplicado.'; end if;
    if item_kind='image' then
      photos:=photos+1;
      if right(item_path,4)<>'.jpg' then raise exception 'Formato de fotografía inválido.'; end if;
    else
      videos:=videos+1;
      if right(item_path,4)<>'.mp4' then raise exception 'Formato de video inválido.'; end if;
    end if;
    if not exists(select 1 from storage.objects o where o.bucket_id='emily-product-media' and o.name=item_path
      and o.metadata->>'mimetype'=case item_kind when 'image' then 'image/jpeg' else 'video/mp4' end)
      then raise exception 'Falta un archivo o su formato no coincide. Reintenta la carga.'; end if;
    seen:=array_append(seen,item_path);
  end loop;
  if photos>8 or videos>2 then raise exception 'Máximo 8 fotografías y 2 videos.'; end if;
  if p_cover is not null and not exists(select 1 from jsonb_array_elements(p_items) i where i->>'path'=p_cover and i->>'type'='image') then raise exception 'La portada debe ser una fotografía de la galería.'; end if;
  insert into public.emily_product_gallery(sku,product_name,version,items,cover_path)
  values(p_sku,current_name,1,p_items,p_cover)
  on conflict(sku) do update set product_name=excluded.product_name,version=emily_product_gallery.version+1,items=excluded.items,cover_path=excluded.cover_path,updated_at=now()
  returning * into row_result;
  return to_jsonb(row_result);
end;
$function$;
revoke all on function public.emily_gallery_save(text,text,bigint,jsonb,text) from public,anon,authenticated;
grant execute on function public.emily_gallery_save(text,text,bigint,jsonb,text) to authenticated;
commit;
notify pgrst,'reload schema';
