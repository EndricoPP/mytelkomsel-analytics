// Nama kolom mengikuti database hasil scraping di notebook.
export type Ulasan = {
  review_id: string;
  tanggal_ulasan: string;
  rating: number | null;
  ulasan: string;
  versi_aplikasi: string;
};

// Satu potongan hasil. token berisi posisi berikutnya, null kalau sudah habis.
export type Potongan = { ulasan: Ulasan[]; token: string | null; total: number | null };

// sumber: link toko. token: posisi ulasan lama berikutnya. batas: terisi kalau pengambilan ulasan terbaru belum selesai.
export type Pengambilan = { id: number; link: string; sumber: string | null; token: string | null; total: number | null; batas: string | null; tersimpan: number };
