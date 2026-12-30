begin;
-- Domestic orders only: no assumed export tax. Delivery must be priced and confirmed by administration.
create or replace function public.emily_card_domestic_v1(p_customer jsonb) returns boolean
language sql stable set search_path='' as $fn$
select coalesce(
 (p_customer->>'city') like '% · Ecuador'
 and (public.emily_price_policy_v1()->>'enabled')::boolean
 and (
   p_customer->>'delivery'='Retiro a coordinar'
   or (
    p_customer->>'delivery'='Envío a domicilio'
    and p_customer->'shipping_quote'->>'origin_country'='EC'
    and p_customer->'shipping_quote'->>'destination_country'='EC'
    and jsonb_typeof(p_customer->'shipping_quote'->'cost')='number'
    and (p_customer->'shipping_quote'->>'shipping')::numeric=
      public.emily_price_amount_v1((p_customer->'shipping_quote'->>'cost')::numeric,public.emily_price_policy_v1())
   )
 ),false)
$fn$;
revoke all on function public.emily_card_domestic_v1(jsonb) from public,anon,authenticated;
-- Precisely scoped changes to the existing RPCs; fail atomically if deployed source differs.
do $edit$
declare s text; old text; replacement text;
begin
 select pg_get_functiondef('public.emily_payment_start(text,text,bigint,text)'::regprocedure) into s;
 old:='  update public.emily_payment_attempts set state=''expired''';
 replacement:='  if not public.emily_card_domestic_v1(o.customer) then raise exception ''Pago con tarjeta disponible para pedidos nacionales con envío confirmado. Contacta a Emily.''; end if;'||chr(10)||old;
 if strpos(s,old)=0 then raise exception 'No coincide el punto de validación del pedido'; end if;
 s:=replace(s,old,replacement);
 old:='p1:=public.emily_payment_split(products,c.product_vat_bps); p2:=public.emily_payment_split(shipping,c.shipping_vat_bps);';
 replacement:='p1:=public.emily_payment_split(products,(public.emily_price_policy_v1()->>''vat_bps'')::integer); p2:=public.emily_payment_split(shipping,(public.emily_price_policy_v1()->>''vat_bps'')::integer);';
 if strpos(s,old)=0 then raise exception 'No coincide el cálculo fiscal de pago';end if;
 execute replace(s,old,replacement);
 select pg_get_functiondef('public.emily_track_order(bigint,text)'::regprocedure) into s;
 old:='coalesce(enabled,false) and eligible and o.status=''pending''';
 replacement:='coalesce(enabled,false) and eligible and public.emily_card_domestic_v1(o.customer) and o.status=''pending''';
 if strpos(s,old)=0 then raise exception 'No coincide la condición de seguimiento';end if;
 execute replace(s,old,replacement);
 select pg_get_functiondef('public.emily_save_shipping_quote(bigint,jsonb)'::regprocedure) into s;
 old:='shipping:=ceil(cost*100/0.9425)/100;';
 replacement:='shipping:=case when oc=''EC'' and dc=''EC'' then public.emily_price_amount_v1(cost,public.emily_price_policy_v1()) else ceil(cost*100/0.9425)/100 end;';
 if strpos(s,old)=0 then raise exception 'No coincide el cálculo de envío';end if;
 execute replace(s,old,replacement);
end $edit$;
create or replace function public.emily_public_card_status_v1() returns jsonb language sql stable security definer set search_path='' as $fn$
select jsonb_build_object('available',coalesce((select live_enabled and product_vat_bps is not null and shipping_vat_bps is not null and (public.emily_price_policy_v1()->>'enabled')::boolean from public.emily_payment_controls where id=1),false));
$fn$;
revoke all on function public.emily_public_card_status_v1() from public;
grant execute on function public.emily_public_card_status_v1() to anon,authenticated;
-- A domestic delivery charged as part of the merchandise sale is classified as taxable.
-- The active published price rate is used at runtime, including scheduled future changes.
update public.emily_payment_controls
 set product_vat_bps=1500,shipping_vat_bps=1500
 where id=1 and not live_enabled;
do $tests$
declare expected numeric:=public.emily_price_amount_v1(10,public.emily_price_policy_v1());
begin
 if not public.emily_card_domestic_v1('{"city":"Guayaquil · Ecuador","delivery":"Retiro a coordinar"}') then raise exception 'Retiro nacional rechazado';end if;
 if public.emily_card_domestic_v1('{"city":"Lima · Perú","delivery":"Retiro a coordinar"}') then raise exception 'Un retiro extranjero fue autorizado';end if;
 if not public.emily_card_domestic_v1(jsonb_build_object('city','Quito · Ecuador','delivery','Envío a domicilio','shipping_quote',jsonb_build_object('origin_country','EC','destination_country','EC','cost',10,'shipping',expected))) then raise exception 'Envío nacional rechazado';end if;
 if public.emily_card_domestic_v1(jsonb_build_object('city','Quito · Ecuador','delivery','Envío a domicilio','shipping_quote',jsonb_build_object('origin_country','EC','destination_country','PE','cost',10,'shipping',expected))) then raise exception 'Envío internacional autorizado';end if;
 if public.emily_card_domestic_v1(jsonb_build_object('city','Quito · Ecuador','delivery','Envío a domicilio','shipping_quote',jsonb_build_object('origin_country','EC','destination_country','EC','cost',10,'shipping',10))) then raise exception 'Cotización desactualizada autorizada';end if;
 if public.emily_payment_split(1540,1500)<> '{"taxable":1339,"untaxed":0,"tax":201}'::jsonb then raise exception 'Redondeo fiscal inesperado';end if;
end $tests$;
commit;
select live_enabled,product_vat_bps,shipping_vat_bps from public.emily_payment_controls where id=1;
