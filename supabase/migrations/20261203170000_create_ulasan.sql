-- Satu baris per aplikasi yang pernah diambil, sekaligus menyimpan posisi lanjutan.
create table public.pengambilan (
  id bigint generated always as identity primary key,
  link text not null unique,
  token text,                       -- posisi berikutnya, kosong kalau sudah habis
  total integer,                    -- jumlah ulasan menurut toko
  diperbarui timestamptz not null default now()
);

create table public.ulasan (
  pengambilan_id bigint not null references public.pengambilan (id) on delete cascade,
  review_id text not null,
  tanggal_ulasan timestamptz,
  rating smallint,
  ulasan text,
  versi_aplikasi text,
  primary key (pengambilan_id, review_id)  -- ulasan yang sama tidak bisa dobel
);

create index ulasan_terbaru on public.ulasan (pengambilan_id, tanggal_ulasan desc);

-- RLS aktif tanpa policy: pengunjung website (anon) tidak bisa membaca atau menulis.
alter table public.pengambilan enable row level security;
alter table public.ulasan enable row level security;

-- Hanya server yang memakai secret key (service_role) yang diberi akses.
grant select, insert, update, delete on public.pengambilan, public.ulasan to service_role;

-- Menghapus data besar sedikit demi sedikit supaya tidak kena batas waktu.
create function public.hapus_ulasan_sebagian(p_id bigint, p_batas integer)
returns integer
language sql
as $$
  with kena as (
    delete from public.ulasan
    where pengambilan_id = p_id
      and review_id in (select review_id from public.ulasan where pengambilan_id = p_id limit p_batas)
    returning 1
  )
  select count(*)::integer from kena;
$$;

revoke execute on function public.hapus_ulasan_sebagian from public, anon, authenticated;
grant execute on function public.hapus_ulasan_sebagian to service_role;
