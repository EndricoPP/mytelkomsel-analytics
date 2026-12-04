-- Pengunjung website boleh MEMBACA data ulasan. Menulis dan menghapus tetap hanya untuk secret key.
begin;

revoke insert, update, delete, truncate on public.pengambilan, public.ulasan from anon, authenticated;
grant select on public.pengambilan, public.ulasan to anon, authenticated;

create policy "pengambilan bisa dibaca siapa saja"
  on public.pengambilan for select
  to anon, authenticated
  using (true);

create policy "ulasan bisa dibaca siapa saja"
  on public.ulasan for select
  to anon, authenticated
  using (true);

commit;
