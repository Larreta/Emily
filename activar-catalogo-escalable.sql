-- Emily: only additive read infrastructure. Existing product/operation records are untouched.
begin;
create or replace function public.emily_catalog_normalize_v1(s text)
returns text language sql immutable parallel safe set search_path='' as $$
 select translate(lower(coalesce(s,'')),'áàäâãéèëêíìïîóòöôõúùüûñç','aaaaaeeeeiiiiooooouuuunc')
$$;
create or replace function public.emily_catalog_search_v1(p jsonb)
returns text language sql immutable parallel safe set search_path='' as $$
 select public.emily_catalog_normalize_v1(coalesce(p->>'nombre','')||' '||coalesce(p->>'categoria','')||' '||coalesce(p->>'tipo','')||' '||coalesce(p->>'publico','')||' '||coalesce(p->>'colores',p->>'color','')||' '||coalesce(p->>'detalle','')||' '||coalesce(p->>'id','')||' '||coalesce(p->>'codigoQR','')||' '||coalesce(p->>'codigoBarras',''))
$$;
create index if not exists emily_cat_category_position_v1 on public.emily_products ((data->>'categoria'),position);
create index if not exists emily_cat_category_type_position_v1 on public.emily_products ((data->>'categoria'),(data->>'tipo'),position);
create index if not exists emily_cat_gender_position_v1 on public.emily_products ((data->>'publico'),position);
create index if not exists emily_cat_name_position_v1 on public.emily_products (public.emily_catalog_normalize_v1(data->>'nombre'),position);
create extension if not exists pg_trgm with schema extensions;
do $$ declare schema_name text; begin
 select n.nspname into schema_name from pg_extension e join pg_namespace n on n.oid=e.extnamespace where e.extname='pg_trgm';
 execute format('create index if not exists emily_cat_search_v1 on public.emily_products using gin (public.emily_catalog_search_v1(data) %I.gin_trgm_ops)',schema_name);
end $$;
create or replace function public.emily_catalog_meta_v1()
returns jsonb language sql stable security invoker set search_path='' as $$
 with cats as (
  select data->>'categoria' category, count(*) n, min(position) first_pos, array_agg(distinct data->>'tipo') types
  from public.emily_products group by data->>'categoria'
 ), s as(select version,initialized,demo from public.emily_state where id=1)
 select jsonb_build_object('version',s.version,'initialized',s.initialized,'demo',s.demo,
 'total',coalesce((select sum(n) from cats),0),
 'categories',coalesce((select jsonb_agg(jsonb_build_object('name',c.category,'count',c.n,'types',c.types,'cover',p.data) order by c.first_pos)
 from cats c join public.emily_products p on p.position=c.first_pos),'[]'::jsonb)) from s
$$;
create or replace function public.emily_catalog_page_v1(p_filters jsonb,p_cursor jsonb,p_cart jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  g text:=coalesce(p_filters->>'gender','Todos'); c text:=coalesce(p_filters->>'category','Todos');
  t text:=coalesce(p_filters->>'type','Todos'); q text:=public.emily_catalog_normalize_v1(left(coalesce(p_filters->>'search',''),160));
  a text:=coalesce(p_filters->>'availability','Todos'); lo integer:=least(1000000,greatest(0,coalesce((p_filters->>'low')::integer,3)));
  s text:=coalesce(p_filters->>'sort','featured');
  expr text; cur_expr text; ord text; predicate text; query text; r record;
  result jsonb:='[]'; cursor_out jsonb:=null; n integer:=0; more boolean:=false; v bigint;
begin
 if length(g)>160 or length(c)>160 or length(t)>160 or jsonb_typeof(coalesce(p_cart,'{}'))<>'object' or length(p_cart::text)>65536 then raise exception 'Filtros inválidos'; end if;
 select version into v from public.emily_state where id=1;
 if s='name' then
  expr:='public.emily_catalog_normalize_v1(data->>''nombre'')';cur_expr:='($8->>''value'')';ord:='asc';
 elsif s in ('priceAsc','priceDesc') then
  expr:='(public.emily_effective_price(data)->>''price'')::numeric';cur_expr:='($8->>''value'')::numeric';ord:=case when s='priceDesc' then 'desc' else 'asc' end;
 else
  expr:='position';cur_expr:='($8->>''value'')::bigint';ord:='asc';
 end if;
 predicate:=format('($8 is null or (%s %s %s) or (%s = %s and position > ($8->>''position'')::bigint))',expr,case when ord='desc' then '<' else '>' end,cur_expr,expr,cur_expr);
 query:=format('select data,position,(%s)::text as sortval from public.emily_products where
 ($1=''Todos'' or data->>''publico'' in ($1,''Unisex'')) and ($2=''Todos'' or data->>''categoria''=$2)
 and ($3=''Todos'' or data->>''tipo''=$3)
 and ($4='''' or public.emily_catalog_search_v1(data) like ''%%''||replace(replace(replace($4,chr(92),chr(92)||chr(92)),''%%'',chr(92)||''%%''),''_'',chr(92)||''_'')||''%%'' escape chr(92))
 and ($5=''Todos'' or case $5 when ''Disponible'' then greatest(0,coalesce((data->>''stock'')::numeric,0)-coalesce(($7->>sku)::numeric,0))>0
 when ''Pocas'' then greatest(0,coalesce((data->>''stock'')::numeric,0)-coalesce(($7->>sku)::numeric,0)) between 1 and $6
 when ''Agotado'' then greatest(0,coalesce((data->>''stock'')::numeric,0)-coalesce(($7->>sku)::numeric,0))=0 else false end)
 and %s order by %s %s,position asc limit 13',expr,predicate,expr,ord);
 for r in execute query using g,c,t,q,a,lo,coalesce(p_cart,'{}'::jsonb),p_cursor loop
  if n=12 then more:=true;exit;end if;
  n:=n+1;result:=result||jsonb_build_array(r.data);
  cursor_out:=jsonb_build_object('value',r.sortval,'position',r.position);
 end loop;
 return jsonb_build_object('version',v,'items',result,'next',case when more then cursor_out else null end);
end $$;
revoke all on function public.emily_catalog_meta_v1(),public.emily_catalog_page_v1(jsonb,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.emily_catalog_meta_v1(),public.emily_catalog_page_v1(jsonb,jsonb,jsonb) to anon,authenticated;
commit;
