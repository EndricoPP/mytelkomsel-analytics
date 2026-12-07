"use client";

import { LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { angka, Kartu } from "@/components/ui";
import { ATURAN_AWAL, type Aturan } from "@/lib/bersihkan";
import { ATUR_AWAL, PERLU_DICEK, type Atur, type HasilKategori, type Kategori } from "@/lib/kategori";
import type { Kabar, Perintah } from "@/lib/pekerja";
import type { Pengambilan } from "@/lib/ulasan";

const KUNCI = "kategori-keluhan";
const kecil = "cursor-pointer rounded-md border border-neutral-300 px-2.5 py-1 text-xs";
const isian = "rounded-md border border-neutral-300 px-2 py-1.5 text-sm";

export function KategoriKeluhan() {
  const [atur, setAtur] = useState<Atur>();
  const [muatan, setMuatan] = useState<{ jumlah: number; dari: number; selesai: boolean }>();
  const [hasil, setHasil] = useState<HasilKategori>();
  const [pesan, setPesan] = useState("");
  const [menghitung, setMenghitung] = useState(false);
  const pekerja = useRef<Worker>(null);
  const [saranDipilih, setSaranDipilih] = useState("");

  useEffect(() => {
    let batal = false;
    const w = new Worker(new URL("../lib/pekerja.ts", import.meta.url), { type: "module" });
    pekerja.current = w;
    w.onerror = () => setPesan("Pemrosesan data berhenti. Muat ulang halaman.");
    (async () => {
      setAtur({ ...ATUR_AWAL, ...JSON.parse(localStorage.getItem(KUNCI) ?? "{}") });
      const res = await fetch("/api/db");
      const isi = await res.json();
      if (!res.ok) throw new Error(isi.pesan);
      const data: Pengambilan | undefined = isi.daftar?.[0];
      if (batal) return;
      if (!data?.tersimpan) return setPesan("Belum ada data. Tambahkan dulu di Sumber Data.");
      w.onmessage = ({ data: kabar }: MessageEvent<Kabar>) => {
        if (kabar.tipe === "status") setMuatan({ jumlah: kabar.jumlah, dari: data.tersimpan, selesai: kabar.selesai });
        else if (kabar.tipe === "kategori") {
          setHasil(kabar.hasil);
          setMenghitung(false);
        } else if (kabar.tipe === "galat") setPesan(kabar.pesan);
      };
      const aturan: Aturan = { ...ATURAN_AWAL, ...JSON.parse(localStorage.getItem("aturan-cleansing") ?? "{}"), kolom: "ulasan" };
      w.postMessage({ tipe: "aturan", aturan } satisfies Perintah);
      w.postMessage({ tipe: "muat", asal: location.origin, id: data.id, versi: data.tersimpan } satisfies Perintah);
    })().catch((e: Error) => !batal && setPesan(e.message));
    return () => {
      batal = true;
      w.terminate();
      // data di worker ikut hilang saat pindah menu, jadi status muatnya diulang
      setMuatan(undefined);
      setMenghitung(false);
      setPesan("");
    };
  }, []);

  const siap = Boolean(muatan?.selesai);
  // Dihitung ulang hanya kalau yang memengaruhi angka berubah (tulisan cakupan tidak).
  const kunci = atur && JSON.stringify([atur.rating, atur.minKata, atur.daftar.map((k) => [k.nama, k.aktif, k.kata])]);
  useEffect(() => {
    if (!siap || !kunci) return;
    const [rating, minKata, daftar] = JSON.parse(kunci) as [number[], number, [string, boolean, string[]][]];
    const atur: Atur = { rating, minKata, daftar: daftar.map(([nama, aktif, kata]) => ({ nama, aktif, kata, cakupan: "" })) };
    Promise.resolve().then(() => {
      setMenghitung(true);
      pekerja.current?.postMessage({ tipe: "kategori", atur } satisfies Perintah);
    });
  }, [siap, kunci]);

  if (!atur) return null;

  function simpan(baru: Atur) {
    setAtur(baru);
    localStorage.setItem(KUNCI, JSON.stringify(baru));
  }
  const ubah = (i: number, sebagian: Partial<Kategori>) => simpan({ ...atur, daftar: atur.daftar.map((k, j) => (i === j ? { ...k, ...sebagian } : k)) });

  function tambah(form: FormData) {
    const nama = String(form.get("nama")).trim();
    if (!nama || nama === PERLU_DICEK || atur!.daftar.some((k) => k.nama.toLowerCase() === nama.toLowerCase())) return;
    simpan({ ...atur!, daftar: [...atur!.daftar, { nama, cakupan: "", kata: [], aktif: true }] });
  }

  // Kata saran dimasukkan ke kategori yang ada, atau jadi kategori baru.
  function pakaiSaran(nama: string) {
    const kata = saranDipilih;
    const ada = atur!.daftar.some((k) => k.nama.toLowerCase() === nama.toLowerCase());
    simpan({
      ...atur!,
      daftar: ada
        ? atur!.daftar.map((k) => (k.nama.toLowerCase() === nama.toLowerCase() && !k.kata.includes(kata) ? { ...k, kata: [...k.kata, kata] } : k))
        : [...atur!.daftar, { nama, cakupan: "", kata: [kata], aktif: true }],
    });
    setSaranDipilih("");
  }

  const jumlah = new Map(hasil?.jumlah);
  const persen = (n: number) => (hasil?.keluhan ? `${((n / hasil.keluhan) * 100).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%` : "");
  const contoh = (nama: string) =>
    hasil?.contoh[nama]?.length ? (
      <details className="text-xs text-neutral-500">
        <summary className="cursor-pointer">Lihat contoh ulasan</summary>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          {hasil.contoh[nama].map((t, i) => <li key={i}>{t}</li>)}
        </ul>
      </details>
    ) : null;

  return (
    <>
      <Kartu judul="Ulasan mana yang dianggap keluhan">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <fieldset className="flex flex-wrap items-center gap-3">
            <legend className="sr-only">Rating</legend>
            <span>Rating:</span>
            {[1, 2, 3, 4, 5].map((r) => (
              <label key={r} className="flex items-center gap-1">
                <input type="checkbox" checked={atur.rating.includes(r)} onChange={(e) => simpan({ ...atur, rating: e.target.checked ? [...atur.rating, r] : atur.rating.filter((x) => x !== r) })} />
                {r}
              </label>
            ))}
          </fieldset>
          <label className="flex items-center gap-2">
            Minimal kata
            <input type="number" min={1} value={atur.minKata} onChange={(e) => simpan({ ...atur, minKata: Math.max(1, Number(e.target.value) || 1) })} className={`${isian} w-20`} />
          </label>
        </div>
        <p role="status" className="mt-3 flex items-center gap-2 text-sm text-neutral-500">
          {!pesan && (!siap || menghitung) && <LoaderCircle className="size-4 animate-spin" />}
          {pesan
            ? pesan
            : !siap
              ? `Memuat data: ${angka(muatan?.jumlah ?? 0)} dari ${angka(muatan?.dari ?? 0)} baris...`
              : menghitung || !hasil
                ? "Menghitung..."
                : `${angka(hasil.keluhan)} dari ${angka(hasil.bersih)} data bersih masuk sebagai keluhan.`}
        </p>
      </Kartu>

      <Kartu judul={`Kategori keluhan (${atur.daftar.filter((k) => k.aktif).length} dipakai)`}>
        <p className="mb-3 text-sm text-neutral-500">
          Centang untuk memakai kategori. Angkanya saran otomatis dari kata kunci, belum diperiksa manusia. Pengaturan tersimpan di browser ini.
        </p>
        <form action={tambah} className="mb-3 flex max-w-md gap-2">
          <input name="nama" required aria-label="Nama kategori baru" placeholder="Nama kategori baru" className={`${isian} min-w-0 flex-1`} />
          <button className="cursor-pointer rounded-lg bg-neutral-800 px-4 py-2 text-sm text-white">Tambah kategori</button>
        </form>
        <ul className="space-y-3">
          {atur.daftar.map((k, i) => (
            <li key={k.nama} className={`space-y-2 rounded-lg border border-neutral-200 p-3 ${k.aktif ? "" : "bg-neutral-50 text-neutral-400"}`}>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <label className="flex items-center gap-2 font-medium">
                  <input type="checkbox" checked={k.aktif} onChange={(e) => ubah(i, { aktif: e.target.checked })} />
                  {k.nama}
                </label>
                <span className="ml-auto tabular-nums">{k.aktif && hasil ? `${angka(jumlah.get(k.nama) ?? 0)} ulasan · ${persen(jumlah.get(k.nama) ?? 0)}` : ""}</span>
                <button type="button" className={`${kecil} text-red-600`} onClick={() => confirm(`Hapus kategori ${k.nama}?`) && simpan({ ...atur, daftar: atur.daftar.filter((_, j) => j !== i) })}>
                  Hapus
                </button>
              </div>
              <input aria-label={`Cakupan ${k.nama}`} placeholder="Cakupan: keluhan apa saja yang masuk" key={k.cakupan} defaultValue={k.cakupan} onBlur={(e) => e.target.value !== k.cakupan && ubah(i, { cakupan: e.target.value })} className={`${isian} w-full`} />
              <div className="flex flex-wrap items-center gap-1.5">
                {k.kata.map((kata) => (
                  <button key={kata} type="button" title="Hapus kata kunci" className={kecil} onClick={() => ubah(i, { kata: k.kata.filter((x) => x !== kata) })}>
                    {kata} ×
                  </button>
                ))}
                <form
                  action={(form) => {
                    const kata = String(form.get("kata")).trim().toLowerCase();
                    if (kata && !k.kata.includes(kata)) ubah(i, { kata: [...k.kata, kata] });
                  }}
                >
                  <input name="kata" required aria-label={`Kata kunci baru ${k.nama}`} placeholder="+ kata kunci, Enter" className={`${isian} w-44 py-1 text-xs`} />
                </form>
              </div>
              {k.aktif && contoh(k.nama)}
            </li>
          ))}
        </ul>
        {hasil && (
          <div className="mt-4 space-y-2 border-t border-neutral-100 pt-3 text-sm">
            <p>
              <b>{PERLU_DICEK}</b>: {angka(hasil.perluDicek)} ulasan · {persen(hasil.perluDicek)}
              <span className="text-neutral-500"> (tidak ada kata kunci yang cocok, atau skor tertinggi sama di beberapa kategori)</span>
            </p>
            {contoh(PERLU_DICEK)}
            {hasil.saran.length > 0 && (
              <div className="space-y-2">
                <p>Saran dari datamu: kata yang sering muncul di ulasan Perlu dicek. Kata ini bisa muncul bersama kata kunci kategori lain; tambah kata kunci belum tentu menghilangkan semua ulasan dari Perlu dicek.</p>
                <div className="flex flex-wrap gap-1.5">
                  {hasil.saran.map(([kata, n]) => (
                    <button key={kata} type="button" aria-pressed={saranDipilih === kata} className={`${kecil} border-dashed aria-pressed:border-solid aria-pressed:bg-neutral-800 aria-pressed:text-white`} onClick={() => setSaranDipilih(kata)}>
                      {kata} ({angka(n)})
                    </button>
                  ))}
                </div>
                {saranDipilih && (
                  <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-neutral-100 p-3">
                    <span>Masukkan <b>{saranDipilih}</b> ke:</span>
                    {atur.daftar.filter((k) => k.aktif).map((k) => (
                      <button key={k.nama} type="button" className={`${kecil} bg-white`} onClick={() => pakaiSaran(k.nama)}>{k.nama}</button>
                    ))}
                    <button type="button" className={`${kecil} bg-white font-medium`} onClick={() => pakaiSaran(saranDipilih.replace(/(^| )[a-z]/g, (h) => h.toUpperCase()))}>+ Kategori baru</button>
                    <button type="button" className={`${kecil} bg-white`} onClick={() => setSaranDipilih("")}>Batal</button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
        <button type="button" className={`${kecil} mt-4`} onClick={() => confirm("Kembalikan semua kategori ke isian awal?") && simpan(ATUR_AWAL)}>
          Kembalikan ke awal
        </button>
      </Kartu>
    </>
  );
}
