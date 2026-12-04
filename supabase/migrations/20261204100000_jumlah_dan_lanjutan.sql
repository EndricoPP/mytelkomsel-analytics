-- CLI tidak membungkus migrasi dalam transaksi, padahal lock table membutuhkannya.
begin;

-- jumlah: hitungan pasti, dijaga trigger (menghitung ulang jutaan baris tiap buka halaman terlalu lambat).
-- sumber: link toko untuk menambah data. batas/token_baru: posisi pengambilan ulasan terbaru yang belum selesai.
alter table public.pengambilan
  add column jumlah bigint not null default 0,
  add column sumber text,
  add column batas timestamptz,
  add column token_baru text;

-- tahan penulisan selama hitungan awal, supaya tidak ada baris yang terlewat
lock table public.ulasan in share mode;

update public.pengambilan p
set jumlah = (select count(*) from public.ulasan u where u.pengambilan_id = p.id),
    sumber = case when p.link like 'https://%' then p.link end;

create function public.ubah_jumlah_ulasan()
returns trigger
language plpgsql
as $$
begin
  update public.pengambilan p
  set jumlah = p.jumlah + case when tg_op = 'INSERT' then k.n else -k.n end
  from (select pengambilan_id, count(*) as n from kena group by pengambilan_id) k
  where p.id = k.pengambilan_id;
  return null;
end;
$$;

create trigger ulasan_ditambah after insert on public.ulasan
  referencing new table as kena for each statement execute function public.ubah_jumlah_ulasan();
create trigger ulasan_dihapus after delete on public.ulasan
  referencing old table as kena for each statement execute function public.ubah_jumlah_ulasan();

commit;
