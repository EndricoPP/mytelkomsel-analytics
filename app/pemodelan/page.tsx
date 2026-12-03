import { Batang, Judul, Kartu, Tabel } from "@/components/ui";
import { labelSaran } from "@/lib/data";

export default function Model() {
  return (
    <>
      <Judul judul="Klasifikasi" ket="Pelabelan dan evaluasi model" />
      <Kartu judul="Pra-pelabelan otomatis (kata kunci, belum diverifikasi)">
        <Batang data={labelSaran} />
        <p className="mt-3 text-sm text-zinc-500">Dari sampel yang diekspor ke Excel, label perlu diverifikasi manual (minimal 50 contoh per label) sebelum model dilatih.</p>
      </Kartu>
      <Kartu judul="Evaluasi model">
        <Tabel
          kepala={["Model", "Akurasi", "Precision", "Recall", "Macro-F1"]}
          baris={[
            ["SVM", "–", "–", "–", "–"],
            ["Random Forest", "–", "–", "–", "–"],
          ]}
        />
        <p className="mt-3 text-sm text-zinc-500">Diisi setelah model dilatih.</p>
      </Kartu>
      <Kartu judul="Confusion matrix (baris: aktual, kolom: prediksi)">
        <Tabel
          kepala={["", "Performa", "Pembelian", "Akun", "Pembayaran", "Informasi"]}
          baris={["Performa", "Pembelian", "Akun", "Pembayaran", "Informasi"].map((k) => [k, "–", "–", "–", "–", "–"])}
        />
      </Kartu>
    </>
  );
}
