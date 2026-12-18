"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { angka, Kartu, Tabel } from "@/components/ui";
import { TeksPraproses } from "@/components/hasil-praproses";
import type { Dokumen, HasilModel, SimpulModel } from "@/lib/klasifikasi";
import { ATURAN_AWAL, type Aturan } from "@/lib/bersihkan";

const persen = (x: number) => `${(x * 100).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;
const PER_HALAMAN = 20;
const tombol = "cursor-pointer rounded-md border border-neutral-300 px-2.5 py-1 text-xs disabled:cursor-default disabled:opacity-40";

type PosisiPohon = { simpul: SimpulModel; x: number; y: number; ya?: PosisiPohon; tidak?: PosisiPohon; dilipat: boolean };

function kedalamanPohon(simpul: SimpulModel): number {
  return simpul.jenis === "daun" ? 0 : 1 + Math.max(kedalamanPohon(simpul.rendah), kedalamanPohon(simpul.tinggi));
}

function tataPohon(akar: SimpulModel, batas: number) {
  const hitungDaun = (simpul: SimpulModel, tingkat: number): number =>
    simpul.jenis === "daun" || tingkat >= batas ? 1 : hitungDaun(simpul.rendah, tingkat + 1) + hitungDaun(simpul.tinggi, tingkat + 1);
  const jumlahDaun = hitungDaun(akar, 0);
  const jarakX = 184;
  const lebar = Math.max(760, jumlahDaun * jarakX + 156);
  const tinggi = (batas + 1) * 132 + 24;
  const tengahAwal = 78;

  const posisikan = (simpul: SimpulModel, tingkat: number, awal: number): PosisiPohon => {
    const rentang = hitungDaun(simpul, tingkat);
    const posisi: PosisiPohon = {
      simpul,
      x: tengahAwal + (awal + rentang / 2) * jarakX,
      y: 48 + tingkat * 132,
      dilipat: simpul.jenis === "cabang" && tingkat >= batas,
    };
    if (simpul.jenis === "cabang" && tingkat < batas) {
      const rentangYa = hitungDaun(simpul.rendah, tingkat + 1);
      posisi.ya = posisikan(simpul.rendah, tingkat + 1, awal);
      posisi.tidak = posisikan(simpul.tinggi, tingkat + 1, awal + rentangYa);
    }
    return posisi;
  };
  return { lebar, tinggi, akar: posisikan(akar, 0, 0) };
}

function PohonKeputusan({ simpul }: { simpul: SimpulModel }) {
  const [semua, setSemua] = useState(false);
  useEffect(() => setSemua(false), [simpul]);
  const kedalaman = kedalamanPohon(simpul);
  const batas = semua ? kedalaman : Math.min(2, kedalaman);
  const tata = useMemo(() => tataPohon(simpul, batas), [simpul, batas]);
  const garis = (induk: PosisiPohon, anak: PosisiPohon, label: string) => {
    const y1 = induk.y + 39;
    const y2 = anak.y - 39;
    const tengah = (y1 + y2) / 2;
    return <g key={`${induk.x}-${anak.x}`}>
      <path d={`M ${induk.x} ${y1} C ${induk.x} ${tengah}, ${anak.x} ${tengah}, ${anak.x} ${y2}`} fill="none" stroke="#a3a3a3" strokeWidth="1.5" />
      <text x={(induk.x + anak.x) / 2} y={tengah - 4} textAnchor="middle" fontSize="11" fill="#737373">{label}</text>
    </g>;
  };
  const gambar = (posisi: PosisiPohon): ReactNode => {
    const simpul = posisi.simpul;
    const simpulDaun = simpul.jenis === "daun";

    const baris1 =
      simpul.jenis === "daun"
        ? "Prediksi"
        : `TF-IDF: ${simpul.kata.slice(0, 20)}${simpul.kata.length > 20 ? "…" : ""}`;

    const baris2 =
      simpul.jenis === "daun"
        ? simpul.label
        : `≤ ${simpul.ambang.toFixed(3)}`;
    return <g key={`${posisi.x}-${posisi.y}`}>
      {posisi.ya && garis(posisi, posisi.ya, "Ya")}
      {posisi.tidak && garis(posisi, posisi.tidak, "Tidak")}
      <rect x={posisi.x - 78} y={posisi.y - 38} width="156" height="76" rx="10" fill={simpulDaun ? "#f5f5f5" : "#ffffff"} stroke={simpulDaun ? "#d4d4d4" : "#a3a3a3"} strokeWidth="1.5" />
      <text x={posisi.x} y={posisi.y - 5} textAnchor="middle" fontSize="12" fill="#262626">{baris1}</text>
      <text x={posisi.x} y={posisi.y + 15} textAnchor="middle" fontSize="12" fontWeight="600" fill="#171717">{baris2}</text>
      {posisi.dilipat && <text x={posisi.x} y={posisi.y + 30} textAnchor="middle" fontSize="10" fill="#737373">cabang dilipat</text>}
      {posisi.ya && gambar(posisi.ya)}
      {posisi.tidak && gambar(posisi.tidak)}
    </g>;
  };

  return <div className="space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-xs text-neutral-500">Contoh pohon 1 dari 25 · keputusan akhir memakai voting semua pohon.</p>
      {kedalaman > 2 && <button type="button" className={tombol} onClick={() => setSemua(!semua)}>{semua ? "Ringkas pohon" : "Tampilkan semua cabang"}</button>}
    </div>
    <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white p-2">
      <svg role="img" aria-label="Diagram cabang pohon Random Forest" viewBox={`0 0 ${tata.lebar} ${tata.tinggi}`} width={tata.lebar} height={tata.tinggi}>
        {gambar(tata.akar)}
      </svg>
    </div>
  </div>;
}

function sebarKategori(data: Dokumen[]) {
  const kelompok = new Map<string, Dokumen[]>();
  for (const dokumen of data) {
    const daftar = kelompok.get(dokumen.label) ?? [];
    daftar.push(dokumen);
    kelompok.set(dokumen.label, daftar);
  }
  const daftar = [...kelompok.values()];
  const jumlahMaks = Math.max(0, ...daftar.map((x) => x.length));
  const hasil: Dokumen[] = [];
  for (let i = 0; i < jumlahMaks; i++) for (const kategori of daftar) if (kategori[i]) hasil.push(kategori[i]);
  return hasil;
}

export function Pemodelan({ kategori: kategoriDiatur = [], dataLabelOtomatis = [], totalDataLabelOtomatis = 0, aturan = ATURAN_AWAL, emoji = ATURAN_AWAL.emoji }: { kategori: string[]; dataLabelOtomatis: Dokumen[]; totalDataLabelOtomatis: number; aturan: Aturan; emoji: Aturan["emoji"] }) {
  const [pesan, setPesan] = useState("");
  const [hasilOtomatis, setHasilOtomatis] = useState<HasilModel>();
  const [teksMasukan, setTeksMasukan] = useState("");
  const [hasilPrediksi, setHasilPrediksi] = useState<{ teks: string; svm: string; randomForest: string }[]>();
  const [memprediksi, setMemprediksi] = useState(false);
  const [halaman, setHalaman] = useState(0);
  const dataTampil = useMemo(() => sebarKategori(dataLabelOtomatis), [dataLabelOtomatis]);

  useEffect(() => {
    if (!dataTampil.length) { setHasilOtomatis(undefined); return; }
    setPesan("");
    setHasilOtomatis(undefined);
    const worker = new Worker(new URL("../lib/klasifikasi-pekerja.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<{ hasil?: HasilModel; pesan?: string }>) => {
      if (data.hasil) setHasilOtomatis(data.hasil);
      else setPesan(data.pesan ?? "Pelatihan model berhenti.");
    };
    worker.onerror = () => setPesan("Pelatihan model berhenti. Muat ulang halaman untuk mencoba lagi.");
    worker.postMessage({ tipe: "latih", dokumen: dataTampil });
    return () => worker.terminate();
  }, [dataTampil]);

  useEffect(() => setHalaman(0), [dataTampil]);

  const kategori = kategoriDiatur;
  const jumlahPerKategori = new Map(kategori.map((nama) => [nama, dataTampil.filter((x) => x.label === nama).length]));
  const totalHalaman = Math.max(1, Math.ceil(dataTampil.length / PER_HALAMAN));
  const awal = halaman * PER_HALAMAN;
  const barisHalaman = dataTampil.slice(awal, awal + PER_HALAMAN);
  const matriks = (data: number[][]) => <Tabel kepala={["Aktual ↓ / Prediksi →", ...kategori]} baris={data.map((baris, i) => [kategori[i], ...baris.map(angka)])} />;

  function jalankanPrediksi() {
    const teks = teksMasukan.trim();
    if (!teks) return;
    setMemprediksi(true);
    setHasilPrediksi(undefined);
    const worker = new Worker(new URL("../lib/klasifikasi-pekerja.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<{ prediksi?: { svm: string[]; randomForest: string[] }; pesan?: string }>) => {
      worker.terminate();
      if (data.prediksi) setHasilPrediksi([{ teks, svm: data.prediksi.svm[0], randomForest: data.prediksi.randomForest[0] }]);
      else setPesan(data.pesan ?? "Klasifikasi berhenti.");
      setMemprediksi(false);
    };
    worker.onerror = () => { worker.terminate(); setMemprediksi(false); setPesan("Klasifikasi berhenti. Muat ulang halaman untuk mencoba lagi."); };
    worker.postMessage({ tipe: "prediksi", dokumen: dataTampil, teks: [teks], aturan });
  }

  return <>
    <Kartu judul="Data latih berlabel">
      <p className="mb-3 text-sm text-neutral-600">Ulasan yang sudah dikelompokkan di Kategori Keluhan menjadi contoh untuk melatih model. Label awal dibuat dari kata kunci, jadi periksa sampelnya sebelum memakai prediksi untuk keputusan penting.</p>
      <div className="mb-3 flex flex-wrap gap-2">
        <span className="self-center text-xs text-neutral-500">Sampel pelatihan seimbang: {angka(dataLabelOtomatis.length)} dari {angka(totalDataLabelOtomatis)} ulasan berlabel otomatis · maksimal 100 per kategori · {kategori.length} kategori aktif</span>
      </div>
      <p className="mb-3 text-xs text-neutral-500">Contoh berlabel per kategori: {kategori.map((nama) => `${nama} ${angka(jumlahPerKategori.get(nama) ?? 0)}`).join(" · ")}</p>
      {pesan && <p role="alert" className="mb-3 text-sm text-amber-700">{pesan}</p>}
      {dataTampil.length > 0 && <>
        <div className="overflow-x-auto rounded-lg border border-neutral-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-neutral-50 text-neutral-500"><tr><th className="w-16 px-3 py-2 font-medium">No</th><th className="px-3 py-2 font-medium">Ulasan</th><th className="w-48 px-3 py-2 font-medium">Label otomatis</th></tr></thead>
            <tbody>{barisHalaman.map((x, i) => <tr key={`${awal + i}-${x.label}`} className="border-t border-neutral-100 align-top"><td className="px-3 py-2 tabular-nums text-neutral-500">{(awal + i + 1).toLocaleString("id-ID")}</td><td className="px-3 py-2 leading-5 wrap-break-word"><TeksPraproses teks={x.teks} emoji={emoji} /></td><td className="px-3 py-2">{x.label}</td></tr>)}</tbody>
          </table>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500">
          <span>Halaman {(halaman + 1).toLocaleString("id-ID")} dari {totalHalaman.toLocaleString("id-ID")} · {dataTampil.length.toLocaleString("id-ID")} baris</span>
          <span className="flex gap-2">
            <button type="button" className={tombol} disabled={halaman === 0} onClick={() => setHalaman(0)}>Awal</button>
            <button type="button" className={tombol} disabled={halaman === 0} onClick={() => setHalaman(halaman - 1)}>Sebelumnya</button>
            <button type="button" className={tombol} disabled={halaman + 1 >= totalHalaman} onClick={() => setHalaman(halaman + 1)}>Berikutnya</button>
            <button type="button" className={tombol} disabled={halaman + 1 >= totalHalaman} onClick={() => setHalaman(totalHalaman - 1)}>Akhir</button>
          </span>
        </div>
      </>}
    </Kartu>
    <Kartu judul="Latih dan evaluasi model">
      {!dataTampil.length && <p className="mb-3 text-sm text-neutral-500">Buka Kategori Keluhan, atur kategori, lalu simpan data untuk klasifikasi. Model akan dilatih dari ulasan berlabel yang tersimpan.</p>}
      {pesan && <p role="alert" className="mb-3 text-sm text-amber-700">{pesan}</p>}
      {dataTampil.length > 0 && !hasilOtomatis && !pesan && <p className="mb-3 text-sm text-neutral-500">Melatih model otomatis...</p>}
      {hasilOtomatis && <>
        <p className="mb-2 text-sm">Evaluasi memakai {angka(hasilOtomatis.jumlahLatih)} data latih dan {angka(hasilOtomatis.jumlahUji)} data uji pada {hasilOtomatis.kategori.length} kategori.</p>
        <p className="mb-3 text-xs text-neutral-500">Akurasi menunjukkan proporsi prediksi benar. Precision, recall, dan F1 macro merata-ratakan hasil tiap kategori. Pada confusion matrix, baris adalah kategori aktual dan kolom adalah prediksi.</p>
        <Tabel kepala={["Model", "Akurasi", "Precision macro", "Recall macro", "Macro-F1"]} baris={[["SVM linear", persen(hasilOtomatis.svm.akurasi), persen(hasilOtomatis.svm.precision), persen(hasilOtomatis.svm.recall), persen(hasilOtomatis.svm.macroF1)], ["Random Forest", persen(hasilOtomatis.randomForest.akurasi), persen(hasilOtomatis.randomForest.precision), persen(hasilOtomatis.randomForest.recall), persen(hasilOtomatis.randomForest.macroF1)]]} />
        <section className="mt-4 space-y-2">
          <h3 className="text-sm font-medium">Kata pembeda SVM per kategori</h3>
          <p className="text-xs text-neutral-500">SVM linear membandingkan bobot kata untuk memisahkan kategori. Kata di bawah paling mendukung atau menentang tiap kategori pada data latih.</p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {hasilOtomatis.kataSvm.map((x) => <div key={x.kategori} className="rounded-lg border border-neutral-200 p-3 text-xs">
              <h4 className="mb-2 font-medium">{x.kategori}</h4>
              <p className="text-neutral-500">Mendukung</p>
              <p className="mb-2">{x.mendukung.join(", ") || "Belum ada kata pembeda"}</p>
              <p className="text-neutral-500">Menentang</p>
              <p>{x.menentang.join(", ") || "Belum ada kata pembeda"}</p>
            </div>)}
          </div>
        </section>
        <section className="mt-4 space-y-2">
          <h3 className="text-sm font-medium">Cabang pohon Random Forest</h3>
          <PohonKeputusan simpul={hasilOtomatis.pohonRandomForest} />
        </section>
        <div className="mt-4 grid gap-4 lg:grid-cols-2"><section><h3 className="mb-2 text-sm font-medium">Confusion matrix · SVM</h3>{matriks(hasilOtomatis.confusionSvm)}</section><section><h3 className="mb-2 text-sm font-medium">Confusion matrix · Random Forest</h3>{matriks(hasilOtomatis.confusionForest)}</section></div>
      </>}
    </Kartu>
    <Kartu judul="Klasifikasikan ulasan">
      <p className="mb-2 text-sm text-neutral-600">Masukkan satu ulasan untuk menguji model yang sudah dilatih. Teks diproses dengan aturan preprocessing data latih.</p>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <textarea aria-label="Teks ulasan untuk diklasifikasikan" value={teksMasukan} onChange={(e) => setTeksMasukan(e.target.value)} rows={2} placeholder="Contoh: saldo terpotong tetapi paket belum aktif" className="min-h-11 flex-1 resize-y rounded-md border border-neutral-300 px-3 py-2 text-sm" />
        <button type="button" disabled={!dataTampil.length || memprediksi || !teksMasukan.trim()} onClick={jalankanPrediksi} className="cursor-pointer rounded-lg bg-neutral-800 px-4 py-2 text-sm text-white disabled:cursor-not-allowed disabled:opacity-50">{memprediksi ? "Memproses..." : "Klasifikasikan"}</button>
      </div>
      {hasilPrediksi?.[0] && <div className="mt-3 rounded-lg bg-neutral-50 p-3 text-sm"><p className="mb-2 text-neutral-500">Hasil klasifikasi</p><p><span className="font-medium">SVM:</span> {hasilPrediksi[0].svm}</p><p><span className="font-medium">Random Forest:</span> {hasilPrediksi[0].randomForest}</p></div>}
    </Kartu>
  </>;
}
