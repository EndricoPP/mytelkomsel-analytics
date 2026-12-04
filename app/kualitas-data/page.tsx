import { angka, Batang, Judul, Kartu, Statistik, Tabel } from "@/components/ui";
import { kualitas, rating, ringkasan, versi } from "@/lib/data";

export default function Persiapan() {
  return (
    <>
      <Judul judul="Kualitas Data" ket="Hasil pembersihan dan pemeriksaan data" />
      <Statistik
        item={[
          ["Data mentah", angka(ringkasan.mentah)],
          ["Teks tanpa huruf dibuang", angka(ringkasan.tanpaHuruf)],
          ["Duplikat teks dibuang", angka(ringkasan.duplikat)],
          ["Data bersih", angka(ringkasan.bersih)],
        ]}
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <Kartu judul="Rating, data mentah">
          <Batang data={rating.map((r) => ({ label: r.label, nilai: r.mentah }))} />
        </Kartu>
        <Kartu judul="Rating, data bersih">
          <Batang data={rating.map((r) => ({ label: r.label, nilai: r.bersih }))} />
        </Kartu>
      </div>
      <Kartu judul="Kualitas data">
        <Tabel
          kepala={["Dimensi", "Aturan", "Mentah", "Bersih"]}
          baris={kualitas.map(([d, a, m, b]) => [d, a, `${m.toLocaleString("id-ID")}%`, `${b.toLocaleString("id-ID")}%`])}
        />
      </Kartu>
      <Kartu judul="5 versi aplikasi dengan ulasan terbanyak (data mentah)">
        <Batang data={versi} />
      </Kartu>
    </>
  );
}
