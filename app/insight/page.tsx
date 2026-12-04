import { angka, Judul, Kartu } from "@/components/ui";
import { rating, ringkasan } from "@/lib/data";

export default function Hasil() {
  const persen = (n: number, total: number) => `${((n / total) * 100).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;
  const rendah = (k: "mentah" | "bersih") => rating.slice(0, 3).reduce((s, r) => s + r[k], 0);

  return (
    <>
      <Judul judul="Insight" ket="Temuan dari data ulasan" />
      <Kartu judul="Temuan awal dari eksplorasi data">
        <ul className="list-disc space-y-2 pl-5">
          <li>Rating 1–3 mencakup {persen(rendah("mentah"), ringkasan.mentah)} data mentah dan {persen(rendah("bersih"), ringkasan.bersih)} data bersih.</li>
          <li>Ulasan 5 bintang turun dari {angka(rating[4].mentah)} menjadi {angka(rating[4].bersih)} setelah cleansing. Penghapusan duplikat mengubah komposisi rating, jadi sebutkan ini saat melaporkan.</li>
        </ul>
      </Kartu>
      <Kartu judul="Kategori keluhan terbanyak dan rekomendasi">
        <p className="text-zinc-500">Menunggu hasil klasifikasi.</p>
      </Kartu>
    </>
  );
}
