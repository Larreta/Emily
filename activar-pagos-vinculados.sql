-- Emily: stateful Payphone payments. Production is disabled on installation.
-- Payment credentials are never in PostgreSQL, GitHub or the storefront.
begin;

create table if not exists public.emily_payment_controls (
 id integer primary key check(id=1), live_enabled boolean not null default false,
 product_vat_bps integer check(product_vat_bps between 0 and 10000),
 shipping_vat_bps integer check(shipping_vat_bps between 0 and 10000)
);
insert into public.emily_payment_controls(id) values(1) on conflict do nothing;
alter table public.emily_payment_controls enable row level security;
revoke all on public.emily_payment_controls from public,anon,authenticated;

create table if not exists public.emily_payment_attempts (
 tx text primary key check(tx ~ '^[TP]-[0-9a-f-]{36}$'),
 mode text not null check(mode in ('test','live')),
 order_id bigint,
 state text not null check(state in ('preparing','prepared','verifying','paid','cancelled','expired','failed','review')),
 product_cents integer not null check(product_cents>=0),
 shipping_cents integer not null check(shipping_cents>=0),
 taxable_cents integer not null check(taxable_cents>=0),
 untaxed_cents integer not null check(untaxed_cents>=0),
 tax_cents integer not null check(tax_cents>=0),
 amount_cents integer not null check(amount_cents>0),
 currency text not null default 'USD' check(currency='USD'),
 checkout_url text,
 provider_id bigint,
 order_snapshot jsonb,
 test_stock integer check(test_stock between 0 and 2),
 stock_reserved boolean not null default false,
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '15 min',
 lease_until timestamptz,
 updated_at timestamptz not null default now(),
 paid_at timestamptz,
 reason text,
 check(amount_cents=product_cents+shipping_cents),
 check(amount_cents=taxable_cents+untaxed_cents+tax_cents),
 check((mode='test' and order_id is null and test_stock is not null) or (mode='live' and order_id is not null and test_stock is null))
);
alter table public.emily_payment_attempts enable row level security;
revoke all on public.emily_payment_attempts from public,anon,authenticated;
create unique index if not exists emily_payment_one_active on public.emily_payment_attempts(order_id) where mode='live' and state in ('preparing','prepared','verifying','review','paid');
create unique index if not exists emily_payment_unique_provider on public.emily_payment_attempts(mode,provider_id) where provider_id is not null;
create index if not exists emily_payment_history on public.emily_payment_attempts(created_at desc);
create index if not exists emily_payment_reserved_idx on public.emily_payment_attempts(order_id) where stock_reserved;
create table if not exists public.emily_payment_holds (
 tx text not null references public.emily_payment_attempts(tx),
 sku text not null, name text not null, size text not null, color text not null,
 variant boolean not null, qty integer not null check(qty>0),
 primary key(tx,sku,size,color)
);
alter table public.emily_payment_holds enable row level security;
revoke all on public.emily_payment_holds from public,anon,authenticated;
create index if not exists emily_payment_holds_sku_idx on public.emily_payment_holds(sku);

-- Tax split of prices already VAT-inclusive; null VAT configuration disables real charges.
create or replace function public.emily_payment_split(p_gross integer,p_rate integer)
returns jsonb language plpgsql immutable set search_path='' as $$
declare base integer; tax integer;
begin
 if p_gross is null or p_gross<0 or p_rate is null or p_rate not between 0 and 10000 then raise exception 'Configuración tributaria incompleta.'; end if;
 if p_rate=0 then return jsonb_build_object('taxable',0,'untaxed',p_gross,'tax',0); end if;
 base:=round(p_gross::numeric*10000/(10000+p_rate)); tax:=p_gross-base;
 -- A tiny taxable price can round to zero tax; classify only the zero-tax cents accordingly.
 if tax=0 then return jsonb_build_object('taxable',0,'untaxed',p_gross,'tax',0); end if;
 return jsonb_build_object('taxable',base,'untaxed',0,'tax',tax);
end $$;
revoke all on function public.emily_payment_split(integer,integer) from public,anon,authenticated;

-- Helper deliberately returns no customer, tracking code, or card data.
create or replace function public.emily_payment_safe(a public.emily_payment_attempts)
returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('tx',a.tx,'test',a.mode='test','order_id',a.order_id,
 'state',a.state,'amount_cents',a.amount_cents,'products_cents',a.product_cents,'shipping_cents',a.shipping_cents,
 'tax_cents',a.tax_cents,'currency','USD','test_stock',a.test_stock,'provider_id',a.provider_id,
 'created_at',a.created_at,'updated_at',a.updated_at,'expires_at',a.expires_at,'paid_at',a.paid_at,'reason',a.reason);
