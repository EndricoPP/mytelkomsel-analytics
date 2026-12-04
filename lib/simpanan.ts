// Data lama yang tersimpan di browser (sebelum semuanya masuk database).
export type Impor = {
  asal: string;
  data: Record<string, unknown>[];
  // Diisi kalau pengambilan dari link belum selesai, supaya bisa dilanjutkan.
  lanjut?: { token: string; total: number | null; target: number };
};

function jalankan<T>(mode: IDBTransactionMode, aksi: (s: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const buka = indexedDB.open("mytelkomsel", 1);
    buka.onupgradeneeded = () => buka.result.createObjectStore("impor");
    buka.onerror = () => reject(buka.error);
    buka.onsuccess = () => {
      const db = buka.result;
      const tx = db.transaction("impor", mode);
      const permintaan = aksi(tx.objectStore("impor"));
      tx.oncomplete = () => { resolve(permintaan.result); db.close(); };
      tx.onerror = tx.onabort = () => { reject(tx.error); db.close(); };
    };
  });
}

export const ambilImpor = () => jalankan<Impor | undefined>("readonly", (s) => s.get("terakhir"));
export const hapusImpor = () => jalankan("readwrite", (s) => s.delete("terakhir"));

// Salinan data untuk cleansing, dipecah per potongan supaya tidak diambil ulang dari database.
// baris hanya ada di salinan format lama.
export type Cache = { tersimpan: number; potongan?: number; lengkap: boolean; baris?: Record<string, unknown>[] };

export const ambilCache = (id: number) => jalankan<Cache | undefined>("readonly", (s) => s.get(`cache-${id}`));
export const simpanCache = (id: number, isi: Cache) => jalankan("readwrite", (s) => s.put(isi, `cache-${id}`));
export const ambilPotongan = (id: number, n: number) => jalankan<Record<string, unknown>[] | undefined>("readonly", (s) => s.get(`cache-${id}-${n}`));
export const simpanPotongan = (id: number, n: number, baris: Record<string, unknown>[]) => jalankan("readwrite", (s) => s.put(baris, `cache-${id}-${n}`));

export async function hapusCache(id: number) {
  await jalankan("readwrite", (s) => s.delete(`cache-${id}`));
  await jalankan("readwrite", (s) => s.delete(IDBKeyRange.bound(`cache-${id}-`, `cache-${id}-~`)));
}
