"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Kerangka } from "@/components/kerangka";
import { angka, Batang, Kartu, Statistik, Tabel } from "@/components/ui";
import { ATURAN_AWAL, type Aturan } from "@/lib/bersihkan";
import type { Kualitas } from "@/lib/kualitas";
import type { Kabar, Perintah } from "@/lib/pekerja";
import type { Pengambilan } from "@/lib/ulasan";

const KUNCI_ATURAN = "aturan-cleansing"; // sama dengan halaman Sumber Data
const KUNCI_HASIL = "hasil-kualitas-2"; // naikkan angkanya kalau cara hitung berubah
const persen = (n: number) => `${n.toLocaleString("id-ID")}%`;

export function KualitasData() {
  const [hasil, setHasil] = useState<{ nama: string; kualitas: Kualitas }>();
  const [muatan, setMuatan] = useState<{ jumlah: number; dari: number }>();
  const [kosong, setKosong] = useState(false);
  const [galat, setGalat] = useState("");

  // Dijalankan setiap halaman dibuka, jadi data atau aturan yang berubah ikut terhitung.
  useEffect(() => {
    let pekerja: Worker | undefined;
    let batal = false;
    (async () => {
      setGalat("");
      const res = await fetch("/api/db");
      const isi = await res.json();
      if (!res.ok) throw new Error(isi.pesan);
      const data: Pengambilan | undefined = isi.daftar?.[0];
      if (batal) return;
      setKosong(!data?.tersimpan);
      if (!data?.tersimpan) return setHasil(undefined);

      const aturan: Aturan = { ...ATURAN_AWAL, ...JSON.parse(localStorage.getItem(KUNCI_ATURAN) ?? "{}"), kolom: "ulasan" };
      const kunci = JSON.stringify([data.id, data.tersimpan, aturan.hapusKosong, aturan.hapusTanpaHuruf, aturan.hapusDuplikat, aturan.kataDibuang, aturan.pilihanDibuang]);
      const nama = data.link.replace(/^(file|browser):/, "");
      const lama = JSON.parse(localStorage.getItem(KUNCI_HASIL) ?? "null");
      if (lama?.kunci === kunci) return setHasil({ nama, kualitas: lama.kualitas });

      setHasil(undefined);
      const w = (pekerja = new Worker(new URL("../lib/pekerja.ts", import.meta.url), { type: "module" }));
      w.onerror = () => setGalat("Pemrosesan data berhenti. Muat ulang halaman.");
      w.onmessage = ({ data: kabar }: MessageEvent<Kabar>) => {
        if (kabar.tipe === "status") {
          setMuatan({ jumlah: kabar.jumlah, dari: data.tersimpan });
          if (kabar.selesai) w.postMessage({ tipe: "kualitas" } satisfies Perintah);
        } else if (kabar.tipe === "kualitas") {
          setHasil({ nama, kualitas: kabar.kualitas });
          try {
            localStorage.setItem(KUNCI_HASIL, JSON.stringify({ kunci, kualitas: kabar.kualitas }));
          } catch {} // penyimpanan penuh: dihitung ulang saja nanti
          w.terminate();
        } else if (kabar.tipe === "galat") setGalat(kabar.pesan);
      };
      w.postMessage({ tipe: "aturan", aturan } satisfies Perintah);
      w.postMessage({ tipe: "muat", asal: location.origin, id: data.id, versi: data.tersimpan } satisfies Perintah);
    })().catch((e: Error) => !batal && setGalat(e.message));
    return () => {
      batal = true;
      pekerja?.terminate();
    };
  }, []);

  if (galat) return <p className="text-sm text-red-600">{galat}</p>;
  if (kosong)
    return (
      <Kartu judul="Belum ada data">
        <p className="text-sm">
          Tambahkan data dulu di <Link href="/sumber-data" className="underline">Sumber Data</Link>.
        </p>
      </Kartu>
    );
  if (!hasil)
    return (
      <Kartu judul="Memeriksa data">
        <Kerangka teks={muatan ? `Memuat ${angka(muatan.jumlah)} dari ${angka(muatan.dari)} baris, lalu dihitung. Tetap di halaman ini sampai selesai.` : "Menghubungi database..."} baris={6} />
      </Kartu>
    );

  const k = hasil.kualitas;
  const bintang = (nilai: number[]) => nilai.map((n, i) => ({ label: `${i + 1} bintang`, nilai: n }));
  return (
    <>
      <p className="text-sm text-neutral-500">
        Dari data <b className="font-medium">{hasil.nama}</b>, memakai aturan cleansing di{" "}
        <Link href="/sumber-data" className="underline">Sumber Data</Link>.
      </p>
      <Statistik
        item={[
          ["Data mentah", angka(k.mentah)],
          ["Teks kosong atau tanpa huruf dibuang", angka(k.dibuang.kosong + k.dibuang.tanpaHuruf)],
          ["Duplikat teks dibuang", angka(k.dibuang.duplikat)],
          ["Data bersih", angka(k.bersih)],
        ]}
      />
      {k.dibuang.kata + k.dibuang.pilihan > 0 && (
        <p className="text-sm text-neutral-500">Dibuang juga {angka(k.dibuang.kata + k.dibuang.pilihan)} baris karena kata yang kamu pilih.</p>
      )}
      <div className="grid gap-5 lg:grid-cols-2">
        <Kartu judul="Rating, data mentah">
          <Batang data={bintang(k.rating.mentah)} />
        </Kartu>
        <Kartu judul="Rating, data bersih">
          <Batang data={bintang(k.rating.bersih)} />
        </Kartu>
      </div>
      <Kartu judul="Kualitas data">
        <Tabel kepala={["Dimensi", "Aturan", "Mentah", "Bersih", "Di aplikasi"]} baris={k.dimensi.map(([d, a, m, b, t]) => [d, a, persen(m), persen(b), t])} />
      </Kartu>
      <Kartu judul="5 versi aplikasi dengan ulasan terbanyak (data mentah)">
        <Batang data={k.versi} />
      </Kartu>
    </>
  );
}
