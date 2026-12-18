// Web Worker: menyimpan seluruh baris dan menjalankan cleansing di luar thread halaman, supaya tidak macet.
import Papa from "papaparse";
import { ATURAN_AWAL, cleansing, emojiBaru, pertimbangan, praproses, saranSingkatan, type Aturan, type Baris } from "@/lib/bersihkan";
import { contohKategori, hitungKategori, type Atur, type BarisPraproses, type HasilKategori, type UlasanKategori, type UlasanTabelKategori } from "@/lib/kategori";
import { ambilCache, ambilPotongan, hapusCache, simpanCache, simpanPotongan } from "@/lib/simpanan";

export type Jenis = "mentah" | "bersih" | "praproses";
export type Perintah =
  | { tipe: "muat"; asal: string; id: number; versi: number }
  | { tipe: "jeda" }
  | { tipe: "aturan"; aturan: Aturan }
  | { tipe: "unduh"; jenis: Jenis }
  | { tipe: "proses"; kunci: string }
  | { tipe: "halaman"; nomor: number }
  | { tipe: "contoh" }
  | { tipe: "kategori"; atur: Atur }
  | { tipe: "refreshKategori"; atur: Atur; nama: string }
  | { tipe: "halamanKategori"; nama: string; nomor: number }
  | { tipe: "halamanBersih"; nomor: number };

export type Halaman = { sebelum: string; sesudah: string }[];
type BarisDiproses = BarisPraproses & { tanggal_ulasan?: string };
export type Profil = {
  baris: number;
  kosong: number;
  rataSebelum: number;
  rataSesudah: number;
  kataUnik: number;
  kataTeratas: [string, number][];
  emojiTeratas: [string, number][];
};

export type Ringkasan = {
  total: number;
  tersisa: number;
  dibuang: ReturnType<typeof cleansing>["dibuang"];
  singkatan: [string, number][];
  pertimbangan: [string, number][];
  emojiBaru: [string, number][];
  contoh: { sebelum: string; sesudah: string }[];
};

export type Kabar =
  | { tipe: "status"; id: number; jumlah: number; selesai: boolean }
  | { tipe: "ringkasan"; id: number; ringkasan: Ringkasan }
  | { tipe: "berkas"; nama: string; isi: Blob }
  | { tipe: "profil"; kunci: string; profil: Profil }
  | { tipe: "halaman"; nomor: number; baris: Halaman }
  | { tipe: "halamanBersih"; nomor: number; baris: Baris[] }
  | { tipe: "kategori"; hasil: HasilKategori }
  | { tipe: "contohKategori"; nama: string; baris: UlasanKategori[] }
  | { tipe: "halamanKategori"; nama: string; nomor: number; total: number; baris: UlasanTabelKategori[] }
  | { tipe: "galat"; pesan: string };

// Import mewajibkan kolom ini, jadi yang dibersihkan selalu teks ulasan.
const KOLOM = "ulasan";
const PER_PERMINTAAN = 1000;
const PER_POTONGAN = 20_000;
const PER_HALAMAN = 20;
const PER_HALAMAN_KATEGORI = 20;

let id = 0;
let versi = 0;
let baris: Baris[] = [];
let lengkap = false;
let aturan: Aturan = ATURAN_AWAL;
let kendali: AbortController | undefined;
let terakhir: { bersih: Baris[]; ringkasan: Ringkasan } | undefined;
let diproses: BarisDiproses[] = []; // hasil preprocessing terakhir, dipakai tabel dan klasifikasi kategori
let kunciPraproses = "";
let indeksUlasanKategori: Record<string, number[]> = {};
let kategoriSiap = false;
const halamanKategoriMenunggu = new Map<string, number>();

function sidikJariPraproses() {
  return JSON.stringify([aturan.hapusKosong, aturan.hapusTanpaHuruf, aturan.hapusDuplikat, aturan.kataDibuang, aturan.pilihanDibuang, aturan.kamus, aturan.stopword, aturan.emoji, aturan.stemming]);
}

