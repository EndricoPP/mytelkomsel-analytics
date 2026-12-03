export type Baris = Record<string, unknown>;

export type Aturan = {
  kolom: string;
  hapusKosong: boolean;
  hapusTanpaHuruf: boolean;
  hapusDuplikat: boolean;
  minKata: number;
  kataDibuang: string[]; // baris yang memuat salah satu kata ini dibuang
  kamus: [string, string][]; // [kata asal, kata baku]
  stopword: string[];
};

// Bawaan mengikuti sel preprocessing di notebook. Negasi sengaja tidak masuk stopword.
export const ATURAN_AWAL: Aturan = {
  kolom: "",
  hapusKosong: true,
  hapusTanpaHuruf: true,
  hapusDuplikat: true,
  minKata: 1,
  kataDibuang: [],
  kamus: "gk:tidak ga:tidak gak:tidak nggak:tidak ngga:tidak tdk:tidak yg:yang dgn:dengan utk:untuk udh:sudah udah:sudah blm:belum bgt:banget apk:aplikasi app:aplikasi kouta:kuota quota:kuota lemot:lambat lelet:lambat eror:error pls:pulsa tp:tapi klo:kalau kalo:kalau trs:terus sy:saya gw:saya gue:saya sdh:sudah blom:belum jg:juga aja:saja krn:karena tpi:tapi skrg:sekarang bsa:bisa msk:masuk"
    .split(" ")
    .map((p) => p.split(":") as [string, string]),
  stopword: "yang di ke dari dan atau ini itu saya kami kita nya sih dong deh kok lah pun juga saja untuk dengan pada adalah ya yah nih tuh min admin".split(" "),
};

const teksDari = (b: Baris, kolom: string) => String(b[kolom] ?? "").trim();
const pecah = (teks: string) => teks.split(/\s+/).filter(Boolean);

export function tebakKolom(data: Baris[]) {
  const kolom = Object.keys(data[0] ?? {});
  return kolom.find((k) => /ulasan|review|content|text|komentar/i.test(k)) ?? kolom[0] ?? "";
}

// Setiap baris yang dibuang dihitung pada alasan pertama yang kena.
export function cleansing(data: Baris[], aturan: Aturan) {
  const dibuang = { kosong: 0, tanpaHuruf: 0, pendek: 0, kata: 0, duplikat: 0 };
  const terlihat = new Set<string>();
  const kata = aturan.kataDibuang.map((k) => k.toLowerCase());
  const hasil = data.filter((b) => {
    const teks = teksDari(b, aturan.kolom);
    const kecil = teks.toLowerCase();
    if (aturan.hapusKosong && !teks) return !++dibuang.kosong;
    if (aturan.hapusTanpaHuruf && teks && !/\p{L}/u.test(teks)) return !++dibuang.tanpaHuruf;
    if (aturan.minKata > 1 && pecah(teks).length < aturan.minKata) return !++dibuang.pendek;
    if (kata.some((k) => kecil.includes(k))) return !++dibuang.kata;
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
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/([a-z])\1{2,}/g, "$1")
    .split(/\s+/)
    .filter(Boolean);

export function praproses(teks: string, kamus: Map<string, string>, stopword: Set<string>) {
  return token(teks)
    .map((t) => kamus.get(t) ?? t)
    .filter((t) => !stopword.has(t))
    .join(" ");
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
