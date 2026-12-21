-- EMILY: ejecutar SOLO en SQL Editor del NUEVO proyecto Supabase Emily.
begin;
create table if not exists public.emily_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table if not exists public.emily_state (
  id smallint primary key check (id = 1),
  version bigint not null default 0,
  initialized boolean not null default false,
  demo boolean not null default true
);
insert into public.emily_state(id) values (1) on conflict (id) do nothing;
create table if not exists public.emily_products (
  sku text primary key check (sku ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$'),
  position bigint not null unique,
  data jsonb not null check (jsonb_typeof(data) = 'object' and data->>'id' = sku)
);
alter table public.emily_admins enable row level security;
alter table public.emily_state enable row level security;
alter table public.emily_products enable row level security;
revoke all on public.emily_admins, public.emily_state, public.emily_products from public, anon, authenticated;
grant select on public.emily_admins to authenticated;
grant select on public.emily_state, public.emily_products to anon, authenticated;
drop policy if exists emily_read_own_admin on public.emily_admins;
create policy emily_read_own_admin on public.emily_admins for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists emily_read_state on public.emily_state;
create policy emily_read_state on public.emily_state for select to anon, authenticated using (true);
drop policy if exists emily_read_catalog on public.emily_products;
create policy emily_read_catalog on public.emily_products for select to anon, authenticated using (true);
-- The only browser-callable write path: verify administrator, lock/version check,
-- then replace the catalog atomically. Direct writes are not granted to clients.
create or replace function public.emily_publish(expected_version bigint, new_products jsonb, is_demo boolean)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  if auth.uid() is null or not exists(select 1 from public.emily_admins where user_id=auth.uid()) then
    raise exception 'No autorizado' using errcode='42501';
  end if;
  if new_products is null or jsonb_typeof(new_products) <> 'array' or is_demo is null then
    raise exception 'Catalogo invalido' using errcode='22023';
  end if;
  update public.emily_state set version=version+1, initialized=true, demo=is_demo
    where id=1 and version=expected_version returning version into v;
  if v is null then
    raise exception 'El catalogo cambio en otra sesion' using errcode='40001';
  end if;
  delete from public.emily_products where sku <> '';
  insert into public.emily_products(sku,position,data)
    select elem->>'id', ord, elem from jsonb_array_elements(new_products) with ordinality as t(elem,ord);
  return v;
end;
$$;
revoke all on function public.emily_publish(bigint,jsonb,boolean) from public, anon, authenticated;
grant execute on function public.emily_publish(bigint,jsonb,boolean) to authenticated;
commit;
-- Finalmente autoriza TU usuario (creado previamente en Authentication > Users):
-- Copia su UUID real y ejecuta esta sentencia SIN el comentario:
-- insert into public.emily_admins(user_id) values ('UUID-DE-TU-USUARIO') on conflict do nothing;


-- Emily: configuración visual independiente de productos, usuarios y existencias.
-- Incluido en el instalador integral de Emily.
begin;
create table if not exists public.emily_theme (
  id smallint primary key check (id = 1),
  version bigint not null default 0,
  data jsonb check (data is null or jsonb_typeof(data) = 'object')
);
insert into public.emily_theme(id) values (1) on conflict (id) do nothing;

alter table public.emily_theme enable row level security;
revoke all on public.emily_theme from public, anon, authenticated;
grant select on public.emily_theme to anon, authenticated;
drop policy if exists emily_read_theme on public.emily_theme;
create policy emily_read_theme on public.emily_theme for select to anon, authenticated using (true);

create or replace function public.emily_publish_theme(expected_version bigint, new_theme jsonb)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  if auth.uid() is null or not exists(select 1 from public.emily_admins where user_id=auth.uid()) then
    raise exception 'No autorizado' using errcode='42501';
  end if;
  if new_theme is null or jsonb_typeof(new_theme) <> 'object' then
    raise exception 'Paleta invalida' using errcode='22023';
  end if;
  if (select count(*) from jsonb_object_keys(new_theme)) <> 7
     or not (new_theme ?& array['primary','header','hero','accent','background','surface','text'])
     or exists(select 1 from jsonb_each(new_theme) as j(key,value)
               where jsonb_typeof(j.value) <> 'string' or (j.value #>> '{}') !~ '^#[0-9A-Fa-f]{6}$') then
    raise exception 'Paleta invalida' using errcode='22023';
  end if;
  update public.emily_theme set version=version+1,data=new_theme
    where id=1 and version=expected_version returning version into v;
  if v is null then
    raise exception 'La apariencia cambio en otra sesion' using errcode='40001';
  end if;
  return v;
end;
$$;
revoke all on function public.emily_publish_theme(bigint,jsonb) from public, anon, authenticated;
grant execute on function public.emily_publish_theme(bigint,jsonb) to authenticated;
commit;
