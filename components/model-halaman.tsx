"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Pemodelan } from "@/components/pemodelan";
import { Kartu } from "@/components/ui";
import { ATURAN_AWAL, type Aturan } from "@/lib/bersihkan";
import type { Dokumen } from "@/lib/klasifikasi";

type ModelTersimpan = {
  kategori: string[];
  dataLabelOtomatis: Dokumen[];
  totalDataLabelOtomatis: number;
  aturanPraproses: Aturan;
};

const KUNCI_MODEL = "model-latihan-otomatis";

function aturanAman(nilai?: Partial<Aturan>): Aturan {
  const gabung = { ...ATURAN_AWAL, ...nilai, kolom: "ulasan" };
  return {
    ...gabung,
    kataDibuang: Array.isArray(nilai?.kataDibuang) ? nilai.kataDibuang : ATURAN_AWAL.kataDibuang,
    pilihanDibuang: Array.isArray(nilai?.pilihanDibuang) ? nilai.pilihanDibuang : ATURAN_AWAL.pilihanDibuang,
    kamus: Array.isArray(nilai?.kamus) ? nilai.kamus : ATURAN_AWAL.kamus,
    stopword: Array.isArray(nilai?.stopword) ? nilai.stopword : ATURAN_AWAL.stopword,
    emoji: Array.isArray(nilai?.emoji) ? nilai.emoji : ATURAN_AWAL.emoji,
  };
}

export function ModelHalaman() {
  const [model, setModel] = useState<ModelTersimpan>();
  const [siap, setSiap] = useState(false);

  useEffect(() => {
    try {
      const aturanLokal = localStorage.getItem("aturan-cleansing");
      const aturanSaatIni = aturanAman(aturanLokal ? JSON.parse(aturanLokal) : undefined);
      const isi = localStorage.getItem(KUNCI_MODEL);
      if (isi) {
        const tersimpan = JSON.parse(isi) as Partial<ModelTersimpan>;
        if (Array.isArray(tersimpan.kategori) && Array.isArray(tersimpan.dataLabelOtomatis)) {
          const aturanPraproses = tersimpan.aturanPraproses
            ? aturanAman(tersimpan.aturanPraproses)
            : aturanSaatIni;
          setModel({
            kategori: tersimpan.kategori.filter((x): x is string => typeof x === "string"),
            dataLabelOtomatis: tersimpan.dataLabelOtomatis.filter((x): x is Dokumen => Boolean(x && typeof x.teks === "string" && typeof x.label === "string")),
            totalDataLabelOtomatis: Number(tersimpan.totalDataLabelOtomatis) || 0,
            aturanPraproses,
          });
        }
      }
    } catch {}
    setSiap(true);
  }, []);

  if (!siap) return <p className="text-sm text-neutral-500">Memuat hasil pelabelan terakhir...</p>;
  if (!model) {
    return (
      <Kartu judul="Model belum memiliki data latih">
        <p className="text-sm text-neutral-600">
          Buka <Link href="/kategori" className="underline">Kategori Keluhan</Link>, lalu tekan “Eksekusi pengelompokan”. Hasil terakhir akan tersedia di halaman ini.
        </p>
      </Kartu>
    );
  }

  return (
    <Pemodelan
      {...model}
      aturan={model.aturanPraproses}
      emoji={model.aturanPraproses.emoji}
    />
  );
}
