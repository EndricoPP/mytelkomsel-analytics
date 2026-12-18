-- Jalankan filter, deduplikasi, hitungan, dan paginasi di PostgreSQL.
-- Browser hanya menerima ringkasan dan satu halaman hasil.
create or replace function public.halaman_cleansing(
  p_id bigint,
  p_aturan jsonb,
  p_halaman integer default 0,
  p_batas integer default 20
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with sumber as materialized (
    select
      u.review_id,
      u.tanggal_ulasan,
      u.rating,
      u.ulasan,
      lower(regexp_replace(btrim(coalesce(u.ulasan, '')), '\s+', ' ', 'g')) as normal,
      coalesce((p_aturan->>'hapusKosong')::boolean, true) as buang_kosong,
      coalesce((p_aturan->>'hapusTanpaHuruf')::boolean, true) as buang_tanpa_huruf,
      coalesce((p_aturan->>'hapusDuplikat')::boolean, true) as buang_duplikat
    from public.ulasan u
    where u.pengambilan_id = p_id
  ), alasan_awal as (
    select s.*,
      case
        when s.buang_kosong and s.normal = '' then 'kosong'
        when s.buang_tanpa_huruf
          and s.normal !~ '[[:alpha:]]'
          and s.normal !~ U&'[\+01F000-\+01FAFF\+002600-\+0027BF]'
          then 'tanpaHuruf'
        when exists (
          select 1 from jsonb_array_elements_text(coalesce(p_aturan->'kataDibuang', '[]'::jsonb)) as kata(value)
          where kata.value <> '' and position(lower(kata.value) in s.normal) > 0
        ) then 'kata'
        when exists (
          select 1 from jsonb_array_elements_text(coalesce(p_aturan->'pilihanDibuang', '[]'::jsonb)) as pilihan(value)
          where pilihan.value <> '' and regexp_replace(s.normal, '^[^[:alpha:]]+|[^[:alpha:]]+$', '', 'g') = lower(pilihan.value)
        ) then 'pilihan'
        else null
      end as alasan
    from sumber s
  ), duplikat as (
    select a.*,
      case when a.alasan is null and a.buang_duplikat then
        row_number() over (partition by a.normal order by a.review_id)
      else 1 end as urutan_duplikat
    from alasan_awal a
  ), ditandai as (
    select d.*, case when d.alasan is null and d.urutan_duplikat > 1 then 'duplikat' else d.alasan end as alasan_akhir
    from duplikat d
  ), ringkasan as (
    select
      count(*)::bigint as total,
      count(*) filter (where alasan_akhir is null)::bigint as tersisa,
      count(*) filter (where alasan_akhir = 'kosong')::bigint as kosong,
      count(*) filter (where alasan_akhir = 'tanpaHuruf')::bigint as tanpa_huruf,
      count(*) filter (where alasan_akhir = 'kata')::bigint as kata,
      count(*) filter (where alasan_akhir = 'pilihan')::bigint as pilihan,
      count(*) filter (where alasan_akhir = 'duplikat')::bigint as duplikat
    from ditandai
  ), halaman as (
    select review_id, tanggal_ulasan, rating, ulasan
    from ditandai
    where alasan_akhir is null
    order by review_id
    offset greatest(0, p_halaman) * greatest(1, least(p_batas, 100))
    limit greatest(1, least(p_batas, 100))
  )
  select jsonb_build_object(
    'total', r.total,
    'tersisa', r.tersisa,
    'dibuang', jsonb_build_object('kosong', r.kosong, 'tanpaHuruf', r.tanpa_huruf, 'kata', r.kata, 'pilihan', r.pilihan, 'duplikat', r.duplikat),
    'baris', coalesce((select jsonb_agg(to_jsonb(h) order by h.review_id) from halaman h), '[]'::jsonb)
  )
  from ringkasan r;
$$;

revoke execute on function public.halaman_cleansing(bigint, jsonb, integer, integer) from public;
grant execute on function public.halaman_cleansing(bigint, jsonb, integer, integer) to anon, authenticated, service_role;
