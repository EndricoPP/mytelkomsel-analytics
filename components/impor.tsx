"use client";

import { LoaderCircle, UploadCloud } from "lucide-react";
import Papa from "papaparse";
import { useCallback, useEffect, useRef, useState } from "react";
import { readSheet } from "read-excel-file/browser";
import { BarProgres, type Progres } from "@/components/progres";
import { TabelData } from "@/components/tabel-data";
import type { Baris } from "@/lib/bersihkan";
import { ambilImpor, hapusCache, hapusImpor, type Impor as DataLama } from "@/lib/simpanan";
import type { Pengambilan } from "@/lib/ulasan";

const tombol = "cursor-pointer rounded-lg bg-neutral-800 px-4 py-2 text-sm text-white disabled:cursor-wait disabled:opacity-50";
const kecil = "cursor-pointer rounded-md border border-neutral-300 px-2.5 py-1 text-xs disabled:cursor-default disabled:opacity-40";
const isian = "rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm";
const angka = (n: number) => n.toLocaleString("id-ID");

const PER_KIRIM = 1000;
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

type Props = { onPilih: (id: number | undefined, versi: number, sibuk: boolean) => void; onTotal: (total: number) => void };

export function Impor({ onPilih, onTotal }: Props) {
  const [metode, setMetode] = useState<"file" | "link">("file");
  const [aktif, setAktif] = useState<boolean>();
  const [bisaTulis, setBisaTulis] = useState(false);
  const [bisaHapus, setBisaHapus] = useState(false);
  const [daftar, setDaftar] = useState<Pengambilan[]>([]);
  const [pilihan, setPilihan] = useState<number>();
  const [lama, setLama] = useState<DataLama>();
  const [progres, setProgres] = useState<Progres>();
  const [kegiatan, setKegiatan] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [pesan, setPesan] = useState("");
  const [diseret, setDiseret] = useState(false);
  const [semua, setSemua] = useState(false);
  const [link, setLink] = useState("");
  const [jumlah, setJumlah] = useState("1000");
  const [tujuan, setTujuan] = useState<number>();
  const [arah, setArah] = useState<"terbaru" | "lama">("terbaru");
  const kolomLink = useRef<HTMLInputElement>(null);
  const berhenti = useRef<AbortController>(null);

  // Tanpa pilihan, data pertama langsung dibuka.
  const terpilih = daftar.find((d) => d.id === pilihan) ?? daftar[0];
  const idAktif = terpilih?.id;
  const versi = terpilih?.tersimpan ?? 0;
  useEffect(() => onPilih(idAktif, versi, sibuk), [idAktif, versi, sibuk, onPilih]);
  useEffect(() => onTotal(daftar.reduce((s, d) => s + d.tersimpan, 0)), [daftar, onTotal]);

  const muatDaftar = useCallback(
    () =>
      panggil("/api/db")
        .then((isi) => {
          setAktif(isi.aktif);
          setBisaTulis(Boolean(isi.bisaTulis));
          setBisaHapus(Boolean(isi.bisaHapus));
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
      setPilihan(id);
    });
  }

  // Posisi lanjutan disimpan di database, jadi di sini cukup meminta potongan berikutnya.
  function ambilLink(link: string, tujuan: number, terbaru: boolean, tambah: number) {
    kerjakan("Mengambil ulasan dan menyimpannya ke database", async (signal) => {
      let id = tujuan;
      const sudah = daftar.find((d) => d.id === id)?.tersimpan ?? 0;
      const mulai = Date.now();
      for (;;) {
        const isi = await panggil("/api/db", "POST", { link, id, terbaru }, signal);
        id = isi.id;
        const baru = Math.max(0, isi.tersimpan - sudah);
        setKegiatan(`Sudah memeriksa ${angka(isi.diperiksa)} ulasan terakhir, total ${angka(baru)} baru tersimpan`);
        if (!terbaru && Number.isFinite(tambah)) {
          setProgres({ terambil: baru, sasaran: Math.max(tambah, baru), sisaDetik: sisaWaktu(baru, tambah, mulai) });
        }
        if (isi.selesai || (!terbaru && baru >= tambah)) break;
      }
      setPilihan(id);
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
      await hapusCache(id).catch(() => {});
      if (id === pilihan) setPilihan(undefined);
    });
  }

  // Data tujuan: yang dipilih sendiri, kalau belum dipilih dicocokkan dari link.
  const app = namaData(link.trim()).nama;
  const cocok = link.trim() ? daftar.find((d) => d.sumber && namaData(d.sumber).nama === app) : undefined;
  const ada = daftar.find((d) => d.id === (tujuan ?? cocok?.id));
  // Data tanpa posisi lanjutan (mis. dari file) hanya bisa ditambah ulasan terbaru, supaya tidak memeriksa dari awal.
  const bisaLama = !ada || !ada.tersimpan || Boolean(ada.token);
  const terbaru = Boolean(ada?.tersimpan) && (!bisaLama || Boolean(ada?.batas) || arah === "terbaru");

  function isiForm(p: Pengambilan) {
    setMetode("link");
    setTujuan(p.id);
    setLink(p.sumber ?? "");
    setSemua(false);
    // tunggu form tampil dulu
    setTimeout(() => {
      kolomLink.current?.scrollIntoView({ block: "center", behavior: "smooth" });
      kolomLink.current?.focus();
    });
  }

  return (
    <section className="space-y-4 rounded-xl border border-neutral-200 bg-white p-5 shadow-sm">
      <h2 className="font-medium">1. Data mentah</h2>

      {aktif === undefined && <p className="text-sm text-neutral-500">Memeriksa database...</p>}
      {aktif === false && (
        <p className="rounded-lg bg-neutral-100 p-3 text-sm text-neutral-600">
          Database belum tersambung di sini.
        </p>
      )}

      {aktif && (
        <>
          {!bisaTulis && <p className="text-sm text-neutral-500">Mode baca. Menambah dan menghapus data hanya bisa dari komputer peneliti.</p>}

          {bisaTulis && (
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
                  action={() => ambilLink(link.trim(), ada?.id ?? 0, terbaru, semua ? Infinity : Number(jumlah) || 1000)}
                  className="flex flex-wrap items-end gap-3"
                >
                  <label className="min-w-64 flex-1 text-sm">
                    Link Google Play atau App Store
                    <input ref={kolomLink} type="url" required value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://play.google.com/store/apps/details?id=com.telkomsel.telkomselcm" className={`${isian} mt-1 w-full`} />
                  </label>
                  <label className="text-sm">
                    Simpan ke
                    <select value={ada?.id ?? 0} onChange={(e) => setTujuan(Number(e.target.value))} className={`${isian} mt-1 block max-w-64`}>
                      <option value={0}>Data baru</option>
                      {daftar.map((d) => <option key={d.id} value={d.id}>{namaData(d.link).nama}</option>)}
                    </select>
                  </label>
                  {Boolean(ada?.tersimpan) && (
                    <label className="text-sm">
                      Yang diambil
                      <select value={terbaru ? "terbaru" : "lama"} disabled={!bisaLama || Boolean(ada?.batas)} onChange={(e) => setArah(e.target.value as "terbaru" | "lama")} className={`${isian} mt-1 block disabled:bg-neutral-100`}>
                        <option value="terbaru">Ulasan terbaru</option>
                        <option value="lama">Lanjutan ulasan lama</option>
                      </select>
                    </label>
                  )}
                  {!terbaru && (
                    <>
                      <label className="text-sm">
                        Jumlah ulasan baru
                        <input type="number" min={1} value={jumlah} onChange={(e) => setJumlah(e.target.value)} disabled={semua} className={`${isian} mt-1 block w-36 disabled:bg-neutral-100`} />
                      </label>
                      <label className="flex items-center gap-2 py-2 text-sm">
                        <input type="checkbox" checked={semua} onChange={(e) => setSemua(e.target.checked)} /> Semua
                      </label>
                    </>
                  )}
                  <button className={tombol} disabled={sibuk}>Ambil ulasan</button>
                  {ada && (
                    <p className="w-full rounded-lg bg-neutral-100 p-3 text-sm text-neutral-700">
                      Sekarang <b>{angka(ada.tersimpan)}</b> ulasan di database{ada.total ? ` dari ±${angka(ada.total)} di toko` : ""}.{" "}
                      {terbaru
                        ? "Hanya ulasan yang lebih baru dari data ini yang diambil, tanpa memeriksa ulang yang lama."
                        : "Dilanjutkan dari posisi terakhir."}
                    </p>
                  )}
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
            </>
          )}

          <ul className="grid gap-2 lg:grid-cols-2">
            {daftar.map((p) => (
              <li key={p.id} className={`flex flex-wrap items-center gap-2 rounded-lg border p-3 text-sm ${terpilih?.id === p.id ? "border-neutral-800" : "border-neutral-200"}`}>
                <span className="min-w-0 flex-1 break-all" title={p.link}>
                  <span className="block text-xs text-neutral-500">{namaData(p.link).jenis}</span>
                  <b className="font-medium">{namaData(p.link).nama}</b>
                  <span className="block text-xs text-neutral-500">
                    {angka(p.tersimpan)} ulasan di database{p.total ? ` · toko: ±${angka(p.total)}` : ""}
                  </span>
                </span>
                {bisaTulis && <button type="button" className={kecil} disabled={sibuk} onClick={() => isiForm(p)}>Tambah ulasan</button>}
                <button type="button" className={kecil} disabled={sibuk} onClick={() => setPilihan(p.id)}>Lihat</button>
                {bisaHapus && <button type="button" className={`${kecil} text-red-600`} disabled={sibuk} onClick={() => hapusData(p.id)}>Hapus</button>}
              </li>
            ))}
          </ul>
          {terpilih && <TabelData key={`${terpilih.id}-${terpilih.tersimpan}`} id={terpilih.id} total={terpilih.tersimpan} />}
        </>
      )}
    </section>
  );
}
