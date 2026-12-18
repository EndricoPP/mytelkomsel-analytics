import { Judul, Kartu } from "@/components/ui";
import { ModelHalaman } from "@/components/model-halaman";

export default function Model() {
  return (
    <>
      <Judul judul="Klasifikasi" ket="Klasifikasi ulasan dengan TF-IDF, SVM, dan Random Forest" />
      <Kartu judul="Alur klasifikasi">
        <p className="mb-3 text-sm text-zinc-600">Klasifikasi menggunakan data berlabel yang disiapkan di Kategori Keluhan. Model mempelajari contoh tersebut, lalu memberi prediksi untuk ulasan baru.</p>
        <ol className="grid gap-3 text-sm text-zinc-600 md:grid-cols-3">
          <li><b className="text-zinc-900">1. TF-IDF</b><br />Mengubah kata pada ulasan menjadi bobot fitur berdasarkan frekuensi dan tingkat keunikannya.</li>
          <li><b className="text-zinc-900">2. SVM</b><br />Mempelajari batas pemisah antar kategori dari fitur ulasan.</li>
          <li><b className="text-zinc-900">3. Random Forest</b><br />Menggabungkan keputusan banyak pohon untuk menentukan kategori.</li>
        </ol>
      </Kartu>
      <ModelHalaman />
    </>
  );
}
