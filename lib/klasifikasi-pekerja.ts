import { latihModel, prediksiModel, type Dokumen } from "@/lib/klasifikasi";
import { ATURAN_AWAL, praproses, type Aturan } from "@/lib/bersihkan";

onmessage = ({ data }: MessageEvent<Dokumen[] | { tipe: "latih"; dokumen: Dokumen[] } | { tipe: "prediksi"; dokumen: Dokumen[]; teks: string[]; aturan?: Aturan }>) => {
  try {
    if (Array.isArray(data)) postMessage({ hasil: latihModel(data) });
    else if (data.tipe === "latih") postMessage({ hasil: latihModel(data.dokumen) });
    else {
      const aturan = data.aturan ?? ATURAN_AWAL;
      const teks = data.teks.map((baris) => praproses(baris, new Map(aturan.kamus), new Set(aturan.stopword), new Map(aturan.emoji), aturan.stemming));
      postMessage({ prediksi: prediksiModel(data.dokumen, teks) });
    }
  } catch (e) {
    postMessage({ pesan: (e as Error).message });
  }
};
