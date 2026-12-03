"use client";

import { LoaderCircle, UploadCloud } from "lucide-react";
import Papa from "papaparse";
import { useCallback, useEffect, useRef, useState } from "react";
import { readSheet } from "read-excel-file/browser";
import { BarProgres, type Progres } from "@/components/progres";
import { TabelData } from "@/components/tabel-data";
import type { Baris } from "@/lib/bersihkan";
import { ambilImpor, hapusImpor, type Impor as DataLama } from "@/lib/simpanan";
import type { Pengambilan } from "@/lib/ulasan";

const tombol = "cursor-pointer rounded-lg bg-neutral-800 px-4 py-2 text-sm text-white disabled:cursor-wait disabled:opacity-50";
const kecil = "cursor-pointer rounded-md border border-neutral-300 px-2.5 py-1 text-xs disabled:cursor-default disabled:opacity-40";
const isian = "rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm";
const angka = (n: number) => n.toLocaleString("id-ID");

// Lebih dari ini, tab browser terasa berat saat cleansing.
const MAKS_TAMPIL = 200_000;
const PER_KIRIM = 1000;

// Cegah sel dibaca sebagai rumus saat CSV dibuka di Excel.
const aman = (v: unknown) => (typeof v === "string" && /^[=+\-@]/.test(v) ? `'${v}` : v);

export function unduh(data: Baris[], nama = "ulasan.csv") {
  const csv = Papa.unparse(data.map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, aman(v)]))));
  const href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv" }));
  Object.assign(document.createElement("a"), { href, download: nama }).click();
  URL.revokeObjectURL(href);
}

async function panggil(url: string, method = "GET", body?: object, signal?: AbortSignal) {
  for (let coba = 1; ; coba++) {
    try {
      const res = await fetch(url, { method, signal, headers: body ? { "Content-Type": "application/json" } : undefined, body: body && JSON.stringify(body) });
      const isi = await res.json();
      if (!res.ok) throw new Error(isi.pesan);
      return isi;
    } catch (e) {
      // semua operasi aman diulang karena data tidak bisa dobel
      if (signal?.aborted || coba === 3) throw e;
      await new Promise((r) => setTimeout(r, coba * 1500));
    }
  }
}

function sisaWaktu(selesai: number, semua: number, mulai: number) {
  const kecepatan = selesai / ((Date.now() - mulai) / 1000);
  return kecepatan > 0 ? Math.max(0, semua - selesai) / kecepatan : null;
}

function namaData(link: string) {
  const jenis = link.startsWith("file:") ? "File" : link.startsWith("browser:") ? "Pindahan dari browser" : "Link";
  const isi = link.replace(/^(file|browser):/, "");
  const aplikasi = isi.match(/[?&]id=([\w.]+)/)?.[1] ?? isi.match(/\/(id\d+)/)?.[1];
  return { jenis, nama: aplikasi ?? isi };
}

