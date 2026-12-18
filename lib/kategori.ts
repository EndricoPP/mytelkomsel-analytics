// Kategori keluhan yang diatur dari web, dan saran label berdasarkan kata kunci.
import { praproses, type Aturan } from "@/lib/bersihkan";

export type Kategori = { nama: string; cakupan: string; kata: string[]; aktif: boolean };
export type Atur = { daftar: Kategori[]; rating: number[]; minKata: number };

export type HasilKategori = {
  bersih: number;
  keluhan: number;
  jumlah: [string, number][]; // [nama kategori, jumlah ulasan]
  contohUlasan: Record<string, UlasanKategori[]>;
  perluDicek: number;
  totalPerKategori: number;
  saran: [string, number][]; // [kata atau frasa, jumlah ulasan Perlu dicek yang memuatnya]
  contohSaran: Record<string, string[]>;
  kataPerKategori: Record<string, [string, number][]>;
  alasanSaran: Record<string, { kata: [string, number][]; kategori: [string, number, string[]][] }>;
  dataLatihModel: { teks: string; label: string }[];
  totalDataLatihModel: number;
};

export type BarisPraproses = { review_id: string; rating: number | null; sebelum: string; sesudah: string };
export type UlasanKategori = { review_id: string; rating: number; teks: string };
export type UlasanTabelKategori = UlasanKategori & { kategori: string };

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
const MAKS_DATA_LATIH_PER_KATEGORI = 100;

type KategoriSiap = { nama: string; kata: string[] };

function siapkanKategori(aturan: Aturan, atur: Atur): KategoriSiap[] {
  const kamus = new Map(aturan.kamus);
  const stopword = new Set(aturan.stopword);
  const emoji = new Map(aturan.emoji);
  const rapi = (t: string) => praproses(t, kamus, stopword, emoji, aturan.stemming);
  return atur.daftar.filter((k) => k.aktif).map((k) => ({ nama: k.nama, kata: k.kata.map((t) => ` ${rapi(t)} `).filter((x) => x.trim()) }));
}

function klasifikasikan(teks: string, aktif: KategoriSiap[]) {
  let pilihan = "";
  let tertinggi = 0;
  let seri = false;
  for (const kategori of aktif) {
    let skor = 0;
    for (const kata of kategori.kata) if (teks.includes(kata)) skor++;
    if (skor > tertinggi) {
      tertinggi = skor;
      pilihan = kategori.nama;
      seri = false;
    } else if (skor > 0 && skor === tertinggi) seri = true;
  }
  return seri ? "" : pilihan;
}

export function contohKategori(data: BarisPraproses[], aturan: Aturan, atur: Atur, nama: string): UlasanKategori[] {
  const aktif = siapkanKategori(aturan, atur);
  const rating = new Set(atur.rating);
  const contoh: UlasanKategori[] = [];
  for (const baris of data) {
    if (!rating.has(Number(baris.rating)) || baris.sebelum.trim().split(/\s+/).length < atur.minKata) continue;
    const teks = ` ${baris.sesudah.trim()} `;
    const label = klasifikasikan(teks, aktif) || PERLU_DICEK;
    if (label !== nama) continue;
    contoh.push({ review_id: baris.review_id, rating: Number(baris.rating), teks: baris.sesudah });
    if (contoh.length === 5) break;
  }
  return contoh;
}

