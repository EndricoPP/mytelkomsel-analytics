-- Hapus per batch berdasarkan indeks foreign key, tanpa membangun ulang jumlah.
create or replace function public.hapus_ulasan_sebagian(p_id bigint, p_batas integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hapus integer;
begin
  with target as materialized (
    select u.ctid
    from public.ulasan as u
    where u.pengambilan_id = p_id
    limit greatest(1, least(p_batas, 1000))
  ), kena as (
    delete from public.ulasan as u
    using target as t
    where u.ctid = t.ctid
    returning 1
  )
  select count(*)::integer into v_hapus from kena;

  if v_hapus > 0 then
    update public.pengambilan as p
    set jumlah = greatest(0, p.jumlah - v_hapus)
    where p.id = p_id;
  end if;

  return v_hapus;
end;
$$;

revoke execute on function public.hapus_ulasan_sebagian from public, anon, authenticated;
grant execute on function public.hapus_ulasan_sebagian to service_role;