export function Impor({ onData, onTotal }: { onData: (data: Baris[]) => void; onTotal: (total: number) => void }) {
  const [metode, setMetode] = useState<"file" | "link">("file");
  const [aktif, setAktif] = useState<boolean>();
  const [daftar, setDaftar] = useState<Pengambilan[]>([]);
  const [pilihan, setPilihan] = useState<number>();
  const [data, setData] = useState<Baris[]>([]);
  const [lama, setLama] = useState<DataLama>();
  const [progres, setProgres] = useState<Progres>();
  const [kegiatan, setKegiatan] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [pesan, setPesan] = useState("");
  const [diseret, setDiseret] = useState(false);
  const [semua, setSemua] = useState(false);
  const berhenti = useRef<AbortController>(null);

  useEffect(() => onData(data), [data, onData]);
  useEffect(() => onTotal(daftar.reduce((s, d) => s + d.tersimpan, 0)), [daftar, onTotal]);

  const muatDaftar = useCallback(
    () =>
      panggil("/api/db")
        .then((isi) => {
          setAktif(isi.aktif);
          setDaftar(isi.daftar ?? []);
        })
        .catch((e: Error) => {
          setAktif(true);
          setPesan(e.message);
        }),
    [],
  );

  useEffect(() => {
    muatDaftar();
    ambilImpor().then(setLama).catch(() => {});
    return () => berhenti.current?.abort();
  }, [muatDaftar]);

  async function kerjakan(nama: string, aksi: (signal: AbortSignal) => Promise<void>) {
    setKegiatan(nama);
    const kendali = new AbortController();
    berhenti.current = kendali;
    setSibuk(true);
    setPesan("");
    try {
      await aksi(kendali.signal);
    } catch (e) {
      if (!kendali.signal.aborted) setPesan(e instanceof Error ? e.message : "Gagal.");
    }
    setProgres(undefined);
    setKegiatan("");
    setSibuk(false);
    await muatDaftar();
  }

  // Kirim baris ke database sedikit demi sedikit.
  async function kirim(berkas: string, baris: Baris[], signal: AbortSignal, lapor?: (terkirim: number) => void) {
    let id = 0;
    for (let i = 0; i < baris.length; i += PER_KIRIM) {
      signal.throwIfAborted();
      ({ id } = await panggil("/api/db", "POST", { berkas, baris: baris.slice(i, i + PER_KIRIM) }, signal));
      lapor?.(Math.min(i + PER_KIRIM, baris.length));
    }
    return id;
  }

  async function muatBaris(id: number, signal: AbortSignal) {
    let semuaBaris: Baris[] = [];
    let setelah = "";
    const total = Math.min(daftar.find((d) => d.id === id)?.tersimpan || MAKS_TAMPIL, MAKS_TAMPIL);
    const mulai = Date.now();
    for (;;) {
      const { baris } = await panggil(`/api/db?id=${id}&setelah=${encodeURIComponent(setelah)}`, "GET", undefined, signal);
      semuaBaris = semuaBaris.concat(baris);
      if (baris.length < PER_KIRIM || semuaBaris.length >= MAKS_TAMPIL) break;
      setelah = String(baris.at(-1).review_id);
      setProgres({ terambil: semuaBaris.length, sasaran: Math.max(total, semuaBaris.length), sisaDetik: sisaWaktu(semuaBaris.length, total, mulai) });
    }
    setData(semuaBaris);
  }

  function pilihFile(file?: File) {
    if (!file || sibuk) return;
    const berkas = `file:${file.name}`;
    kerjakan(`Menyimpan ${file.name} ke database`, async (signal) => {
      const mulai = Date.now();
      let id = 0;
      const periksa = (kolom: string[]) => {
        if (!kolom.includes("ulasan")) throw new Error('File harus punya kolom "ulasan". Kolom lain: tanggal_ulasan, rating, versi_aplikasi.');
      };
      if (/\.csv$/i.test(file.name)) {
        // CSV dibaca sepotong-sepotong, jadi ukuran file tidak dibatasi.
        await new Promise<void>((resolve, reject) => {
          Papa.parse<Baris>(file, {
            header: true,
            skipEmptyLines: true,
            chunkSize: 1024 * 1024,
            chunk: (hasil, parser) => {
              parser.pause();
              (async () => {
                periksa(hasil.meta.fields ?? []);
                id = await kirim(berkas, hasil.data, signal);
                const baca = Math.min(hasil.meta.cursor, file.size);
                const persen = baca / file.size;
                const perkiraan = Math.round(hasil.data.length / Math.max(persen, 0.001));
                setProgres((p) => {
                  const terambil = (p?.terambil ?? 0) + hasil.data.length;
                  return { terambil, sasaran: Math.max(terambil, p?.sasaran ?? perkiraan), sisaDetik: sisaWaktu(baca, file.size, mulai) };
                });
                parser.resume();
              })().catch((e) => {
                reject(e);
                parser.abort();
              });
            },
            complete: () => resolve(),
            error: reject,
          });
        });
      } else if (/\.xlsx$/i.test(file.name)) {
        if (file.size > 50 * 1024 * 1024) throw new Error("File Excel maksimal 50 MB. Simpan sebagai CSV untuk data besar.");
        const [kepala, ...isi] = await readSheet(file);
        periksa(kepala.map(String));
        const baris = isi.map((b) => Object.fromEntries(kepala.map((k, i) => [String(k), b[i] ?? ""])));
        id = await kirim(berkas, baris, signal, (n) => setProgres({ terambil: n, sasaran: baris.length, sisaDetik: sisaWaktu(n, baris.length, mulai) }));
      } else {
        throw new Error("Format harus .csv atau .xlsx");
      }
      if (!id) throw new Error("File tidak berisi data.");
      buka(id);
    });
  }

  // sudahAda dan tokenAwal diisi saat melanjutkan
  function ambilLink(link: string, target: number, tokenAwal: string | null = null, sudahAda = 0) {
    kerjakan("Mengambil ulasan dan menyimpannya ke database", async (signal) => {
      let token = tokenAwal;
      let id = 0;
      const mulai = Date.now();
      let diperiksa = 0;
      do {
        const isi = await panggil("/api/db", "POST", { link, token }, signal);
        ({ token, id } = isi);
        diperiksa += isi.diperiksa;
        setKegiatan(`Sudah memeriksa ${angka(diperiksa)} ulasan, ${angka(Math.max(0, isi.tersimpan - sudahAda))} baru (yang sudah ada dilewati)`);
        const sasaran = Math.max(Math.min(target, isi.total ?? target), isi.tersimpan);
        setProgres({ terambil: isi.tersimpan, sasaran, sisaDetik: sisaWaktu(isi.tersimpan - sudahAda, sasaran - sudahAda, mulai) });
        if (isi.tersimpan >= target) break;
      } while (token);
      buka(id);
    });
  }

  function pindahkanLama(isiLama: DataLama) {
    kerjakan("Memindahkan data browser ke database", async (signal) => {
      const mulai = Date.now();
      await kirim(`browser:${isiLama.asal}`, isiLama.data, signal, (n) =>
        setProgres({ terambil: n, sasaran: isiLama.data.length, sisaDetik: sisaWaktu(n, isiLama.data.length, mulai) }),
      );
      await hapusImpor();
      setLama(undefined);
    });
  }

  function hapusData(id: number) {
    if (!confirm("Hapus data ini beserta semua ulasannya dari database?")) return;
    const awal = daftar.find((d) => d.id === id)?.tersimpan ?? 0;
    kerjakan("Menghapus data dari database", async (signal) => {
      const mulai = Date.now();
      let terhapus = 0;
      while (!(await panggil("/api/db", "DELETE", { id }, signal)).selesai) {
        // server menghapus 5.000 baris tiap permintaan
        terhapus = Math.min(awal, terhapus + 5000);
        if (awal) setProgres({ terambil: terhapus, sasaran: awal, sisaDetik: sisaWaktu(terhapus, awal, mulai) });
      }
      if (id === pilihan) {
        setData([]);
        setPilihan(undefined);
      }
    });
  }

  const terpilih = daftar.find((d) => d.id === pilihan);

  // Data cleansing yang sudah dimuat jadi usang kalau pilihan atau isinya berubah.
  function buka(id: number) {
    setPilihan(id);
    setData([]);
  }

  return (
    <section className="space-y-4 rounded-xl border border-neutral-200 bg-white p-5 shadow-sm">
      <h2 className="font-medium">1. Data mentah</h2>

      {aktif === undefined && <p className="text-sm text-neutral-500">Memeriksa database...</p>}
      {aktif === false && (
        <p className="rounded-lg bg-neutral-100 p-3 text-sm text-neutral-600">
          Database belum aktif di sini. Isi <code>SUPABASE_SECRET_KEY</code> di <code>.env.local</code>, jalankan ulang <code>npm run dev</code>, lalu buka lewat localhost.
        </p>
      )}

      {aktif && (
        <>
          <div className="inline-flex rounded-lg border border-neutral-200 p-1 text-sm">
            {([["file", "Import"], ["link", "Link"]] as const).map(([id, nama]) => (
              <button key={id} type="button" onClick={() => setMetode(id)} aria-pressed={metode === id} className="cursor-pointer rounded-md px-3 py-1.5 text-neutral-600 aria-pressed:bg-neutral-800 aria-pressed:text-white">
                {nama}
              </button>
            ))}
          </div>

          {metode === "file" ? (
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDiseret(true);
              }}
              onDragLeave={() => setDiseret(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDiseret(false);
                pilihFile(e.dataTransfer.files[0]);
              }}
              className={`flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed p-8 text-center text-sm focus-within:border-neutral-800 hover:border-neutral-500 ${diseret ? "border-green-600 bg-green-50" : "border-neutral-300"}`}
            >
              <UploadCloud className="size-8 text-neutral-400" />
              <span className="font-medium">Seret file ke sini</span>
              <span className="text-neutral-500">CSV atau XLSX dengan kolom ulasan</span>
              <span className={`${tombol} mt-1`}>Pilih file</span>
              <input
                type="file"
                accept=".csv,.xlsx"
                className="sr-only"
                disabled={sibuk}
                onChange={(e) => {
                  pilihFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
          ) : (
            <form
              action={(form) => {
                const link = String(form.get("link")).trim();
                // Kalau aplikasinya sudah ada di database, lanjutkan dari posisi terakhir.
                const app = namaData(link).nama;
                const ada = daftar.find((d) => !d.link.startsWith("file:") && namaData(d.link).nama === app);
                const sudah = ada?.tersimpan ?? 0;
                ambilLink(link, semua ? Infinity : sudah + (Number(form.get("jumlah")) || 1000), ada?.token ?? null, sudah);
              }}
              className="flex flex-wrap items-end gap-3"
            >
              <label className="min-w-64 flex-1 text-sm">
                Link Google Play atau App Store
                <input name="link" type="url" required placeholder="https://play.google.com/store/apps/details?id=com.telkomsel.telkomselcm" className={`${isian} mt-1 w-full`} />
              </label>
              <label className="text-sm">
                Jumlah ulasan baru
                <input name="jumlah" type="number" min={1} defaultValue={1000} disabled={semua} className={`${isian} mt-1 block w-36 disabled:bg-neutral-100`} />
              </label>
              <label className="flex items-center gap-2 py-2 text-sm">
                <input type="checkbox" checked={semua} onChange={(e) => setSemua(e.target.checked)} /> Semua
              </label>
              <button className={tombol} disabled={sibuk}>Ambil ulasan</button>
            </form>
          )}

          {sibuk && (
            <p role="status" className="flex items-center gap-2 text-sm font-medium">
              <LoaderCircle className="size-4 animate-spin" /> {kegiatan}...
            </p>
          )}
          {progres && <BarProgres {...progres} />}
          {sibuk && <button type="button" className={kecil} onClick={() => berhenti.current?.abort()}>Berhenti</button>}
          <p role="status" className="text-sm text-red-600">{pesan}</p>

          {lama && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              <span>Ada {angka(lama.data.length)} ulasan lama di browser yang belum masuk database.</span>
              <button type="button" className={`${kecil} bg-white`} disabled={sibuk} onClick={() => pindahkanLama(lama)}>Pindahkan ke database</button>
            </div>
          )}

          <ul className="grid gap-2 lg:grid-cols-2">
            {daftar.map((p) => (
              <li key={p.id} className={`flex flex-wrap items-center gap-2 rounded-lg border p-3 text-sm ${pilihan === p.id ? "border-neutral-800" : "border-neutral-200"}`}>
                <span className="min-w-0 flex-1 break-all" title={p.link}>
                  <span className="block text-xs text-neutral-500">{namaData(p.link).jenis}</span>
                  <b className="font-medium">{namaData(p.link).nama}</b>
                  <span className="block text-xs text-neutral-500">
                    ±{angka(p.tersimpan)} ulasan di database{p.total ? ` · toko: ±${angka(p.total)}` : ""}
                  </span>
                </span>
                {!p.link.startsWith("file:") && (
                  <button
                    type="button"
                    className={kecil}
                    disabled={sibuk}
                    onClick={() => {
                      const tambah = Number(prompt("Tambah berapa ulasan baru?", "100000"));
                      if (tambah > 0) ambilLink(p.link, p.tersimpan + tambah, p.token, p.tersimpan);
                    }}
                  >
                    Tambah ulasan
                  </button>
                )}
                <button type="button" className={kecil} disabled={sibuk} onClick={() => buka(p.id)}>Lihat</button>
                <button type="button" className={`${kecil} text-red-600`} disabled={sibuk} onClick={() => hapusData(p.id)}>Hapus</button>
              </li>
            ))}
          </ul>

          {terpilih && (
            <>
              <TabelData key={`${terpilih.id}-${terpilih.tersimpan}`} id={terpilih.id} total={terpilih.tersimpan} />
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-3 text-sm">
                <span>
                  {data.length
                    ? `${angka(data.length)} baris sudah dimuat untuk cleansing.`
                    : `Untuk cleansing, data perlu dimuat dulu (maksimal ${angka(MAKS_TAMPIL)} baris).`}
                </span>
                <span className="flex gap-2">
                  {data.length > 0 && <button type="button" className={kecil} onClick={() => unduh(data, "data_mentah.csv")}>Unduh CSV</button>}
                  <button type="button" className={tombol} disabled={sibuk} onClick={() => kerjakan("Memuat data untuk cleansing", (signal) => muatBaris(terpilih.id, signal))}>
                    Muat untuk cleansing
                  </button>
                </span>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