function siapkanPraproses() {
  const { pakai, proses } = siapkan();
  const bersih = cleansing(baris, pakai).hasil;
  diproses = bersih.map((b) => ({
    review_id: String(b.review_id ?? ""),
    rating: Number.isInteger(Number(b.rating)) ? Number(b.rating) : null,
    tanggal_ulasan: String(b.tanggal_ulasan ?? ""),
    sebelum: String(b[KOLOM] ?? ""),
    sesudah: proses(b),
  }));
  kunciPraproses = sidikJariPraproses();
  return diproses;
}

const kirim = (kabar: Kabar) => postMessage(kabar);

function siapkan() {
  const pakai = { ...aturan, kolom: KOLOM };
  const kamus = new Map(aturan.kamus);
  const stopword = new Set(aturan.stopword);
  const emoji = new Map(aturan.emoji);
  const proses = (b: Baris) => praproses(String(b[KOLOM] ?? ""), kamus, stopword, emoji, aturan.stemming);
  return { pakai, proses };
}

// Contoh diutamakan yang benar-benar berubah: ada emoji berarti, stopword, atau singkatan di kamus.
function pilihContoh(data: Baris[]) {
  const emoji = new Set(aturan.emoji.map(([e]) => e));
  const stopword = new Set(aturan.stopword);
  const kamus = new Set(aturan.kamus.map(([a]) => a));
  const kata = (t: string) => t.toLowerCase().split(/[^a-z0-9]+/);
  const beremoji = (t: string) => (t.match(/\p{Extended_Pictographic}/gu) ?? []).some((e) => emoji.has(e));
  const syarat = [
    (t: string) => beremoji(t) && /\p{L}{3}/u.test(t), // kata dan emoji sekaligus
    beremoji,
    (t: string) => kata(t).some((k) => stopword.has(k)),
    (t: string) => kata(t).some((k) => kamus.has(k)),
  ];
  const pilihan = new Set<Baris>();
  for (const cocok of syarat) {
    let n = 0;
    // mulai dari posisi acak supaya contohnya bisa berganti
    const mulai = Math.floor(Math.random() * data.length);
    for (let i = 0; i < data.length; i++) {
      const b = data[(mulai + i) % data.length];
      const t = String(b[KOLOM] ?? "");
      // yang pendek saja supaya enak dibaca
      if (t.length > 160 || pilihan.has(b) || !cocok(t)) continue;
      pilihan.add(b);
      if (++n === (cocok === syarat[0] ? 3 : 1)) break;
    }
  }
  return pilihan.size ? [...pilihan] : data.slice(0, 5);
}

const teratas = (hitung: Map<string, number>) => [...hitung].sort((a, b) => b[1] - a[1]).slice(0, 10);

function prosesSemua(kunci: string) {
  const kata = new Map<string, number>();
  const simbol = new Map<string, number>();
  let sebelum = 0;
  let sesudah = 0;
  let kosong = 0;
  siapkanPraproses();
  diproses.forEach((b) => {
    const asal = b.sebelum;
    const jadi = b.sesudah;
    sebelum += asal.split(/\s+/).filter(Boolean).length;
    if (!jadi) kosong++;
    for (const k of jadi ? jadi.split(" ") : []) {
      const tujuan = /\p{Extended_Pictographic}/u.test(k) ? simbol : kata;
      tujuan.set(k, (tujuan.get(k) ?? 0) + 1);
      if (tujuan === kata) sesudah++;
    }
  });
  const n = diproses.length || 1;
  const profil = { baris: diproses.length, kosong, rataSebelum: sebelum / n, rataSesudah: sesudah / n, kataUnik: kata.size, kataTeratas: teratas(kata), emojiTeratas: teratas(simbol) };
  kirim({ tipe: "profil", kunci, profil });
  kirimHalaman(0);
}

const kirimHalaman = (nomor: number) => kirim({
  tipe: "halaman",
  nomor,
  baris: diproses.slice(nomor * PER_HALAMAN, (nomor + 1) * PER_HALAMAN).map(({ sebelum, sesudah }) => ({ sebelum, sesudah })),
});

