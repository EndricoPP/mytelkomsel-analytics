import { Stemmer } from "sastrawijs";

export type Baris = Record<string, unknown>;

export type Aturan = {
  kolom: string;
  hapusKosong: boolean;
  hapusTanpaHuruf: boolean;
  hapusDuplikat: boolean;
  kataDibuang: string[]; // baris yang memuat salah satu kata ini dibuang
  pilihanDibuang: string[]; // dipilih dari daftar pertimbangan, lihat kunciPendek
  kamus: [string, string][]; // [kata asal, kata baku]
  stopword: string[];
  stemming: boolean;
  emoji: [string, string][]; // [emoji, kata]
};

// Bawaan mengikuti sel preprocessing di notebook. Negasi sengaja tidak masuk stopword.
export const ATURAN_AWAL: Aturan = {
  kolom: "",
  hapusKosong: true,
  hapusTanpaHuruf: true,
  hapusDuplikat: true,
  stemming: false, // memotong imbuhan sering menggeser arti (pengguna → guna); bisa dicentang di halaman
  kataDibuang: [],
  pilihanDibuang: [],
  kamus: "gk:tidak ga:tidak gak:tidak nggak:tidak ngga:tidak tdk:tidak yg:yang dgn:dengan utk:untuk udh:sudah udah:sudah blm:belum bgt:banget apk:aplikasi app:aplikasi kouta:kuota quota:kuota lemot:lambat lelet:lambat eror:error pls:pulsa tp:tapi klo:kalau kalo:kalau trs:terus sy:saya gw:saya gue:saya sdh:sudah blom:belum jg:juga aja:saja krn:karena tpi:tapi skrg:sekarang bsa:bisa msk:masuk"
    .split(" ")
    .map((p) => p.split(":") as [string, string]),
  stopword: "yang di ke dari dan atau ini itu saya kami kita nya sih dong deh kok lah pun juga saja untuk dengan pada adalah ya yah nih tuh min admin".split(" "),
  emoji: "👍:bagus 👌:bagus 👏:bagus 🙏:terimakasih 😊:senang 😁:senang 😍:suka 🥰:suka ❤:suka 👎:jelek 😡:marah 🤬:marah 😠:marah 😤:kesal 😢:sedih 😭:sedih 😞:kecewa 😔:kecewa"
    .split(" ")
    .map((p) => p.split(":") as [string, string]),
};

const teksDari = (b: Baris, kolom: string) => String(b[kolom] ?? "").trim();
const pecah = (teks: string) => teks.split(/\s+/).filter(Boolean);

const EMOJI = /\p{Extended_Pictographic}/u;
const HURUF = /\p{L}/u;

// Ulasan yang isinya hanya satu kata atau hanya emoji. Emoji dikelompokkan menurut emoji pertamanya.
export function kunciPendek(teks: string) {
  if (!HURUF.test(teks)) return teks.match(EMOJI)?.[0];
  const kecil = teks.toLowerCase().trim();
  if (/\s/.test(kecil)) return;
  return kecil.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "");
}

export function pertimbangan(data: Baris[], kolom: string) {
  const hitung = new Map<string, number>();
  for (const b of data) {
    const k = kunciPendek(teksDari(b, kolom));
    if (k) hitung.set(k, (hitung.get(k) ?? 0) + 1);
  }
  return [...hitung].sort((a, b) => b[1] - a[1]).slice(0, 30);
}

// Setiap baris yang dibuang dihitung pada alasan pertama yang kena.
export function cleansing(data: Baris[], aturan: Aturan) {
  const dibuang = { kosong: 0, tanpaHuruf: 0, kata: 0, pilihan: 0, duplikat: 0 };
  const pilihan = new Set(aturan.pilihanDibuang);
  const terlihat = new Set<string>();
  const kata = aturan.kataDibuang.map((k) => k.toLowerCase());
  const hasil = data.filter((b) => {
    const teks = teksDari(b, aturan.kolom);
    const kecil = teks.toLowerCase();
    if (aturan.hapusKosong && !teks) return !++dibuang.kosong;
    if (aturan.hapusTanpaHuruf && teks && !HURUF.test(teks) && !EMOJI.test(teks)) return !++dibuang.tanpaHuruf;
    if (kata.some((k) => kecil.includes(k))) return !++dibuang.kata;
    if (pilihan.size && pilihan.has(kunciPendek(teks) ?? "")) return !++dibuang.pilihan;
    if (aturan.hapusDuplikat) {
      const kunci = pecah(kecil).join(" ");
      if (terlihat.has(kunci)) return !++dibuang.duplikat;
      terlihat.add(kunci);
    }
    return true;
  });
  return { hasil, dibuang };
}

const token = (teks: string) =>
  teks
    .toLowerCase()
    .replace(/https?:\/\/\S+|www\.\S+/g, " ")
    .replace(/[^a-z0-9\s\p{Extended_Pictographic}]/gu, " ")
    .replace(/([a-z])\1{2,}/g, "$1")
    .split(/\s+/)
    .filter(Boolean);

let stemmer: Stemmer | undefined;
const dasar = new Map<string, string>(); // tiap kata unik cukup dicari sekali

function kataDasar(kata: string) {
  let hasil = dasar.get(kata);
  if (hasil === undefined) {
    // hanya kata berhuruf; angka dan emoji dibiarkan
    hasil = /^[a-z]+$/.test(kata) ? (stemmer ??= new Stemmer()).stem(kata) : kata;
    dasar.set(kata, hasil);
  }
  return hasil;
}

export function praproses(teks: string, kamus: Map<string, string>, stopword: Set<string>, emoji: Map<string, string>, stemming = false) {
  // Semua emoji dipertahankan; yang ada di kamus diberi artinya.
  return token(teks.replace(/\p{Extended_Pictographic}/gu, (e) => ` ${e} ${emoji.get(e) ?? ""} `))
    .map((t) => kamus.get(t) ?? t)
    .filter((t) => !stopword.has(t))
    .map((t) => (stemming ? kataDasar(t) : t))
    .join(" ");
}

// Saran: emoji yang ada di data tetapi belum punya arti.
export function emojiBaru(data: Baris[], aturan: Aturan) {
  const ada = new Set(aturan.emoji.map(([e]) => e));
  const hitung = new Map<string, number>();
  for (const b of data) {
    for (const e of teksDari(b, aturan.kolom).match(/\p{Extended_Pictographic}/gu) ?? []) {
      if (!ada.has(e)) hitung.set(e, (hitung.get(e) ?? 0) + 1);
    }
  }
  return [...hitung].sort((a, b) => b[1] - a[1]).slice(0, 12);
}

// Saran: kata tanpa huruf vokal yang sering muncul biasanya singkatan.
export function saranSingkatan(data: Baris[], aturan: Aturan) {
  const ada = new Set([...aturan.kamus.map(([a]) => a), ...aturan.stopword]);
  const hitung = new Map<string, number>();
  for (const b of data.slice(0, 20_000)) {
    for (const t of token(teksDari(b, aturan.kolom))) {
      if (/^[b-df-hj-np-tv-z]{2,6}$/.test(t) && !ada.has(t)) hitung.set(t, (hitung.get(t) ?? 0) + 1);
    }
  }
  return [...hitung].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 12);
}