export function hitungKategori(data: BarisPraproses[], aturan: Aturan, atur: Atur): HasilKategori & { indeksUlasan: Record<string, number[]> } {
  // Ulasan memakai teks hasil dari tabel preprocessing. Hanya kata kunci yang dinormalisasi di sini.
  const stopword = new Set(aturan.stopword);
  const aktif = siapkanKategori(aturan, atur);
  const rating = new Set(atur.rating);
  const jumlah = new Map(aktif.map((k) => [k.nama, 0]));
  const contohUlasan: Record<string, UlasanKategori[]> = {};
  let keluhan = 0;
  let perluDicek = 0;
  const dipakai = new Set(aktif.flatMap((k) => k.kata.map((x) => x.trim())));
  const hitung = new Map<string, number>();
  const contohSaran: Record<string, string[]> = {};
  const kataPerKategori: Record<string, Map<string, number>> = {};
  const indeksUlasan: Record<string, number[]> = {};
  const dataLatihModel = new Map<string, { teks: string; label: string }[]>();
  const totalDataLatih = new Map<string, number>();
  const relasiKata: Record<string, Map<string, number>> = {};
  const relasiKategori: Record<string, Map<string, { jumlah: number; bukti: Map<string, number> }>> = {};

  for (let i = 0; i < data.length; i++) {
    const b = data[i];
    if (!rating.has(Number(b.rating))) continue;
    const asli = b.sebelum.trim();
    if (asli.split(/\s+/).length < atur.minKata) continue;
    keluhan++;
    const teks = ` ${b.sesudah.trim()} `;
    const pilihan = klasifikasikan(teks, aktif);
    const id = b.review_id;
    const nama = pilihan || PERLU_DICEK;
    if (pilihan) {
      const total = (totalDataLatih.get(pilihan) ?? 0) + 1;
      totalDataLatih.set(pilihan, total);
      const sampel = dataLatihModel.get(pilihan) ?? [];
      if (sampel.length < MAKS_DATA_LATIH_PER_KATEGORI) {
        sampel.push({ teks: b.sesudah, label: pilihan });
        dataLatihModel.set(pilihan, sampel);
      } else {
        const posisi = Math.floor(Math.random() * total);
        if (posisi < MAKS_DATA_LATIH_PER_KATEGORI) sampel[posisi] = { teks: b.sesudah, label: pilihan };
      }
    }
    if (nama === PERLU_DICEK) perluDicek++;
    else jumlah.set(nama, (jumlah.get(nama) ?? 0) + 1);
    if (!pilihan && perluDicek <= PER_SARAN) {
      const kata = teks.trim().split(" ");
      const penting = (k: string) => k.length > 2 && /^[a-z]+$/.test(k) && !stopword.has(k) && !UMUM.has(k);
      const frasa = new Set<string>();
      kata.forEach((k, i) => {
        if (penting(k)) frasa.add(k);
        const dua = `${k} ${kata[i + 1]}`;
        if (i + 1 < kata.length && penting(kata[i + 1]) && (penting(k) || k === "tidak")) frasa.add(dua);
      });
      for (const f of frasa) if (!dipakai.has(f)) {
        hitung.set(f, (hitung.get(f) ?? 0) + 1);
        const daftarSaran = (contohSaran[f] ??= []);
        if (daftarSaran.length < 5 && teks.length <= 500) daftarSaran.push(teks.trim());
        const kataPendukung = (relasiKata[f] ??= new Map<string, number>());
        for (const pendukung of new Set(kata.filter((x) => penting(x) && x !== f && !f.split(" ").includes(x)))) {
          kataPendukung.set(pendukung, (kataPendukung.get(pendukung) ?? 0) + 1);
        }
        for (const kategori of aktif) {
          const cocok = kategori.kata.filter((k) => teks.includes(k));
          if (!cocok.length) continue;
          const kategoriPendukung = (relasiKategori[f] ??= new Map());
          const dukungan = kategoriPendukung.get(kategori.nama) ?? { jumlah: 0, bukti: new Map<string, number>() };
          dukungan.jumlah++;
          for (const k of cocok) dukungan.bukti.set(k.trim(), (dukungan.bukti.get(k.trim()) ?? 0) + 1);
          kategoriPendukung.set(kategori.nama, dukungan);
        }
      }
    }
    const hitungKata = (kataPerKategori[nama] ??= new Map<string, number>());
    for (const kata of new Set(teks.trim().split(/\s+/).filter((x) => x.length > 2 && /^[a-z]+$/.test(x)))) {
      hitungKata.set(kata, (hitungKata.get(kata) ?? 0) + 1);
    }
    const daftar = (contohUlasan[nama] ??= []);
    if (daftar.length < 5) daftar.push({ review_id: id, rating: Number(b.rating), teks: b.sesudah });
    (indeksUlasan[nama] ??= []).push(i);
  }
  const saran = [...hitung].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 30);
  const alasanSaran = Object.fromEntries(saran.map(([f]) => [f, {
    kata: [...(relasiKata[f] ?? new Map())].sort((a, b) => b[1] - a[1]).slice(0, 8),
    kategori: [...(relasiKategori[f] ?? new Map())]
      .map(([nama, dukungan]) => [nama, dukungan.jumlah, [...dukungan.bukti].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([bukti]) => bukti)] as [string, number, string[]])
      .sort((a, b) => b[1] - a[1]),
  }]));
  return {
    saran,
    contohSaran,
    alasanSaran,
    dataLatihModel: [...dataLatihModel.values()].flat(),
    totalDataLatihModel: [...totalDataLatih.values()].reduce((jumlah, total) => jumlah + total, 0),
    kataPerKategori: Object.fromEntries(Object.entries(kataPerKategori).map(([nama, kata]) => [nama, [...kata].sort((a, b) => b[1] - a[1]).slice(0, 25)])),
    bersih: data.length,
    keluhan,
    jumlah: [...jumlah],
    contohUlasan,
    indeksUlasan,
    perluDicek,
    totalPerKategori: keluhan,
  };
}
