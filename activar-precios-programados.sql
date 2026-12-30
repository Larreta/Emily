begin;
create table if not exists public.emily_price_rates_v1 (
 id bigint generated always as identity primary key,
 effective_on date not null,
 enabled boolean not null default false,
 product_vat_bps integer not null check(product_vat_bps between 0 and 2500),
 commission_bps integer not null check(commission_bps between 0 and 2000),
 commission_vat_bps integer not null check(commission_vat_bps between 0 and 2500),
 source_note text not null check(length(source_note) between 5 and 800),
 created_at timestamptz not null default now(),
 actor uuid
);
alter table public.emily_price_rates_v1 enable row level security;
revoke all on public.emily_price_rates_v1 from anon,authenticated;
create index if not exists emily_price_rates_effective_idx on public.emily_price_rates_v1(effective_on desc,id desc);
insert into public.emily_price_rates_v1(effective_on,enabled,product_vat_bps,commission_bps,commission_vat_bps,source_note)
select (now() at time zone 'America/Guayaquil')::date,false,1500,500,1500,'Estimación comercial: referencia Payphone 5% + IVA sobre comisión. Régimen tributario del comercio pendiente de confirmar.' where not exists(select 1 from public.emily_price_rates_v1);
create or replace function public.emily_price_policy_v1() returns jsonb language sql stable security definer set search_path='' as $$
select coalesce((select jsonb_build_object('id',id,'enabled',enabled,'effective_on',effective_on,'vat_bps',product_vat_bps,'commission_bps',commission_bps,'commission_vat_bps',commission_vat_bps) from public.emily_price_rates_v1 where effective_on<=(now() at time zone 'America/Guayaquil')::date order by effective_on desc,id desc limit 1),jsonb_build_object('enabled',false,'vat_bps',1500,'commission_bps',500,'commission_vat_bps',1500));
$$;
revoke all on function public.emily_price_policy_v1() from public;
grant execute on function public.emily_price_policy_v1() to anon,authenticated;
create or replace function public.emily_price_amount_v1(p_amount numeric,p_rule jsonb) returns numeric language sql immutable set search_path='' as $$
select case when coalesce((p_rule->>'enabled')::boolean,false) then ceil(round(p_amount,2)*100000000000000::numeric*(10000+(p_rule->>'vat_bps')::numeric)/10000/(1000000000000::numeric-(p_rule->>'commission_bps')::numeric*(10000+(p_rule->>'commission_vat_bps')::numeric)*(10000+(p_rule->>'vat_bps')::numeric)))/100 else round(p_amount,2) end;
$$;
create or replace function public.emily_price_schedule_v1(p_day date,p_enabled boolean,p_vat integer,p_commission integer,p_fee_vat integer,p_source text) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform public.emily_order_admin();
 if p_day is null or p_day<(now() at time zone 'America/Guayaquil')::date or p_day>(now() at time zone 'America/Guayaquil')::date+366 or p_enabled is null or p_vat not between 0 and 2500 or p_commission not between 0 and 2000 or p_fee_vat not between 0 and 2500 or p_source is null or length(trim(p_source)) not between 5 and 800 then raise exception 'Tarifa o vigencia inválida.';end if;
 insert into public.emily_price_rates_v1(effective_on,enabled,product_vat_bps,commission_bps,commission_vat_bps,source_note,actor) values(p_day,p_enabled,p_vat,p_commission,p_fee_vat,trim(p_source),auth.uid());
 return public.emily_price_policy_v1();
end $$;
revoke all on function public.emily_price_schedule_v1(date,boolean,integer,integer,integer,text) from public,anon;
grant execute on function public.emily_price_schedule_v1(date,boolean,integer,integer,integer,text) to authenticated;
CREATE OR REPLACE FUNCTION public.emily_effective_price(p jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 with base as (select public.emily_price_amount_v1(round((p->>'precio')::numeric,2),public.emily_price_policy_v1()) amount), candidates as (
 select r.id,r.name,case r.kind when 'percent' then round(b.amount*(100-r.value)/100,2) else b.amount-r.value end price,b.amount
 from public.emily_promotions r cross join base b where r.enabled and (now() at time zone 'America/Guayaquil')::date between r.starts and r.ends
 and ((r.scope='category' and r.target=p->>'categoria') or (r.scope='product' and r.target=p->>'id' and r.product_name=p->>'nombre'))
 ), best as (select * from candidates where price>0 and price<amount order by price,id limit 1)
 select jsonb_build_object('price',coalesce((select price from best),b.amount),'base_price',b.amount,'promotion_id',(select id from best),'promotion_name',(select name from best)) from base b
$function$;
DO $$begin
 if public.emily_price_amount_v1(100,'{"enabled":true,"vat_bps":1500,"commission_bps":500,"commission_vat_bps":1500}')<>123.15 then raise exception 'La prueba del cálculo de precios no coincide';end if;
 if public.emily_price_amount_v1(12.5,'{"enabled":false}')<>12.5 then raise exception 'La preservación del precio base no coincide';end if;
end $$;
commit;