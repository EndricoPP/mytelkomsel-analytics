-- Batalkan eksperimen cleansing yang dihitung di Supabase.
drop function if exists public.proses_batch_cleansing(uuid, integer);
drop function if exists public.mulai_pekerjaan_cleansing(bigint, jsonb);
drop function if exists public.halaman_cleansing(bigint, jsonb, integer, integer);

drop table if exists public.hasil_cleansing;
drop table if exists public.kunci_duplikat_cleansing;
drop table if exists public.pekerjaan_cleansing;