$$;
revoke all on function public.emily_payment_safe(public.emily_payment_attempts) from public,anon,authenticated;

-- Start is called only by the Edge service after authenticating the admin (test) or the private tracking code (live).
create or replace function public.emily_payment_start(p_tx text,p_mode text,p_order bigint,p_code text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.emily_payment_attempts%rowtype; o public.emily_orders%rowtype; c public.emily_payment_controls%rowtype;
 products integer; shipping integer:=0; q jsonb; p1 jsonb; p2 jsonb; amount_n numeric; d boolean;
begin
 if p_tx is null or p_mode is null or p_tx !~ '^[TP]-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' or p_mode not in ('test','live') then raise exception 'Referencia inválida.'; end if;
 if p_mode='test' then
  if left(p_tx,2)<>'T-' or p_order is not null then raise exception 'Prueba inválida.'; end if;
  insert into public.emily_payment_attempts(tx,mode,state,product_cents,shipping_cents,taxable_cents,untaxed_cents,tax_cents,amount_cents,test_stock)
  values(p_tx,'test','preparing',80,20,0,100,0,100,2) returning * into a;
 else
  if left(p_tx,2)<>'P-' or p_order is null or p_code is null or lower(p_code) !~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then raise exception 'Referencia inválida.'; end if;
  select * into c from public.emily_payment_controls where id=1;
  if not c.live_enabled or c.product_vat_bps is null or c.shipping_vat_bps is null then raise exception 'Pagos reales no habilitados.'; end if;
  -- Existing order/POS/publish writers all lock the same state row first.
  select demo into d from public.emily_state where id=1 for update;
  select * into o from public.emily_orders where id=p_order and demo=false and status='pending' and coalesce(customer->>'channel','')='' and customer->>'tracking_code'=lower(p_code) for update;
  if not found or d is distinct from false or jsonb_array_length(o.lines)=0 then raise exception 'Pedido no disponible para pagar.'; end if;
  update public.emily_payment_attempts set state='expired',updated_at=now(),reason='Enlace vencido antes de confirmar.'
    where order_id=p_order and state in ('preparing','prepared') and expires_at<=now();
  select * into a from public.emily_payment_attempts where order_id=p_order and mode='live' and state in ('preparing','prepared','verifying','review','paid') for update;
  if found then return public.emily_payment_safe(a)||jsonb_build_object('existing',true,'url',case when a.state='prepared' then a.checkout_url else null end); end if;
  q:=public.emily_order_quote(o.lines,false);
  if (q->>'total')::numeric<>o.total then raise exception 'El precio o la disponibilidad cambió. Contacta a Emily.'; end if;
  amount_n:=o.total*100;
  if amount_n<0 or amount_n>2000000000 or amount_n<>trunc(amount_n) then raise exception 'Importe fuera de rango.'; end if; products:=amount_n::integer;
  if o.customer->>'delivery'='Envío a domicilio' then
   q:=o.customer->'shipping_quote';
   if jsonb_typeof(q) is distinct from 'object' or q->>'currency' is distinct from 'USD' or (q->>'expires_at')::timestamptz<=now() or (q->>'products')::numeric<>o.total or coalesce(q->>'duties','') not in ('included','buyer') then raise exception 'El envío o los gastos de destino aún deben confirmarse.'; end if;
   amount_n:=(q->>'shipping')::numeric*100;
   if amount_n<0 or amount_n>2000000000 or amount_n<>trunc(amount_n) then raise exception 'Envío fuera de rango.'; end if; shipping:=amount_n::integer;
  elsif o.customer->>'delivery' is distinct from 'Retiro a coordinar' then raise exception 'Confirma la entrega.'; end if;
  if products::bigint+shipping<100 or products::bigint+shipping>2000000000 then raise exception 'Importe fuera del rango permitido.'; end if;
  p1:=public.emily_payment_split(products,c.product_vat_bps); p2:=public.emily_payment_split(shipping,c.shipping_vat_bps);
  insert into public.emily_payment_attempts(tx,mode,order_id,state,product_cents,shipping_cents,taxable_cents,untaxed_cents,tax_cents,amount_cents,order_snapshot)
  values(p_tx,'live',o.id,'preparing',products,shipping,(p1->>'taxable')::int+(p2->>'taxable')::int,
   (p1->>'untaxed')::int+(p2->>'untaxed')::int,(p1->>'tax')::int+(p2->>'tax')::int,products+shipping,
   jsonb_build_object('lines',o.lines,'shipping_quote',o.customer->'shipping_quote','delivery',o.customer->>'delivery')) returning * into a;
 end if;
 return public.emily_payment_safe(a)||jsonb_build_object('existing',false,'taxable_cents',a.taxable_cents,'untaxed_cents',a.untaxed_cents);
end $$;
revoke all on function public.emily_payment_start(text,text,bigint,text) from public,anon,authenticated;
grant execute on function public.emily_payment_start(text,text,bigint,text) to service_role;

create or replace function public.emily_payment_prepared(p_tx text,p_url text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.emily_payment_attempts%rowtype;
begin
 select * into a from public.emily_payment_attempts where tx=p_tx for update;
 if not found or a.state<>'preparing' then raise exception 'Intento no disponible.'; end if;
 if p_url is null then
  update public.emily_payment_attempts set state='failed',reason='No se generó un enlace utilizable.',updated_at=now() where tx=p_tx returning * into a;
 else
  if length(p_url)>2000 or p_url !~ '^https://pay\.payphonetodoesposible\.com/Anonymous/Index\?paymentId=[A-Za-z0-9_%-]+$' then raise exception 'Enlace de pago inválido.'; end if;
  update public.emily_payment_attempts set state='prepared',checkout_url=p_url,updated_at=now() where tx=p_tx returning * into a;
 end if;
 return public.emily_payment_safe(a)||jsonb_build_object('url',a.checkout_url);
end $$;
revoke all on function public.emily_payment_prepared(text,text) from public,anon,authenticated;
grant execute on function public.emily_payment_prepared(text,text) to service_role;

-- Confirm claims an exclusive lease. For a real order, check and deduct inventory BEFORE
-- asking the payment provider to confirm. If inventory changed, no confirmation is sent.
create or replace function public.emily_payment_claim(p_tx text,p_provider bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.emily_payment_attempts%rowtype; o public.emily_orders%rowtype; q jsonb; x jsonb; v boolean; d boolean; price_valid boolean;
begin
 if p_provider is null or p_provider<=0 then raise exception 'Identificador inválido.'; end if;
 select * into a from public.emily_payment_attempts where tx=p_tx;
 if not found then raise exception 'Referencia desconocida.'; end if;
 if a.mode='live' then
  select demo into d from public.emily_state where id=1 for update;
  select * into o from public.emily_orders where id=a.order_id for update;
 end if;
 select * into a from public.emily_payment_attempts where tx=p_tx for update;
 if a.provider_id is not null and a.provider_id<>p_provider then raise exception 'Identificador no coincide.'; end if;
 if a.state in ('paid','cancelled','expired','failed') then return public.emily_payment_safe(a)||jsonb_build_object('claimed',false); end if;
 if a.state in ('verifying','review') then
  if a.lease_until>now() then return public.emily_payment_safe(a)||jsonb_build_object('claimed',false); end if;
  -- First confirm might have succeeded; do not reserve twice, and use the same reference.
  update public.emily_payment_attempts set state='verifying',lease_until=now()+interval '60 seconds',updated_at=now() where tx=p_tx returning * into a;
  return public.emily_payment_safe(a)||jsonb_build_object('claimed',true,'retry',true);
 end if;
 if a.state<>'prepared' then return public.emily_payment_safe(a)||jsonb_build_object('claimed',false); end if;
 if a.expires_at<=now() then
  update public.emily_payment_attempts set state='expired',reason='Venció antes de confirmar el pago.',updated_at=now() where tx=p_tx returning * into a;
  return public.emily_payment_safe(a)||jsonb_build_object('claimed',false);
 end if;
 if a.mode='test' then
  if a.test_stock<1 then raise exception 'No hay existencias de prueba.'; end if;
  update public.emily_payment_attempts set test_stock=test_stock-1 where tx=p_tx;
 else
  if o.id is null or o.status<>'pending' or d is distinct from false or o.demo or o.total*100<>a.product_cents or o.lines is distinct from a.order_snapshot->'lines' or coalesce(o.customer->'shipping_quote','null'::jsonb) is distinct from a.order_snapshot->'shipping_quote' or (o.customer->>'delivery') is distinct from a.order_snapshot->>'delivery' then
   update public.emily_payment_attempts set state='failed',reason='El pedido o la entrega cambió antes de cobrar.',updated_at=now() where tx=p_tx returning * into a;
   return public.emily_payment_safe(a)||jsonb_build_object('claimed',false);
  end if;
  -- Subtransaction rolls back EVERY inventory change if a line fails.
  begin
   q:=public.emily_order_quote(o.lines,true);
   if (q->>'total')::numeric*100<>a.product_cents then raise exception 'Importe cambiado.'; end if;
   -- Record the exact original stock pools for reversible holds. Aggregate
   -- variants sharing the same global stock to avoid applying the same pool twice.
   insert into public.emily_payment_holds(tx,sku,name,size,color,variant,qty)
   select p_tx,z.sku,z.name,z.size,z.color,z.size<>'' or z.color<>'',sum((l->>'qty')::int)
   from jsonb_array_elements(o.lines) t(l) join public.emily_products p on p.sku=l->>'id'
   cross join lateral public.emily_stock_pools(p.data) z
   where (z.size='' and z.color='') or (z.size=l->>'size' and z.color=l->>'color')
   group by z.sku,z.name,z.size,z.color;
   if (select coalesce(sum(qty),0) from public.emily_payment_holds where tx=p_tx)<>(select coalesce(sum((l->>'qty')::int),0) from jsonb_array_elements(o.lines) t(l)) then raise exception 'Reserva incompleta.'; end if;
   update public.emily_state set version=version+1 where id=1;
  exception when others then
   update public.emily_payment_attempts set state='failed',reason='Stock o precio no disponible. No se confirmó el cobro.',updated_at=now() where tx=p_tx returning * into a;
   return public.emily_payment_safe(a)||jsonb_build_object('claimed',false);
  end;
 end if;
 update public.emily_payment_attempts set state='verifying',provider_id=p_provider,stock_reserved=true,lease_until=now()+interval '60 seconds',updated_at=now() where tx=p_tx returning * into a;
 return public.emily_payment_safe(a)||jsonb_build_object('claimed',true,'retry',false);
end $$;
revoke all on function public.emily_payment_claim(text,bigint) from public,anon,authenticated;
grant execute on function public.emily_payment_claim(text,bigint) to service_role;

-- Do not permit a product/variant used by an unresolved payment to vanish or change identity.
-- Ordinary stock and price edits remain possible. The old inventory concurrency control still applies.
create or replace function public.emily_payment_product_guard()
returns trigger language plpgsql security definer set search_path='' as $$
declare h public.emily_payment_holds%rowtype;
begin
 for h in select q.* from public.emily_payment_holds q join public.emily_payment_attempts a on a.tx=q.tx where q.sku=old.sku and a.stock_reserved loop
  if tg_op='DELETE' then raise exception 'Este producto tiene un pago por resolver. No se puede eliminar todavía.'; end if;
  if new.sku is distinct from old.sku or new.data->>'nombre' is distinct from h.name or h.variant is distinct from coalesce(jsonb_typeof(new.data->'inventario')='array',false)
   or (h.variant and not exists(select 1 from public.emily_stock_pools(new.data) z where z.size=h.size and z.color=h.color)) then
   raise exception 'Este producto tiene un pago por resolver. No cambies sus variantes todavía.';
  end if;
 end loop;
 if tg_op='DELETE' then return old; end if; return new;
end $$;
revoke all on function public.emily_payment_product_guard() from public,anon,authenticated;
drop trigger if exists emily_payment_product_guard_trigger on public.emily_products;
create trigger emily_payment_product_guard_trigger before update or delete on public.emily_products for each row execute function public.emily_payment_product_guard();

-- Preserve order and prevent manual confirmation/return/reset during unresolved or paid transactions.
create or replace function public.emily_payment_order_guard()
returns trigger language plpgsql security definer set search_path='' as $$
declare a public.emily_payment_attempts%rowtype;
begin
 select * into a from public.emily_payment_attempts where order_id=old.id and mode='live' and state in ('preparing','prepared','verifying','review','paid') order by created_at desc limit 1;
 if not found then if tg_op='DELETE' then return old; end if; return new; end if;
 if tg_op='DELETE' then
  if a.state='paid' or a.state in ('verifying','review') or a.expires_at>now() then raise exception 'Existe un pago registrado o por resolver. No se puede borrar el pedido.'; end if;
  return old;
 end if;
 if a.state='paid' then
  if new.status='returned' then raise exception 'Solicita y verifica el reembolso del pago en Payphone antes de devolver este pedido.'; end if;
  if new.status='cancelled' then raise exception 'Este pedido ya tiene un pago aprobado.'; end if;
  return new;
 end if;
 if (a.state in ('verifying','review') or a.expires_at>now()) and (new.status is distinct from old.status or new.lines is distinct from old.lines or new.total is distinct from old.total or new.customer->'shipping_quote' is distinct from old.customer->'shipping_quote') then
  raise exception 'El pedido tiene un pago en proceso. Espera la confirmación o revisa Pagos con tarjeta.';
 end if;
 return new;
end $$;
revoke all on function public.emily_payment_order_guard() from public,anon,authenticated;
drop trigger if exists emily_payment_order_guard_trigger on public.emily_orders;
create trigger emily_payment_order_guard_trigger before update or delete on public.emily_orders for each row execute function public.emily_payment_order_guard();

-- Provider result is accepted only through the protected Edge function.
-- Never restore a hold on a timeout or an unverified response.
create or replace function public.emily_payment_finish(p_tx text,p_provider bigint,p_outcome text,p_amount integer,p_currency text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.emily_payment_attempts%rowtype; o public.emily_orders%rowtype; h public.emily_payment_holds%rowtype; p jsonb; idx bigint; units bigint; sum_units bigint;
begin
 select * into a from public.emily_payment_attempts where tx=p_tx;
 if not found then raise exception 'Referencia desconocida.'; end if;
 if a.mode='live' then
  perform 1 from public.emily_state where id=1 for update;
  select * into o from public.emily_orders where id=a.order_id for update;
 end if;
 select * into a from public.emily_payment_attempts where tx=p_tx for update;
 if a.state in ('paid','cancelled') then return public.emily_payment_safe(a); end if;
 if a.state not in ('verifying','review') or a.provider_id is distinct from p_provider or not a.stock_reserved then raise exception 'No hay una reserva en proceso.'; end if;
 if p_outcome not in ('paid','cancelled','review') then raise exception 'Resultado inválido.'; end if;
 if p_outcome='review' or p_amount is distinct from a.amount_cents or p_currency is distinct from 'USD' then
  update public.emily_payment_attempts set state='review',reason='Resultado por conciliar. No repetir el cobro.',lease_until=now()+interval '20 seconds',updated_at=now() where tx=p_tx returning * into a;
  return public.emily_payment_safe(a);
 end if;
 if p_outcome='paid' then
  if a.mode='live' and (o.id is null or o.status<>'pending') then raise exception 'Pedido requiere conciliación manual.'; end if;
  update public.emily_payment_attempts set state='paid',stock_reserved=false,checkout_url=null,paid_at=now(),updated_at=now(),reason=null where tx=p_tx returning * into a;
  if a.mode='live' then
   update public.emily_orders set status='confirmed',confirmed_at=now(),updated_at=now(),
    customer=customer||jsonb_build_object('payment','card','payphone',jsonb_build_object('tx',a.tx,'provider_id',a.provider_id,'amount',a.amount_cents::numeric/100,'shipping',a.shipping_cents::numeric/100,'tax',a.tax_cents::numeric/100,'currency','USD','paid_at',now()))
    where id=a.order_id;
   insert into public.emily_order_events(order_id,action,details) values(a.order_id,'confirmed',jsonb_build_object('payment','payphone','tx',a.tx,'total_paid',a.amount_cents::numeric/100));
  end if;
 else
  if a.mode='test' then
   update public.emily_payment_attempts set test_stock=test_stock+1 where tx=p_tx;
  else
   -- Restore only the exact recorded pools. If restoration fails, keep the transaction
   -- in review with the hold intact, rather than risking an incorrect increment.
   for h in select * from public.emily_payment_holds where tx=p_tx order by sku,size,color loop
    select data into p from public.emily_products where sku=h.sku;
    if not found or p->>'nombre' is distinct from h.name or h.variant is distinct from coalesce(jsonb_typeof(p->'inventario')='array',false) then raise exception 'Reserva requiere conciliación.'; end if;
    select z.units into units from public.emily_stock_pools(p) z where z.size=h.size and z.color=h.color;
    if not found or units+h.qty>999999 then raise exception 'Reserva requiere conciliación.'; end if;
    if h.variant then
     select ord-1 into idx from jsonb_array_elements(p->'inventario') with ordinality t(v,ord) where v->>'talla'=h.size and v->>'color'=h.color;
     if not found then raise exception 'Variante no disponible.'; end if;
     p:=jsonb_set(p,array['inventario',idx::text,'stock'],to_jsonb(units+h.qty),false);
     select coalesce(sum(z.units),0) into sum_units from public.emily_stock_pools(p) z;
     p:=jsonb_set(p,'{stock}',to_jsonb(sum_units),true);
    else p:=jsonb_set(p,'{stock}',to_jsonb(units+h.qty),false); end if;
    update public.emily_products set data=p where sku=h.sku;
   end loop;
   update public.emily_state set version=version+1 where id=1;
  end if;
  update public.emily_payment_attempts set state='cancelled',stock_reserved=false,checkout_url=null,updated_at=now(),reason='Cancelado por Payphone.' where tx=p_tx returning * into a;
 end if;
 return public.emily_payment_safe(a);
end $$;
revoke all on function public.emily_payment_finish(text,bigint,text,integer,text) from public,anon,authenticated;
grant execute on function public.emily_payment_finish(text,bigint,text,integer,text) to service_role;

create or replace function public.emily_payment_history(p_offset integer default 0)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if public.emily_my_role() is distinct from 'admin' then raise exception 'Solo administración.' using errcode='42501'; end if;
 if p_offset is null or p_offset<0 then raise exception 'Página inválida.'; end if;
 return jsonb_build_object('live_enabled',(select live_enabled from public.emily_payment_controls where id=1),'rows',
 coalesce((select jsonb_agg(public.emily_payment_safe(x.a) order by x.created_at desc) from (select a,a.created_at from public.emily_payment_attempts a order by a.created_at desc limit 25 offset p_offset) x),'[]'::jsonb));
end $$;
revoke all on function public.emily_payment_history(integer) from public,anon,authenticated;
grant execute on function public.emily_payment_history(integer) to authenticated;

-- Private tracking now exposes payment eligibility and safe summary; no access to another order.
create or replace function public.emily_track_order(p_id bigint,p_code text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r jsonb; o public.emily_orders%rowtype; q jsonb; a public.emily_payment_attempts%rowtype; enabled boolean; eligible boolean:=false; payment jsonb;
begin
 if p_id is null or p_id<1 or p_code is null or length(p_code)<>36 or lower(p_code) !~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then return jsonb_build_object('found',false); end if;
 select * into o from public.emily_orders where id=p_id and demo=false and coalesce(customer->>'channel','')='' and customer->>'tracking_code'=lower(p_code);
 if not found then return jsonb_build_object('found',false); end if;
 r:=jsonb_build_object('found',true,'id',o.id,'status',o.status,'updated_at',o.updated_at);
 q:=o.customer->'shipping_quote';
 if o.status='pending' and jsonb_typeof(q)='object' and q->>'currency'='USD' and (q->>'expires_at')::timestamptz>now() and (q->>'products')::numeric=o.total then
  r:=r||jsonb_build_object('shipping_quote',jsonb_build_object('products',q->'products','shipping',q->'shipping','total',q->'total','duties',q->'duties','expires_at',q->'expires_at','currency','USD'));
  eligible:=q->>'duties' in ('included','buyer');
 elsif o.status='pending' and o.customer->>'delivery'='Retiro a coordinar' then eligible:=true; end if;
 select live_enabled and product_vat_bps is not null and shipping_vat_bps is not null into enabled from public.emily_payment_controls where id=1;
 select * into a from public.emily_payment_attempts where order_id=o.id and mode='live' order by created_at desc limit 1;
 if found then
  payment:=jsonb_build_object('status',case when a.state in ('preparing','prepared') and a.expires_at<=now() then 'expired' else a.state end,
   'total',a.amount_cents::numeric/100,'shipping',a.shipping_cents::numeric/100,'paid_at',a.paid_at);
  r:=r||jsonb_build_object('payment',payment);
  if a.state in ('verifying','review','paid') then eligible:=false; end if;
 end if;
 return r||jsonb_build_object('can_pay',coalesce(enabled,false) and eligible and o.status='pending' and jsonb_array_length(o.lines)>0 and o.total>0,'products_total',o.total);
end $$;
revoke all on function public.emily_track_order(bigint,text) from public,anon,authenticated;
grant execute on function public.emily_track_order(bigint,text) to anon,authenticated;
commit;
notify pgrst,'reload schema';
