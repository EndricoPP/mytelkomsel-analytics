"use client";

import { LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Ulasan } from "@/lib/ulasan";

export const PER_LAYAR = 25;
const kecil = "cursor-pointer rounded-md border border-neutral-300 px-2.5 py-1 text-xs disabled:cursor-default disabled:opacity-40";
const angka = (n: number) => n.toLocaleString("id-ID");

type Halaman = { baris: Ulasan[]; adaLagi: boolean };

async function ambil(id: number, halaman: number, cari: string, versi: number): Promise<Halaman> {
  const res = await fetch(`/api/db?${new URLSearchParams({ id: String(id), halaman: String(halaman), cari, v: String(versi) })}`);
  const isi = await res.json();
  if (!res.ok) throw new Error(isi.pesan);
  return isi;
}

// Isi satu data, dibaca per halaman dari database.
export function TabelData({ id, total }: { id: number; total: number }) {
  const [halaman, setHalaman] = useState(0);
  const [cari, setCari] = useState("");
  const [hasil, setHasil] = useState<Halaman & { kunci: string }>();
  const [galat, setGalat] = useState("");
  // halaman yang pernah dibuka tidak diminta ulang
  const cache = useRef(new Map<string, Halaman>());

  const kunci = `${halaman}|${cari}`;
  const memuat = hasil?.kunci !== kunci && !galat;

  useEffect(() => {
    let batal = false;
    const simpanan = cache.current;
    const minta = async (n: number) => {
      const k = `${n}|${cari}`;
      const ada = simpanan.get(k) ?? (await ambil(id, n, cari, total));
      simpanan.set(k, ada);
      return ada;
    };
    minta(halaman)
      .then((h) => {
        if (batal) return;
        setHasil({ ...h, kunci: `${halaman}|${cari}` });
        setGalat("");
        // siapkan halaman berikutnya supaya langsung tampil
        if (h.adaLagi) minta(halaman + 1).catch(() => {});
      })
      .catch((e: Error) => !batal && setGalat(e.message));
    return () => {
      batal = true;
    };
  }, [id, halaman, cari, total]);

  const jumlahHalaman = Math.max(1, Math.ceil(total / PER_LAYAR));

  return (
    <div className="space-y-3">
      <form
        className="flex gap-2"
        action={(form) => {
          setCari(String(form.get("cari")).trim());
          setHalaman(0);
          setGalat("");
        }}
      >
        <input name="cari" type="search" aria-label="Cari teks ulasan" placeholder="Cari teks ulasan, lalu Enter" className="min-w-0 flex-1 rounded-lg border border-neutral-300 px-3 py-1.5 text-sm" />
        <button className={kecil}>Cari</button>
      </form>

      <p role="status" className="flex min-h-5 items-center gap-2 text-xs text-neutral-500">
        {memuat && <><LoaderCircle className="size-4 animate-spin" /> Memuat halaman {angka(halaman + 1)} dari database...</>}
        {galat && <span className="text-red-600">{galat}</span>}
        {!memuat && !galat && hasil?.baris.length === 0 && "Tidak ada data."}
      </p>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="text-neutral-500">
            <tr>{["Tanggal", "Rating", "Ulasan"].map((k) => <th key={k} className="py-2 pr-4 font-medium">{k}</th>)}</tr>
          </thead>
          <tbody className={memuat ? "opacity-40" : undefined}>
            {!hasil && memuat &&
              Array.from({ length: 8 }, (_, i) => (
                <tr key={i} className="border-t border-neutral-100">
                  <td colSpan={3} className="py-2"><div className="h-4 animate-pulse rounded bg-neutral-100" /></td>
                </tr>
              ))}
            {hasil?.baris.map((u) => (
              <tr key={u.review_id} className="border-t border-neutral-100 align-top">
                <td className="py-2 pr-4 whitespace-nowrap">{u.tanggal_ulasan?.slice(0, 10).split("-").reverse().join("/")}</td>
                <td className="py-2 pr-4">{u.rating}</td>
                <td className="max-w-xl py-2 pr-4 break-words">{u.ulasan}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500">
        <span>
          Halaman {angka(halaman + 1)}
          {cari ? ` · hasil cari "${cari}"` : ` dari ${angka(jumlahHalaman)} · ${angka(total)} baris`}
        </span>
        <span className="flex gap-2">
          <button type="button" className={kecil} disabled={halaman === 0} onClick={() => { setHalaman(0); setGalat(""); }}>Awal</button>
          <button type="button" className={kecil} disabled={halaman === 0} onClick={() => { setHalaman(halaman - 1); setGalat(""); }}>Sebelumnya</button>
          <button type="button" className={kecil} disabled={memuat || !hasil?.adaLagi} onClick={() => setHalaman(halaman + 1)}>Berikutnya</button>
          {/* saat mencari, jumlah halaman tidak diketahui */}
          <button type="button" className={kecil} disabled={!!cari || halaman + 1 >= jumlahHalaman} onClick={() => { setHalaman(jumlahHalaman - 1); setGalat(""); }}>Akhir</button>
        </span>
      </div>
    </div>
  );
}
