-- Consulta pública de disponibilidad. No activa cobros ni revela credenciales.
begin;
create or replace function public.emily_public_card_status_v1() returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object('available',coalesce((select live_enabled and product_vat_bps is not null and shipping_vat_bps is not null from public.emily_payment_controls where id=1),false));
$$;
revoke all on function public.emily_public_card_status_v1() from public;
grant execute on function public.emily_public_card_status_v1() to anon,authenticated;
commit;
