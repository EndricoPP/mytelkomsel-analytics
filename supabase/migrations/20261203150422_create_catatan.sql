create table public.catatan (
  id bigint generated always as identity primary key,
  isi text not null,
  created_at timestamptz not null default now()
);

alter table public.catatan enable row level security;

grant select on public.catatan to anon, authenticated;

create policy "catatan bisa dibaca siapa saja"
  on public.catatan for select
  to anon, authenticated
  using (true);

insert into public.catatan (isi) values ('Halo dari migrasi pertama');