"use client";

import { useState } from "react";
import type { Baris } from "@/lib/bersihkan";
import type { Halaman, Profil } from "@/lib/pekerja";

export const PER_HALAMAN = 20;
const angka = (n: number) => n.toLocaleString("id-ID");
const tombol = "cursor-pointer rounded-md border border-neutral-300 px-2.5 py-1 text-xs disabled:cursor-default disabled:opacity-40";

// Arti disembunyikan: muncul saat emoji disorot, dan menggantikan emoji saat ditekan.
function Emoji({ emoji, arti }: { emoji: string; arti: string }) {
  const [kata, setKata] = useState(false);
  return (
    <button type="button" title={kata ? emoji : arti} aria-label={`${emoji} ${arti}`} aria-pressed={kata} className="cursor-pointer rounded bg-neutral-100 px-1 hover:bg-neutral-200" onClick={() => setKata(!kata)}>
      {kata ? arti : emoji}
    </button>
  );
}

// Hasil preprocessing berbentuk "sinyal 😡 marah": emoji diikuti artinya.
export function TeksPraproses({ teks, emoji, sorot }: { teks: string; emoji: [string, string][]; sorot?: string | string[] }) {
  const kata = teks.split(" ");
  const peta = new Map(emoji);
  const sasaran = new Set((Array.isArray(sorot) ? sorot : sorot ? [sorot] : []).map((x) => x.toLocaleLowerCase("id-ID")));
  return kata.map((k, i) => {
    const arti = peta.get(k);
    if (arti) return <span key={i}><Emoji emoji={k} arti={arti} /> </span>;
    // kata arti yang menempel di belakang emoji disembunyikan
    if (peta.get(kata[i - 1]) === k) return null;
    if (sasaran.has(k.toLocaleLowerCase("id-ID"))) return <mark key={i} className="rounded bg-amber-200 px-0.5 text-neutral-900">{k} </mark>;
    return `${k} `;
  });
}

export function TabelBanding({ baris, emoji, mulai }: { baris: Halaman; emoji: [string, string][]; mulai?: number }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-neutral-200">
      <table className="w-full table-fixed text-left text-xs">
        <thead className="bg-neutral-50 text-neutral-500">
          <tr>
            {mulai !== undefined && <th className="w-20 px-3 py-2 font-medium">No</th>}
            <th className="px-3 py-2 font-medium">Sebelum</th>
            <th className="px-3 py-2 font-medium">Sesudah</th>
          </tr>
        </thead>
        <tbody>
          {baris.map((b, i) => (
            <tr key={`${mulai}-${i}`} className="border-t border-neutral-100">
              {mulai !== undefined && <td className="px-3 py-2 align-top tabular-nums text-neutral-500">{angka(mulai + i + 1)}</td>}
              <td className="px-3 py-2 align-top wrap-break-word">{b.sebelum}</td>
              <td className="px-3 py-2 align-top leading-5 wrap-break-word">
                <TeksPraproses teks={b.sesudah} emoji={emoji} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Navigasi({ nomor, total, onHalaman }: { nomor: number; total: number; onHalaman: (nomor: number) => void }) {
  const jumlah = Math.max(1, Math.ceil(total / PER_HALAMAN));
  return (
    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500">
      <span>Halaman {angka(nomor + 1)} dari {angka(jumlah)} · {angka(total)} baris</span>
      <span className="flex gap-2">
        <button type="button" className={tombol} disabled={nomor === 0} onClick={() => onHalaman(0)}>Awal</button>
        <button type="button" className={tombol} disabled={nomor === 0} onClick={() => onHalaman(nomor - 1)}>Sebelumnya</button>
        <button type="button" className={tombol} disabled={nomor + 1 >= jumlah} onClick={() => onHalaman(nomor + 1)}>Berikutnya</button>
        <button type="button" className={tombol} disabled={nomor + 1 >= jumlah} onClick={() => onHalaman(jumlah - 1)}>Akhir</button>
      </span>
    </div>
  );
}

export function TabelBersih({ baris, nomor, total, onHalaman }: { baris: Baris[]; nomor: number; total: number; onHalaman: (nomor: number) => void }) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-medium">Data hasil cleansing</h3>
      <div className="overflow-x-auto rounded-lg border border-neutral-200">
        <table className="w-full text-left text-xs">
          <thead className="bg-neutral-50 text-neutral-500">
            <tr>{["No", "Tanggal", "Rating", "Ulasan"].map((k) => <th key={k} className="px-3 py-2 font-medium">{k}</th>)}</tr>
          </thead>
          <tbody>
            {baris.map((b, i) => (
              <tr key={i} className="border-t border-neutral-100 align-top">
                <td className="w-20 px-3 py-2 tabular-nums text-neutral-500">{angka(nomor * PER_HALAMAN + i + 1)}</td>
                <td className="w-28 px-3 py-2 whitespace-nowrap">{String(b.tanggal_ulasan ?? "").slice(0, 10).split("-").reverse().join("/")}</td>
                <td className="w-16 px-3 py-2">{String(b.rating ?? "")}</td>
                <td className="px-3 py-2 wrap-break-word">{String(b.ulasan ?? "")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Navigasi nomor={nomor} total={total} onHalaman={onHalaman} />
    </div>
  );
}

type Props = { profil: Profil; halaman?: { nomor: number; baris: Halaman }; emoji: [string, string][]; onHalaman?: (nomor: number) => void };

export function HasilPraproses({ profil, halaman, emoji, onHalaman }: Props) {
  const nomor = halaman?.nomor ?? 0;
  const ringkas = [
    ["Baris diproses", angka(profil.baris)],
    ["Rata-rata kata sebelum", profil.rataSebelum.toLocaleString("id-ID", { maximumFractionDigits: 1 })],
    ["Rata-rata kata sesudah", profil.rataSesudah.toLocaleString("id-ID", { maximumFractionDigits: 1 })],
    ["Kata unik", angka(profil.kataUnik)],
    ["Kosong setelah diproses", angka(profil.kosong)],
  ];

  return (
    <>
      <div>
        <h3 className="mb-2 text-sm font-medium">Profil data</h3>
        <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-5">
          {ringkas.map(([nama, nilai]) => (
            <div key={nama} className="border-t border-neutral-200 pt-2">
              <dt className="text-neutral-500">{nama}</dt>
              <dd className="font-medium tabular-nums">{nilai}</dd>
            </div>
          ))}
        </dl>
        {[["Kata terbanyak", profil.kataTeratas], ["Emoji terbanyak", profil.emojiTeratas]].map(([judul, daftar]) => (
          <p key={judul as string} className="mt-2 text-sm leading-6">
            <span className="text-neutral-500">{judul as string}: </span>
            {(daftar as [string, number][]).map(([k, n]) => `${k} (${angka(n)})`).join(", ") || "tidak ada"}
          </p>
        ))}
      </div>

      <div>
        <h3 className="mb-2 text-sm font-medium">Perbandingan sebelum dan sesudah</h3>
        <TabelBanding baris={halaman?.baris ?? []} emoji={emoji} mulai={nomor * PER_HALAMAN} />
        {onHalaman && <Navigasi nomor={nomor} total={profil.baris} onHalaman={onHalaman} />}
      </div>
    </>
  );
}
