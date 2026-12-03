import Link from "next/link";
import { Judul, Kartu } from "@/components/ui";

export default function Operasional() {
  return (
    <>
      <Judul judul="Sistem" ket="Infrastruktur dan pekerjaan lanjutan" />
      <Kartu judul="Daftar kerja">
        <ul className="list-disc space-y-2 pl-5">
          <li>Simpan hasil agregat ke tabel Supabase, dashboard membaca dari sana.</li>
          <li>Unggah hasil klasifikasi terbaru dari notebook.</li>
          <li>Pantau kategori baru dan latih ulang model secara berkala.</li>
        </ul>
      </Kartu>
      <Kartu judul="Infrastruktur">
        <p>Aplikasi di Vercel, database di Supabase. <Link href="/status" className="underline">Cek koneksi</Link></p>
      </Kartu>
    </>
  );
}