function kirimHalamanKategori(nama: string, nomor: number) {
  const indeks = indeksUlasanKategori[nama] ?? [];
  const ulasan = indeks.slice(nomor * PER_HALAMAN_KATEGORI, (nomor + 1) * PER_HALAMAN_KATEGORI);
  kirim({
    tipe: "halamanKategori",
    nama,
    nomor,
    total: indeks.length,
    baris: ulasan.map((i) => ({
      review_id: diproses[i].review_id,
      rating: Number(diproses[i].rating),
      teks: diproses[i].sesudah,
      kategori: nama,
    })),
  });
}

const buatContoh = (data: Baris[], proses: (b: Baris) => string) =>
  pilihContoh(data).map((b) => ({ sebelum: String(b[KOLOM] ?? ""), sesudah: proses(b) }));

// Ganti contoh saja, tanpa menghitung ulang cleansing.
function gantiContoh() {
  if (!terakhir) return;
  const ringkasan = { ...terakhir.ringkasan, contoh: buatContoh(terakhir.bersih, siapkan().proses) };
  kirim({ tipe: "ringkasan", id, ringkasan });
}

function hitung() {
  if (!baris.length) return;
  const { pakai, proses } = siapkan();
  const { hasil, dibuang } = cleansing(baris, pakai);
  const ringkasan = { total: baris.length, tersisa: hasil.length, dibuang, singkatan: saranSingkatan(hasil, pakai), pertimbangan: pertimbangan(baris, KOLOM), emojiBaru: emojiBaru(hasil, pakai), contoh: buatContoh(hasil, proses) };
  terakhir = { bersih: hasil, ringkasan };
  kirim({ tipe: "ringkasan", id, ringkasan });
}

// Cegah sel dibaca sebagai rumus saat CSV dibuka di Excel.
const aman = (v: unknown) => (typeof v === "string" && /^[=+\-@]/.test(v) ? `'${v}` : v);

function unduh(jenis: Jenis) {
  const { pakai, proses } = siapkan();
  const sumber = jenis === "mentah" ? baris : cleansing(baris, pakai).hasil;
  const bagian: string[] = ["﻿"];
  // CSV disusun per potongan, supaya tidak jadi satu teks raksasa.
  for (let i = 0; i < sumber.length; i += PER_POTONGAN) {
    const isi = sumber.slice(i, i + PER_POTONGAN).map((b) => {
      const lengkapi = jenis === "praproses" ? { ...b, teks_praproses: proses(b) } : b;
      return Object.fromEntries(Object.entries(lengkapi).map(([k, v]) => [k, aman(v)]));
    });
    bagian.push(Papa.unparse(isi, { header: i === 0 }), "\r\n");
  }
  const nama = { mentah: "data_mentah.csv", bersih: "data_bersih.csv", praproses: "data_preprocessed.csv" }[jenis];
  kirim({ tipe: "berkas", nama, isi: new Blob(bagian, { type: "text/csv" }) });
}

async function ambil(url: string, signal: AbortSignal): Promise<Baris[]> {
  for (let coba = 1; ; coba++) {
    try {
      const res = await fetch(url, { signal });
      const isi = await res.json();
      if (!res.ok) throw new Error(isi.pesan);
      return isi.baris;
    } catch (e) {
      if (signal.aborted || coba === 3) throw e;
      await new Promise((r) => setTimeout(r, coba * 1500));
    }
  }
}

