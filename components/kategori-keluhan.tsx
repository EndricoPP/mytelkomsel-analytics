"use client";

import { LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { angka, Kartu, Tabel } from "@/components/ui";
import { TeksPraproses } from "@/components/hasil-praproses";
import { ATURAN_AWAL, type Aturan } from "@/lib/bersihkan";
import { ATUR_AWAL, PERLU_DICEK, type Atur, type HasilKategori, type Kategori, type UlasanTabelKategori } from "@/lib/kategori";
import type { Kabar, Perintah } from "@/lib/pekerja";
import type { Pengambilan } from "@/lib/ulasan";

const KUNCI = "kategori-keluhan";
const KUNCI_MODEL = "model-latihan-otomatis";
const kecil = "cursor-pointer rounded-md border border-neutral-300 px-2.5 py-1 text-xs";
const PER_HALAMAN_KATEGORI = 20;
const isian = "rounded-md border border-neutral-300 px-2 py-1.5 text-sm";

function simpanModelTerakhir(hasil: HasilKategori, atur: Atur) {
  try {
    const aturanPraproses: Aturan = { ...ATURAN_AWAL, ...JSON.parse(localStorage.getItem("aturan-cleansing") ?? "{}"), kolom: "ulasan" };
    localStorage.setItem(KUNCI_MODEL, JSON.stringify({
      kategori: atur.daftar.filter((k) => k.aktif).map((k) => k.nama),
      dataLabelOtomatis: hasil.dataLatihModel,
      totalDataLabelOtomatis: hasil.totalDataLatihModel,
      aturanPraproses,
    }));
  } catch {}
}

export function KategoriKeluhan() {
  const [atur, setAtur] = useState<Atur>();
  const [muatan, setMuatan] = useState<{ jumlah: number; dari: number; selesai: boolean }>();
  const [emojiPraproses, setEmojiPraproses] = useState<Aturan["emoji"]>(ATURAN_AWAL.emoji);
  const [hasil, setHasil] = useState<HasilKategori>();
  const [pesan, setPesan] = useState("");
  const [menghitung, setMenghitung] = useState(false);
  const pekerja = useRef<Worker>(null);
  const [saranDipilih, setSaranDipilih] = useState("");
  const [labelSaran, setLabelSaran] = useState("");
  const [eksekusiSaran, setEksekusiSaran] = useState(false);
  const [hasilKunci, setHasilKunci] = useState("");
  const kunciHasilDiminta = useRef("");
  const [saranKunci, setSaranKunci] = useState("");
  const manualDiminta = useRef(false);
  const [refreshKategori, setRefreshKategori] = useState("");
  const [tampilanKata, setTampilanKata] = useState<"frekuensi" | "kalimat">("frekuensi");
  const [halamanKategori, setHalamanKategori] = useState<Record<string, { nomor: number; total: number; baris: UlasanTabelKategori[] }>>({});
  const [halamanDiminta, setHalamanDiminta] = useState<Record<string, number>>({});
  const halamanDimintaRef = useRef<Record<string, number>>({});
  const aturTerbaru = useRef<Atur | undefined>(undefined);
  const tampilanTerbaru = useRef(tampilanKata);
  useEffect(() => {
    aturTerbaru.current = atur;
    tampilanTerbaru.current = tampilanKata;
  }, [atur, tampilanKata]);

  useEffect(() => {
    let batal = false;
    const w = new Worker(new URL("../lib/pekerja.ts", import.meta.url), { type: "module" });
    pekerja.current = w;
    w.onerror = () => {
      setPesan("Pemrosesan data berhenti. Muat ulang halaman.");
      setRefreshKategori("");
    };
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
          setHalamanKategori({});
          setHalamanDiminta({});
          halamanDimintaRef.current = {};
          setSaranKunci(kunciHasilDiminta.current);
          if (manualDiminta.current) {
            setHasilKunci(kunciHasilDiminta.current);
            simpanModelTerakhir(kabar.hasil, aturTerbaru.current ?? ATUR_AWAL);
          }
          manualDiminta.current = false;
          setMenghitung(false);
          if (tampilanTerbaru.current === "kalimat" && aturTerbaru.current) {
            const nama = [...kabar.hasil.jumlah.map(([kategori]) => kategori), PERLU_DICEK];
            nama.forEach((kategori) => w.postMessage({ tipe: "halamanKategori", nama: kategori, nomor: 0 } satisfies Perintah));
          }
        } else if (kabar.tipe === "contohKategori") {
          setHasil((sebelumnya) => sebelumnya ? { ...sebelumnya, contohUlasan: { ...sebelumnya.contohUlasan, [kabar.nama]: kabar.baris } } : sebelumnya);
          setRefreshKategori("");
        } else if (kabar.tipe === "halamanKategori") {
          if (halamanDimintaRef.current[kabar.nama] !== kabar.nomor) return;
          setHalamanKategori((sebelumnya) => ({ ...sebelumnya, [kabar.nama]: kabar }));
          setHalamanDiminta((sebelumnya) => {
            const baru = { ...sebelumnya };
            delete baru[kabar.nama];
            return baru;
          });
        } else if (kabar.tipe === "galat") {
          setPesan(kabar.pesan);
          setRefreshKategori("");
          setHalamanDiminta({});
        }
      };
      const aturan: Aturan = { ...ATURAN_AWAL, ...JSON.parse(localStorage.getItem("aturan-cleansing") ?? "{}"), kolom: "ulasan" };
      setEmojiPraproses(aturan.emoji);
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
  // Perubahan aturan tidak menjalankan klasifikasi. Hasil hanya berubah lewat tombol eksekusi.
  const kunci = atur && JSON.stringify([atur.rating, atur.minKata, atur.daftar.map((k) => [k.nama, k.aktif, k.kata])]);
  const hasilKedaluwarsa = Boolean(hasil && kunci && hasilKunci && hasilKunci !== kunci);
  const saranSiap = Boolean(hasil && kunci && saranKunci === kunci);
  const hasilDieksekusi = Boolean(hasil && kunci && hasilKunci === kunci);

  // Siapkan contoh dan saran label secara otomatis; klasifikasi final tetap menunggu tombol.
  useEffect(() => {
    if (!siap || !atur || !kunci || saranKunci === kunci || (manualDiminta.current && kunciHasilDiminta.current === kunci)) return;
    kunciHasilDiminta.current = kunci;
    manualDiminta.current = false;
    pekerja.current?.postMessage({ tipe: "kategori", atur } satisfies Perintah);
  }, [siap, kunci, saranKunci, atur]);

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

  // Kata saran baru disimpan setelah pengguna menekan tombol eksekusi.
  function pakaiSaran(nama: string) {
    const kata = saranDipilih;
    const ada = atur!.daftar.some((k) => k.nama.toLowerCase() === nama.toLowerCase());
    const baru = ada
      ? atur!.daftar.map((k) => (k.nama.toLowerCase() === nama.toLowerCase() && !k.kata.includes(kata) ? { ...k, kata: [...k.kata, kata] } : k))
      : [...atur!.daftar, { nama, cakupan: "", kata: [kata], aktif: true }];
    simpan({ ...atur!, daftar: baru });
    setSaranDipilih("");
    setLabelSaran("");
    setEksekusiSaran(false);
  }

  function refreshContoh(nama: string) {
    if (!atur || !kunci) return;
    setRefreshKategori(nama);
    pekerja.current?.postMessage({ tipe: "refreshKategori", atur, nama } satisfies Perintah);
  }

  function mintaHalamanKategori(nama: string, nomor: number) {
    if (!siap) return;
    halamanDimintaRef.current[nama] = nomor;
    setHalamanDiminta((sebelumnya) => ({ ...sebelumnya, [nama]: nomor }));
    pekerja.current?.postMessage({ tipe: "halamanKategori", nama, nomor } satisfies Perintah);
  }

  function ubahTampilanKata(tampilan: "frekuensi" | "kalimat") {
    setTampilanKata(tampilan);
    if (tampilan !== "kalimat" || !hasil) return;
    [...hasil.jumlah.map(([nama]) => nama), PERLU_DICEK].forEach((nama) => {
      if (!halamanKategori[nama] && halamanDimintaRef.current[nama] === undefined) mintaHalamanKategori(nama, 0);
    });
  }

  const jumlah = new Map(hasil?.jumlah);
  const persen = (n: number) => (hasil?.keluhan ? `${((n / hasil.keluhan) * 100).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%` : "0%");
  const barisTabel = hasil
    ? [...hasil.jumlah, [PERLU_DICEK, hasil.perluDicek] as [string, number]].map(([nama, n]) => [nama, angka(n), persen(n)])
    : [];
  const kategoriUntukTabel = hasil ? [...hasil.jumlah.map(([nama]) => nama), PERLU_DICEK] : [];
  const contohUlasan = (nama: string) => {
    const baris = hasil?.contohUlasan[nama] ?? [];
    if (!baris.length) return <p className="text-xs text-neutral-500">Belum ada ulasan yang cocok dengan kata kunci kategori ini.</p>;
    return (
      <div className="min-w-0 flex-1">
        <p className="mb-1 text-xs text-neutral-500">Contoh ulasan ({angka(baris.length)})</p>
        <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="bg-neutral-50 text-neutral-500"><tr><th className="px-3 py-2 font-medium">Rating</th><th className="px-3 py-2 font-medium">Ulasan</th></tr></thead>
            <tbody>{baris.map((u) => (
              <tr key={u.review_id} className="border-t border-neutral-100 align-top">
                <td className="px-3 py-2">{u.rating}</td>
                <td className="px-3 py-2 leading-5 wrap-break-word"><TeksPraproses teks={u.teks} emoji={emojiPraproses} /></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </div>
    );
  };
  const alasanDipilih = saranDipilih ? hasil?.alasanSaran[saranDipilih] : undefined;
  const kategoriDidukung = alasanDipilih?.kategori ?? [];
  const namaKategoriBaru = (() => {
    const kata = alasanDipilih?.kata.slice(0, 2).map(([x]) => x) ?? [];
    const nama = kata.length ? kata.join(" ") : saranDipilih;
    return nama.replace(/(^| )[a-z]/g, (h) => h.toUpperCase());
  })();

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
          {!pesan && (!siap || menghitung || (siap && !saranSiap)) && <LoaderCircle className="size-4 animate-spin" />}
          {pesan
            ? pesan
            : !siap
              ? `Memuat data: ${angka(muatan?.jumlah ?? 0)} dari ${angka(muatan?.dari ?? 0)} baris...`
              : menghitung
                ? "Mengelompokkan..."
                : !saranSiap
                  ? "Menyiapkan contoh ulasan dan saran kategori..."
                  : hasilDieksekusi && hasil
                    ? `${angka(hasil.keluhan)} dari ${angka(hasil.bersih)} data bersih masuk sebagai keluhan.`
                    : "Contoh ulasan dan saran kategori siap. Refresh pada kategori untuk memperbarui contoh."}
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
              <div className="flex flex-col gap-2">
                <button type="button" className={kecil} disabled={!siap || menghitung || Boolean(refreshKategori) || !k.aktif} onClick={() => refreshContoh(k.nama)}>
                  {refreshKategori === k.nama ? "Memperbarui..." : "Refresh"}
                </button>
                {contohUlasan(k.nama)}
              </div>
            </li>
          ))}
        </ul>
        {saranSiap && hasil && (
          <div className="mt-4 space-y-4 border-t border-neutral-100 pt-3 text-sm">
            <section className="space-y-2">
            <p>
              <b>{PERLU_DICEK}</b>: {angka(hasil.perluDicek)} ulasan · {persen(hasil.perluDicek)}
              <span className="text-neutral-500"> (tidak ada kata kunci yang cocok, atau skor tertinggi sama di beberapa kategori)</span>
            </p>
            {hasil.saran.length > 0 && (
              <div className="space-y-2">
                <p>Saran kata diambil dari ulasan yang belum cocok. Pilih kata, masukkan ke kata kunci kategori, lalu tekan Refresh di kategori tersebut untuk memperbarui contoh ulasan.</p>
                <div className="flex flex-wrap gap-1.5">
                  {hasil.saran.map(([kata, n]) => (
                    <button key={kata} type="button" aria-pressed={saranDipilih === kata} className={`${kecil} border-dashed aria-pressed:border-solid aria-pressed:bg-neutral-800 aria-pressed:text-white`} onClick={() => setSaranDipilih(kata)}>
                      {kata} ({angka(n)})
                    </button>
                  ))}
                </div>
                {saranDipilih && (
                  <div className="space-y-3 rounded-lg bg-neutral-100 p-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                    <span>Kata/frasa:</span>
                    <span className="rounded-full border border-neutral-300 bg-white px-3 py-1">{saranDipilih} · {angka(hasil.saran.find(([k]) => k === saranDipilih)?.[1] ?? 0)} ulasan</span>
                    <span className="w-full text-xs text-neutral-500">Ulasan hasil preprocessing:</span>
                    <div className="w-full overflow-x-auto rounded-lg border border-neutral-200 bg-white">
                      <table className="w-full text-left text-xs">
                        <tbody>{(hasil.contohSaran[saranDipilih] ?? []).map((caption, i) => <tr key={`${saranDipilih}-${i}`} className="border-t border-neutral-100"><td className="px-3 py-2 align-top leading-5 wrap-break-word"><TeksPraproses teks={caption} emoji={emojiPraproses} /></td></tr>)}</tbody>
                      </table>
                    </div>
                    <div className="w-full space-y-1 pt-2">
                      <b>Kenapa saran ini?</b>
                      <p className="text-xs text-neutral-600">Muncul pada {angka(hasil.saran.find(([k]) => k === saranDipilih)?.[1] ?? 0)} ulasan yang belum terkelompok. Kata/frasa ini didukung oleh pola kata yang sering muncul bersamanya:</p>
                      <div className="flex flex-wrap gap-1.5">
                        {(alasanDipilih?.kata ?? []).map(([kata, n]) => <span key={kata} className="rounded-full border border-neutral-300 bg-white px-2.5 py-1 text-xs">{kata} ({angka(n)})</span>)}
                      </div>
                    </div>
                    <span className="w-full pt-1">Kategori yang didukung contoh ulasan:</span>
                    {kategoriDidukung.length ? kategoriDidukung.map(([nama, n, bukti]) => (
                      <button key={nama} type="button" aria-pressed={labelSaran === nama} title={`Cocok bersama kata kunci: ${bukti.join(", ") || "—"}`} className={`${kecil} bg-white aria-pressed:bg-neutral-800 aria-pressed:text-white`} onClick={() => { setLabelSaran(nama); setEksekusiSaran(true); }}>{nama} · {angka(n)} contoh</button>
                    )) : <span className="text-xs text-neutral-600">Belum ada kategori lama yang mendapat dukungan kata kunci langsung dari contoh ini.</span>}
                    <button type="button" className={`${kecil} bg-white font-medium`} onClick={() => { setLabelSaran(namaKategoriBaru); setEksekusiSaran(true); }}>+ Pertimbangkan kategori baru: {namaKategoriBaru}</button>
                    <button type="button" className={`${kecil} bg-white`} onClick={() => { setSaranDipilih(""); setLabelSaran(""); }}>Batal</button>
                    </div>
                    {labelSaran && eksekusiSaran && (
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="w-full text-xs text-neutral-600">
                          {kategoriDidukung.some(([nama]) => nama === labelSaran)
                            ? `Alasan: ${labelSaran} paling didukung oleh kemunculan bersama kata kunci ${kategoriDidukung.find(([nama]) => nama === labelSaran)?.[2].join(", ")}. Periksa lagi caption sebelum menyimpan.`
                            : `Alasan kategori baru: pola kata “${(alasanDipilih?.kata.slice(0, 4).map(([kata]) => kata) ?? []).join(", ")}” berulang, sementara contoh belum cocok kuat dengan kata kunci kategori lama. Ini kandidat untuk ditinjau manusia, bukan label otomatis.`}
                        </p>
                        <select aria-label="Koreksi kategori saran" className={isian} value="" onChange={(e) => { if (e.target.value) { setLabelSaran(e.target.value); pakaiSaran(e.target.value); } }}>
                          <option value="">Pilih label lain bila saran ini keliru...</option>
                          {atur.daftar.filter((k) => k.aktif && k.nama !== labelSaran).map((k) => <option key={k.nama} value={k.nama}>{k.nama}</option>)}
                        </select>
                        <button type="button" className="cursor-pointer rounded-md bg-neutral-800 px-3 py-1.5 text-xs text-white" onClick={() => pakaiSaran(labelSaran)}>Terapkan kata kunci</button>
                        <span className="text-xs text-neutral-500">Sistem akan memakai kata/frasa ini sebagai kata kunci label terpilih.</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
            </section>
          </div>
        )}
        {hasilKedaluwarsa && <p className="mt-4 text-sm text-amber-700">Aturan berubah. Tekan Eksekusi pengelompokan untuk memperbarui tabel hasil.</p>}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-neutral-100 pt-3">
          <button type="button" className={kecil} onClick={() => confirm("Kembalikan semua kategori ke isian awal?") && simpan(ATUR_AWAL)}>
            Kembalikan ke awal
          </button>
          <button
            type="button"
            disabled={!siap || menghitung}
            className="shrink-0 cursor-pointer rounded-lg bg-neutral-800 px-4 py-2 text-sm text-white disabled:cursor-not-allowed disabled:opacity-50"
            onClick={() => {
              if (!atur || !kunci) return;
              if (saranKunci === kunci && hasil) {
                setHasilKunci(kunci);
                simpanModelTerakhir(hasil, atur);
                return;
              }
              const sedangDihitung = kunciHasilDiminta.current === kunci;
              kunciHasilDiminta.current = kunci;
              manualDiminta.current = true;
              setMenghitung(true);
              if (!sedangDihitung) pekerja.current?.postMessage({ tipe: "kategori", atur } satisfies Perintah);
            }}
          >
            {menghitung ? "Mengelompokkan..." : saranSiap && !hasilDieksekusi ? "Simpan data untuk klasifikasi" : "Eksekusi pengelompokan"}
          </button>
        </div>
      </Kartu>
      {hasilDieksekusi && hasil && !hasilKedaluwarsa && (
        <>
          <Kartu judul="Jumlah dan persentase per kategori">
            <p className="mb-2 text-xs text-neutral-500">Persentase dihitung dari {angka(hasil.keluhan)} ulasan yang masuk sebagai keluhan.</p>
            <Tabel kepala={["Kategori", "Jumlah ulasan", "Persentase"]} baris={barisTabel} />
          </Kartu>
          <Kartu judul="Kata yang paling sering muncul per kategori">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 pb-3">
              <p className="text-xs text-neutral-500">{tampilanKata === "frekuensi" ? "Frekuensi kata pada ulasan hasil preprocessing." : "Ulasan hasil preprocessing, dikelompokkan per kategori dan bisa ditelusuri sampai habis."}</p>
              <div className="flex gap-1.5" aria-label="Tampilan kata per kategori">
                <button type="button" aria-pressed={tampilanKata === "frekuensi"} className={`${kecil} aria-pressed:bg-neutral-800 aria-pressed:text-white`} onClick={() => ubahTampilanKata("frekuensi")}>Kata sering muncul</button>
                <button type="button" aria-pressed={tampilanKata === "kalimat"} className={`${kecil} aria-pressed:bg-neutral-800 aria-pressed:text-white`} onClick={() => ubahTampilanKata("kalimat")}>Tabel kalimat</button>
              </div>
            </div>
            {tampilanKata === "frekuensi" ? (
              <div className="space-y-4">
                {[...hasil.jumlah.map(([nama]) => nama), PERLU_DICEK].map((nama) => {
                  const kata = hasil.kataPerKategori[nama] ?? [];
                  return (
                    <section key={nama} className="space-y-2">
                      <h3 className="text-sm font-medium">{nama}</h3>
                      {kata.length ? (
                        <div className="flex flex-wrap gap-1.5">
                          {kata.map(([teks, n]) => <span key={teks} className="rounded-md border border-neutral-300 px-2.5 py-1 text-xs">{teks} ({angka(n)})</span>)}
                        </div>
                      ) : <p className="text-xs text-neutral-500">Belum ada kata yang tercatat.</p>}
                    </section>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-5">
                {kategoriUntukTabel.map((nama) => {
                  const halaman = halamanKategori[nama];
                  const nomor = halaman?.nomor ?? halamanDiminta[nama] ?? 0;
                  const total = halaman?.total ?? (nama === PERLU_DICEK ? hasil.perluDicek : jumlah.get(nama) ?? 0);
                  const totalHalaman = Math.max(1, Math.ceil(total / PER_HALAMAN_KATEGORI));
                  return (
                    <section key={nama} className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-medium">{nama} <span className="font-normal text-neutral-500">· {angka(total)} ulasan</span></h3>
                        <div className="flex items-center gap-2 text-xs text-neutral-500">
                          <span>{halaman ? `Halaman ${nomor + 1} dari ${angka(totalHalaman)}` : "Memuat ulasan..."}</span>
                          <button type="button" className={kecil} disabled={!halaman || nomor <= 0 || halamanDiminta[nama] !== undefined} onClick={() => mintaHalamanKategori(nama, nomor - 1)}>Sebelumnya</button>
                          <button type="button" className={kecil} disabled={!halaman || nomor + 1 >= totalHalaman || halamanDiminta[nama] !== undefined} onClick={() => mintaHalamanKategori(nama, nomor + 1)}>Berikutnya</button>
                        </div>
                      </div>
                      <div className="overflow-x-auto rounded-lg border border-neutral-200">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-neutral-50 text-neutral-500"><tr><th className="px-3 py-2 font-medium">Rating</th><th className="px-3 py-2 font-medium">Kalimat preprocessing</th><th className="px-3 py-2 font-medium">Kata sering muncul</th></tr></thead>
                          <tbody>{halaman?.baris.map((u) => {
                            const token = new Set(u.teks.split(/\s+/));
                            const cocok = (hasil.kataPerKategori[nama] ?? []).map(([teks]) => teks).filter((teks) => token.has(teks));
                            return (
                              <tr key={u.review_id} className="border-t border-neutral-100 align-top">
                                <td className="px-3 py-2">{u.rating}</td>
                                <td className="px-3 py-2 leading-5 wrap-break-word"><TeksPraproses teks={u.teks} emoji={emojiPraproses} sorot={cocok} /></td>
                                <td className="px-3 py-2"><div className="flex flex-wrap gap-1">{cocok.map((teks) => <span key={teks} className="rounded-full border border-neutral-300 px-2 py-0.5">{teks}</span>)}</div></td>
                              </tr>
                            );
                          })}</tbody>
                        </table>
                        {halaman && !halaman.baris.length && <p className="px-3 py-4 text-xs text-neutral-500">Belum ada ulasan.</p>}
                        {!halaman && <p className="px-3 py-4 text-xs text-neutral-500">Memuat ulasan...</p>}
                      </div>
                    </section>
                  );
                })}
              </div>
            )}
          </Kartu>
        </>
      )}
    </>
  );
}
