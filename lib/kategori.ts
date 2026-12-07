// Kategori keluhan yang diatur dari web, dan saran label berdasarkan kata kunci.
import { cleansing, praproses, type Aturan, type Baris } from "@/lib/bersihkan";

export type Kategori = { nama: string; cakupan: string; kata: string[]; aktif: boolean };
export type Atur = { daftar: Kategori[]; rating: number[]; minKata: number };

export type HasilKategori = {
  bersih: number;
  keluhan: number;
  jumlah: [string, number][]; // [nama kategori, jumlah ulasan]
  contoh: Record<string, string[]>;
  perluDicek: number;
  saran: [string, number][]; // [kata atau frasa, jumlah ulasan Perlu dicek yang memuatnya]
};

export const PERLU_DICEK = "Perlu dicek";

const baru = (nama: string, cakupan: string, kata: string): Kategori => ({ nama, cakupan, kata: kata.split(", "), aktif: true });

// Isian awal saja, semuanya bisa diubah dari halaman Kategori Keluhan.
export const ATUR_AWAL: Atur = {
  daftar: [
    baru("Akses Akun", "Login, OTP, verifikasi, pendaftaran", "login, log in, otp, verifikasi, kode verifikasi, tidak bisa masuk, daftar ulang"),
    baru("Pembelian Produk", "Pembelian paket atau pulsa gagal, produk tidak masuk", "beli paket, beli pulsa, beli kuota, pembelian, gagal beli, tidak bisa beli, paket tidak masuk, kuota tidak masuk"),
    baru("Pembayaran", "Metode bayar, saldo terpotong, tagihan ganda, refund", "pembayaran, bayar, saldo, terpotong, kepotong, refund, dana, gopay, ovo, shopeepay, transfer, tagihan"),
    baru("Informasi Akun dan Produk", "Kuota, pulsa, masa aktif, poin, info paket", "sisa kuota, sisa pulsa, sisa paket, masa aktif, informasi, info, poin, riwayat, tidak muncul"),
    baru("Performa Aplikasi", "Error, force close, lambat, masalah setelah update", "error, bug, crash, force close, loading, lambat, tidak bisa dibuka, tidak bisa buka, update"),
  ],
  rating: [1, 2, 3],
  minKata: 4,
};

// Kata yang terlalu umum untuk menandai satu jenis keluhan.
const UMUM = new Set("tidak bisa sudah ada jadi mau karena sama lagi malah banget terus sangat padahal tolong mohon kenapa makin tapi kalau belum aplikasi telkomsel nya saya aku mytelkomsel apa buat bagus baik lebih selalu masih hanya harus setiap sekarang jelek parah kecewa gimana dulu semakin udah kok".split(" "));
const PER_SARAN = 50_000; // cukup untuk melihat kata yang sering, tanpa menghabiskan memori
const KOSONG = new Set<string>();
const TANPA_EMOJI = new Map<string, string>();

export function hitungKategori(data: Baris[], aturan: Aturan, atur: Atur): HasilKategori {
  const { hasil } = cleansing(data, aturan);
  // teks dan kata kunci dirapikan dengan kamus yang sama, jadi "ga bisa" cocok dengan "tidak bisa"
  const kamus = new Map(aturan.kamus);
  const rapi = (t: string) => ` ${praproses(t, kamus, KOSONG, TANPA_EMOJI)} `;
  const aktif = atur.daftar.filter((k) => k.aktif).map((k) => ({ nama: k.nama, kata: k.kata.map(rapi).filter((x) => x.trim()) }));
  const rating = new Set(atur.rating);
  const jumlah = new Map(aktif.map((k) => [k.nama, 0]));
  const contoh: Record<string, string[]> = {};
  let keluhan = 0;
  let perluDicek = 0;
  const stopword = new Set(aturan.stopword);
  const dipakai = new Set(aktif.flatMap((k) => k.kata.map((x) => x.trim())));
  const hitung = new Map<string, number>();

  for (const b of hasil) {
    if (!rating.has(Number(b.rating))) continue;
    const asli = String(b.ulasan ?? "").trim();
    if (asli.split(/\s+/).length < atur.minKata) continue;
    keluhan++;
    const teks = rapi(asli);
    let pilihan = "";
    let tertinggi = 0;
    let seri = false;
    for (const k of aktif) {
      let skor = 0;
      for (const kata of k.kata) if (teks.includes(kata)) skor++;
      if (skor > tertinggi) {
        tertinggi = skor;
        pilihan = k.nama;
        seri = false;
      } else if (skor > 0 && skor === tertinggi) seri = true;
    }
    if (seri) pilihan = ""; // seri pada skor tertinggi: biar diperiksa manusia
    const nama = pilihan || PERLU_DICEK;
    if (pilihan) jumlah.set(pilihan, jumlah.get(pilihan)! + 1);
    else if (++perluDicek <= PER_SARAN) {
      const kata = teks.trim().split(" ");
      const penting = (k: string) => k.length > 2 && /^[a-z]+$/.test(k) && !stopword.has(k) && !UMUM.has(k);
      const frasa = new Set<string>();
      kata.forEach((k, i) => {
        if (penting(k)) frasa.add(k);
        const dua = `${k} ${kata[i + 1]}`;
        if (i + 1 < kata.length && penting(kata[i + 1]) && (penting(k) || k === "tidak")) frasa.add(dua);
      });
      for (const f of frasa) if (!dipakai.has(f)) hitung.set(f, (hitung.get(f) ?? 0) + 1);
    }
    const daftar = (contoh[nama] ??= []);
    if (daftar.length < 5 && asli.length <= 200) daftar.push(asli);
  }
  const saran = [...hitung].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 30);
  return { saran, bersih: hasil.length, keluhan, jumlah: [...jumlah], contoh, perluDicek };
}
