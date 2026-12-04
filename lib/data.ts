// Angka agregat dari output notebook Big_Data.ipynb (snapshot, belum otomatis).

export const ringkasan = {
  totalPlayStore: "±12 juta",
  mentah: 1_000_000,
  tanpaHuruf: 11_654,
  duplikat: 318_503,
  bersih: 669_843,
  kandidatKeluhan: 437_549,
  periode: "4 Nov 2021 – 9 Nov 2026",
};

export const rating = [
  { label: "1 bintang", mentah: 405_397, bersih: 372_331 },
  { label: "2 bintang", mentah: 59_765, bersih: 53_831 },
  { label: "3 bintang", mentah: 56_334, bersih: 43_491 },
  { label: "4 bintang", mentah: 67_769, bersih: 35_387 },
  { label: "5 bintang", mentah: 410_735, bersih: 164_803 },
];

export const versi = [
  { label: "9.1.0", nilai: 51_708 },
  { label: "8.7.0", nilai: 45_274 },
  { label: "6.12.2", nilai: 41_044 },
  { label: "6.9.1", nilai: 36_503 },
  { label: "6.8.0", nilai: 33_750 },
];

// [dimensi, aturan, % mentah, % bersih]
export const kualitas: [string, string, number, number][] = [
  ["Completeness", "Teks ulasan tidak kosong", 100, 100],
  ["Completeness", "Versi aplikasi terisi", 81.23, 78.89],
  ["Validity", "Rating 1 sampai 5", 100, 100],
  ["Validity", "Tanggal valid", 100, 100],
  ["Validity", "Teks mengandung huruf", 98.83, 100],
  ["Consistency", "Format versi seragam", 95.61, 96.38],
  ["Uniqueness", "review_id unik", 100, 100],
  ["Uniqueness", "Teks ulasan unik", 67.15, 100],
  ["Accuracy", "Perkiraan berbahasa Indonesia (sampel)", 91.09, 91.13],
  ["Timeliness", "Ulasan 2 tahun terakhir", 32.41, 38.44],
];

// Saran otomatis berbasis kata kunci, BELUM diverifikasi manusia.
export const labelSaran = [
  { label: "Performa Aplikasi", nilai: 74_432 },
  { label: "Pembelian Produk", nilai: 30_043 },
  { label: "Akses Akun", nilai: 16_943 },
  { label: "Pembayaran", nilai: 16_541 },
  { label: "Informasi Akun dan Produk", nilai: 12_408 },
  { label: "Perlu dicek", nilai: 287_182 },
];
