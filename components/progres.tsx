"use client";

import { useEffect, useState } from "react";

export type Progres = { terambil: number; sasaran: number; sisaDetik: number | null };

const angka = (n: number) => n.toLocaleString("id-ID");

function format(detik: number) {
  const jam = Math.floor(detik / 3600);
  const menit = Math.floor((detik % 3600) / 60);
  const dtk = String(detik % 60).padStart(2, "0");
  return jam ? `${jam}:${String(menit).padStart(2, "0")}:${dtk}` : `${menit}:${dtk}`;
}

// Berjalan tiap detik, dan disetel ulang setiap estimasi baru datang (lewat key).
function HitungMundur({ detik }: { detik: number }) {
  const [sisa, setSisa] = useState(Math.ceil(detik));
  useEffect(() => {
    const t = setInterval(() => setSisa((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, []);
  return <>Sisa ±{format(sisa)}</>;
}

export function BarProgres({ terambil, sasaran, sisaDetik }: Progres) {
  return (
    <div className="mt-4 text-sm">
      <div className="mb-1 flex flex-wrap justify-between gap-2">
        <span>
          {angka(terambil)} dari ±{angka(sasaran)} ulasan ({Math.floor((terambil / sasaran) * 100)}%)
        </span>
        <span className="tabular-nums text-neutral-500">
          {sisaDetik === null ? "Menghitung estimasi..." : <HitungMundur key={`${terambil}`} detik={sisaDetik} />}
        </span>
      </div>
      <progress value={terambil} max={sasaran} className="h-2 w-full accent-green-600" />
    </div>
  );
}
