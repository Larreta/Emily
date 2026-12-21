-- Emily: configuración visual independiente de productos, usuarios y existencias.
-- Ejecutar una sola vez en el SQL Editor del proyecto Emily.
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