// Salinan di browser dipakai dulu; dari database hanya diambil yang belum ada.
async function muat(asal: string, signal: AbortSignal) {
  let statusTerakhir = -1;
  let waktuStatusTerakhir = 0;
  const status = (paksa = false) => {
    const sekarang = Date.now();
    if (!paksa && !lengkap && baris.length - statusTerakhir < 20_000 && sekarang - waktuStatusTerakhir < 1000) return;
    statusTerakhir = baris.length;
    waktuStatusTerakhir = sekarang;
    kirim({ tipe: "status", id, jumlah: baris.length, selesai: lengkap });
  };
  let potongan = 0;
  const cache = await ambilCache(id).catch(() => undefined);
  if (cache && cache.tersimpan === versi) {
    const isi: Baris[][] = [];
    for (let n = 0; n < (cache.potongan ?? 0); n++) isi.push((await ambilPotongan(id, n)) ?? []);
    // format lama menyimpan semua baris dalam satu catatan
    const tersalin = cache.baris ?? isi.flat();
    signal.throwIfAborted();
    baris = tersalin;
    potongan = cache.potongan ?? 0;
    lengkap = cache.lengkap && !cache.baris;
    if (cache.baris) {
      await simpanPotongan(id, 0, baris).catch(() => {});
      potongan = 1;
    }
  } else {
    signal.throwIfAborted();
    baris = [];
    lengkap = false;
    await hapusCache(id).catch(() => {});
  }
  status(true);

  let tersalin = baris.length;
  let bisaSimpan = true;
  while (!lengkap) {
    const setelah = String(baris.at(-1)?.review_id ?? "");
    const isi = await ambil(`${asal}/api/db?id=${id}&v=${versi}&setelah=${encodeURIComponent(setelah)}`, signal);
    signal.throwIfAborted();
    for (const b of isi) baris.push(b);
    lengkap = isi.length < PER_PERMINTAAN;
    status();
    if (bisaSimpan && (lengkap || baris.length - tersalin >= PER_POTONGAN)) {
      try {
        await simpanPotongan(id, potongan, baris.slice(tersalin));
        potongan++;
        tersalin = baris.length;
        await simpanCache(id, { tersimpan: versi, potongan, lengkap });
      } catch {
        bisaSimpan = false; // penyimpanan browser penuh: tetap lanjut tanpa salinan
      }
    }
    signal.throwIfAborted();
  }
  hitung();
}

onmessage = ({ data }: MessageEvent<Perintah>) => {
  try {
    if (data.tipe === "aturan") {
      aturan = data.aturan;
      hitung();
    } else if (data.tipe === "halamanBersih") {
      const isi = terakhir?.bersih.slice(data.nomor * PER_HALAMAN, (data.nomor + 1) * PER_HALAMAN) ?? [];
      kirim({ tipe: "halamanBersih", nomor: data.nomor, baris: isi });
    } else if (data.tipe === "kategori") {
      if (lengkap) {
        if (kunciPraproses !== sidikJariPraproses()) siapkanPraproses();
        const hasil = hitungKategori(diproses, siapkan().pakai, data.atur);
        const { indeksUlasan, ...ringkasan } = hasil;
        indeksUlasanKategori = indeksUlasan;
        kategoriSiap = true;
        kirim({ tipe: "kategori", hasil: ringkasan });
        for (const [nama, nomor] of halamanKategoriMenunggu) kirimHalamanKategori(nama, nomor);
        halamanKategoriMenunggu.clear();
      }
    } else if (data.tipe === "refreshKategori") {
      if (lengkap) {
        if (kunciPraproses !== sidikJariPraproses()) siapkanPraproses();
        const baris = contohKategori(diproses, siapkan().pakai, data.atur, data.nama);
        kirim({ tipe: "contohKategori", nama: data.nama, baris });
      }
    } else if (data.tipe === "halamanKategori") {
      if (kategoriSiap) kirimHalamanKategori(data.nama, data.nomor);
      else halamanKategoriMenunggu.set(data.nama, data.nomor);
    } else if (data.tipe === "contoh") {
      gantiContoh();
    } else if (data.tipe === "proses") {
      // data yang belum lengkap tidak diproses, supaya tidak menghasilkan tabel kosong
      if (lengkap) prosesSemua(data.kunci);
    } else if (data.tipe === "halaman") {
      kirimHalaman(data.nomor);
    } else if (data.tipe === "unduh") {
      unduh(data.jenis);
    } else {
      kendali?.abort();
      if (data.tipe === "jeda") return;
      if (data.id !== id || data.versi !== versi) {
        baris = [];
        lengkap = false;
        kunciPraproses = "";
        kategoriSiap = false;
        indeksUlasanKategori = {};
        halamanKategoriMenunggu.clear();
      }
      ({ id, versi } = data);
      const { signal } = (kendali = new AbortController());
      muat(data.asal, signal).catch((e: Error) => !signal.aborted && kirim({ tipe: "galat", pesan: e.message }));
    }
  } catch (e) {
    kirim({ tipe: "galat", pesan: (e as Error).message });
  }
};
