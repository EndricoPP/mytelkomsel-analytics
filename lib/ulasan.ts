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

export type Pengambilan = { id: number; link: string; token: string | null; total: number | null; tersimpan: number };
