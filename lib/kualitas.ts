// Angka halaman Kualitas Data, dihitung dari baris asli dan hasil cleansing.
import { cleansing, type Aturan, type Baris } from "@/lib/bersihkan";

export type Kualitas = {
  mentah: number;
  bersih: number;
  dibuang: ReturnType<typeof cleansing>["dibuang"];
  rating: { mentah: number[]; bersih: number[] }; // bintang 1 sampai 5
  versi: { label: string; nilai: number }[];
  dimensi: [string, string, number, number, string][]; // [dimensi, aturan, % mentah, % bersih, tindakan]
};

const teks = (v: unknown) => String(v ?? "").trim();

function ukur(data: Baris[], sejak: number) {
  const rating = [0, 0, 0, 0, 0];
  const versi = new Map<string, number>();
  const id = new Set<string>();
  const unik = new Set<string>();
  let berteks = 0, berversi = 0, ratingSah = 0, tanggalSah = 0, berhuruf = 0, seragam = 0, baru = 0;
  for (const b of data) {
    const ulasan = teks(b.ulasan);
    if (ulasan) berteks++;
    // sama dengan cleansing: ulasan berisi emoji saja tetap dianggap berisi
    if (/[\p{L}\p{Extended_Pictographic}]/u.test(ulasan)) berhuruf++;
    unik.add(ulasan.toLowerCase().split(/\s+/).join(" "));
    id.add(teks(b.review_id));
    const v = teks(b.versi_aplikasi);
    if (v) {
      berversi++;
      versi.set(v, (versi.get(v) ?? 0) + 1);
      if (/^\d+\.\d+\.\d+$/.test(v)) seragam++;
    }
    const r = Number(b.rating);
    if (Number.isInteger(r) && r >= 1 && r <= 5) {
      ratingSah++;
      rating[r - 1]++;
    }
    const t = Date.parse(teks(b.tanggal_ulasan));
    if (!Number.isNaN(t)) {
      tanggalSah++;
      if (t >= sejak) baru++;
    }
  }
  const persen = (n: number, dari = data.length) => (dari ? Math.round((n / dari) * 10_000) / 100 : 0);
  const nilai = [persen(berteks), persen(berversi), persen(ratingSah), persen(tanggalSah), persen(berhuruf), persen(seragam, berversi), persen(id.size), persen(unik.size), persen(baru)];
  return { rating, versi, nilai };
}

const DIMENSI: [string, string][] = [
  ["Completeness", "Teks ulasan tidak kosong"],
  ["Completeness", "Versi aplikasi terisi"],
  ["Validity", "Rating 1 sampai 5"],
  ["Validity", "Tanggal valid"],
  ["Validity", "Teks mengandung huruf atau emoji"],
  ["Consistency", "Format versi seragam (angka.angka.angka)"],
  ["Uniqueness", "review_id unik"],
  ["Uniqueness", "Teks ulasan unik"],
  ["Timeliness", "Ulasan 2 tahun terakhir"],
];

// Pemeriksaan yang punya pasangan di cleansing mengikuti centang di Sumber Data.
function tindakan(nama: string, aturan: Aturan) {
  const pakai: Record<string, boolean> = {
    "Teks ulasan tidak kosong": aturan.hapusKosong,
    "Teks mengandung huruf atau emoji": aturan.hapusTanpaHuruf,
    "Teks ulasan unik": aturan.hapusDuplikat,
  };
  if (!(nama in pakai)) return "Hanya diperiksa";
  return pakai[nama] ? "Dibuang saat cleansing" : "Dibiarkan (centang dimatikan)";
}

export function periksaKualitas(data: Baris[], aturan: Aturan): Kualitas {
  const { hasil, dibuang } = cleansing(data, aturan);
  // "2 tahun terakhir" dihitung mundur dari ulasan paling baru di data
  let akhir = 0;
  for (const b of data) akhir = Math.max(akhir, Date.parse(teks(b.tanggal_ulasan)) || 0);
  const sejak = akhir - 2 * 365 * 24 * 60 * 60 * 1000;
  const mentah = ukur(data, sejak);
  const bersih = ukur(hasil, sejak);
  return {
    mentah: data.length,
    bersih: hasil.length,
    dibuang,
    rating: { mentah: mentah.rating, bersih: bersih.rating },
    versi: [...mentah.versi].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([label, nilai]) => ({ label, nilai })),
    dimensi: DIMENSI.map(([d, a], i) => [d, a, mentah.nilai[i], bersih.nilai[i], tindakan(a, aturan)]),
  };
}
