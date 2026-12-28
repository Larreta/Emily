-- Instala una función nueva de solo lectura para el respaldo integral.
begin;
create or replace function public.emily_backup_snapshot_v26()
returns text language plpgsql stable security definer set search_path='' set timezone='UTC' as $fn$
declare
 names constant text[]:=array['emily_state','emily_products','emily_theme','emily_orders','emily_order_events','emily_costs','emily_sale_costs','emily_restock_minimums','emily_suppliers','emily_product_suppliers','emily_purchases','emily_expenses','emily_movements','emily_crm_permissions','emily_crm_permission_events','emily_cash_shifts','emily_cash_entries','emily_cash_requests','emily_promotions','emily_quotes','emily_product_gallery'];
 seqs constant text[]:=array['emily_orders','emily_order_events','emily_suppliers','emily_purchases','emily_expenses','emily_movements','emily_crm_permission_events','emily_cash_shifts','emily_cash_entries','emily_quotes'];
 internals constant text[]:=array['cash_test_archive','cash_test_order_requests','operations_reset_archive','operations_reset_clients','operations_reset_keys','order_email'];
 n text; v jsonb; payload jsonb:='{}'; counts jsonb:='{}'; private_payload jsonb:='{}'; private_counts jsonb:='{}'; seq_data jsonb:='{}'; last_id bigint; called boolean; media jsonb; result text;
begin
 if public.emily_my_role() is distinct from 'admin' then raise exception 'Solo administración puede crear el respaldo.' using errcode='42501'; end if;
 if exists(select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace ns on ns.oid=c.relnamespace
 where ns.nspname='public' and c.relkind in ('r','p') and left(c.relname,6)='emily_' and not(c.relname=any(names||array['emily_admins']))) then raise exception 'Hay tablas nuevas sin incluir. Actualiza el respaldo.'; end if;
 if exists(select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace ns on ns.oid=c.relnamespace
 where ns.nspname='emily_internal' and c.relkind in ('r','p') and not(c.relname=any(internals))) then raise exception 'Hay tablas internas nuevas sin incluir. Actualiza el respaldo.'; end if;
 foreach n in array names loop
  execute format('select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text collate "C"),''[]''::jsonb) from public.%I t',n) into v;
  payload:=payload||jsonb_build_object(n,v); counts:=counts||jsonb_build_object(n,jsonb_array_length(v));
 end loop;
 foreach n in array internals loop
  execute format('select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text collate "C"),''[]''::jsonb) from emily_internal.%I t',n) into v;
  private_payload:=private_payload||jsonb_build_object(n,v); private_counts:=private_counts||jsonb_build_object(n,jsonb_array_length(v));
 end loop;
 foreach n in array seqs loop
  execute format('select last_value,is_called from public.%I',n||'_id_seq') into last_id,called;
  seq_data:=seq_data||jsonb_build_object(n,jsonb_build_object('last_value',last_id::text,'is_called',called));
 end loop;
 if jsonb_array_length(payload->'emily_state')<>1 or jsonb_array_length(payload->'emily_theme')<>1 then raise exception 'Configuración incompleta.';end if;
 -- Only referenced gallery media, never unrelated storage or credentials.
 if exists(select 1 from public.emily_product_gallery g cross join lateral jsonb_array_elements(g.items) i
 left join storage.objects o on o.bucket_id='emily-product-media' and o.name=i->>'path'
 where o.id is null or coalesce(o.metadata->>'size','') !~ '^[0-9]+$' or
 coalesce(o.metadata->>'mimetype','') not in ('image/jpeg','video/mp4')) then
 raise exception 'Hay archivos de galería ausentes o inválidos. No se creó una copia parcial.';end if;
 select coalesce(jsonb_agg(jsonb_build_object('path',name,'size',size,'mime',mime) order by name),'[]'::jsonb) into media
 from (select distinct o.name,(o.metadata->>'size')::bigint size,o.metadata->>'mimetype' mime
 from public.emily_product_gallery g cross join lateral jsonb_array_elements(g.items) i
 join storage.objects o on o.bucket_id='emily-product-media' and o.name=i->>'path') m;
 result:=jsonb_build_object('format','emily-business-backup','schema_version',26,'created_at',statement_timestamp(),'tables',payload,'counts',counts,'sequences',seq_data,'internal_tables',private_payload,'internal_counts',private_counts,'media',media)::text;
 if octet_length(result)>64*1024*1024 then raise exception 'Los registros exceden 64 MiB. No se creó una copia parcial.';end if;
 return result;
end $fn$;
revoke all on function public.emily_backup_snapshot_v26() from public,anon,authenticated;
grant execute on function public.emily_backup_snapshot_v26() to authenticated;
commit;
notify pgrst,'reload schema';
