-- Emily: cotización de envío vinculada al pedido. No cobra ni reserva inventario.
begin;
create or replace function public.emily_save_shipping_quote(p_id bigint,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 o public.emily_orders%rowtype;
 cost numeric; shipping numeric; q jsonb; oc text; dc text; orig text; dest text; carrier text; duties text; expires timestamptz;
begin
 if public.emily_my_role() is distinct from 'admin' then raise exception 'Solo administración.' using errcode='42501'; end if;
 if p_id is null or p_id<1 or p_data is null or jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>3000
   or jsonb_typeof(p_data->'cost') is distinct from 'number' then raise exception 'Cotización inválida.'; end if;
 cost:=(p_data->>'cost')::numeric;
 if cost<0 or cost>94249999.05 or cost<>round(cost,2) then raise exception 'Revisa el costo del envío.'; end if;
 oc:=p_data->>'origin_country'; dc:=p_data->>'destination_country'; orig:=btrim(p_data->>'origin_city'); dest:=btrim(p_data->>'destination_city');
 carrier:=btrim(coalesce(p_data->>'carrier','')); duties:=p_data->>'duties';
 if coalesce(oc,'') !~ '^[A-Z]{2}$' or coalesce(dc,'') !~ '^[A-Z]{2}$'
   or coalesce(length(orig),0) not between 1 and 100 or coalesce(length(dest),0) not between 1 and 100
   or length(carrier)>100 or coalesce(duties,'') not in ('pending','included','buyer') then raise exception 'Completa los datos del envío.'; end if;
 select * into o from public.emily_orders where id=p_id for update;
 if not found then raise exception 'Pedido no encontrado.'; end if;
 if o.demo or o.status<>'pending' or jsonb_array_length(o.lines)=0 or coalesce(o.customer->>'channel','')<>''
   or o.customer->>'delivery' is distinct from 'Envío a domicilio' then raise exception 'Solo se cotizan pedidos web pendientes con artículos y envío.'; end if;
 shipping:=ceil(cost*100/0.9425)/100;
 if o.total+shipping>99999999.99 then raise exception 'Importe superior al límite de cotización.'; end if;
 expires:=now()+interval '48 hours';
 q:=jsonb_build_object('origin_country',oc,'destination_country',dc,'origin_city',orig,'destination_city',dest,'carrier',carrier,'duties',duties,
   'cost',cost,'products',o.total,'shipping',shipping,'total',o.total+shipping,'quoted_at',now(),'expires_at',expires,'currency','USD');
 update public.emily_orders set customer=jsonb_set(customer,'{shipping_quote}',q,true),updated_at=now() where id=p_id;
 insert into public.emily_order_events(order_id,action,actor) values(p_id,'shipping_quoted',auth.uid());
 return q;
end $$;
revoke all on function public.emily_save_shipping_quote(bigint,jsonb) from public,anon,authenticated;
grant execute on function public.emily_save_shipping_quote(bigint,jsonb) to authenticated;

-- Conserva la comprobación existente del código UUID privado.
-- Solo expone los importes públicos de una cotización vigente, nunca costo interno o datos personales.
create or replace function public.emily_track_order(p_id bigint,p_code text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r jsonb; o public.emily_orders%rowtype; q jsonb;
begin
 if p_id is null or p_id<1 or p_code is null or length(p_code)<>36 or lower(p_code) !~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
  return jsonb_build_object('found',false);
 end if;
 select * into o from public.emily_orders where id=p_id and demo=false and coalesce(customer->>'channel','')='' and customer->>'tracking_code'=lower(p_code);
 if not found then return jsonb_build_object('found',false); end if;
 r:=jsonb_build_object('found',true,'id',o.id,'status',o.status,'updated_at',o.updated_at);
 q:=o.customer->'shipping_quote';
 if o.status='pending' and jsonb_typeof(q)='object' and q->>'currency'='USD' and (q->>'expires_at')::timestamptz>now()
  and (q->>'products')::numeric=o.total then
  r:=r||jsonb_build_object('shipping_quote',jsonb_build_object('products',q->'products','shipping',q->'shipping','total',q->'total',
   'duties',q->'duties','expires_at',q->'expires_at','currency','USD'));
 end if;
 return r;
end $$;
revoke all on function public.emily_track_order(bigint,text) from public,anon,authenticated;
grant execute on function public.emily_track_order(bigint,text) to anon,authenticated;
commit;
notify pgrst,'reload schema';
