"use client";

import { LoaderCircle } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { HasilPraproses, TabelBanding, TabelBersih } from "@/components/hasil-praproses";
import { Impor } from "@/components/impor";
import { Kerangka } from "@/components/kerangka";
import { ATURAN_AWAL, type Aturan, type Baris } from "@/lib/bersihkan";
import type { Halaman, Jenis, Kabar, Perintah, Profil, Ringkasan } from "@/lib/pekerja";

const KUNCI = "aturan-cleansing";
const KUNCI_BERSIH = "cleansing-selesai";
const KUNCI_SELESAI = "preprocessing-selesai";
const KUNCI_HASIL = "hasil-preprocessing";
type Simpanan = { kunci: string; profil: Profil; baris: Halaman };
const kotak = "rounded-xl border border-neutral-200 bg-white p-5 shadow-sm";
const utama = "cursor-pointer rounded-lg bg-neutral-800 px-4 py-2 text-sm text-white";
const kecil = "cursor-pointer rounded-md border border-neutral-300 px-2.5 py-1 text-xs";
const isian = "rounded-md border border-neutral-300 px-2 py-1.5 text-sm";
const angka = (n: number) => n.toLocaleString("id-ID");

// Di luar komponen supaya hanya jalan sekali saat elemen muncul.
const gulir = (el: HTMLElement | null) => el?.scrollIntoView({ behavior: "smooth" });

// Daftar kata yang bisa ditambah dan dihapus.
function DaftarKata({ judul, kata, onUbah, kelas = "max-h-32" }: { judul: string; kata: string[]; onUbah: (kata: string[]) => void; kelas?: string }) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-medium">{judul}</h3>
      <form
        className="mb-2 flex gap-2"
        action={(form) => {
          const baru = String(form.get("kata")).trim().toLowerCase();
          if (baru && !kata.includes(baru)) onUbah([baru, ...kata]);
        }}
      >
        <input name="kata" required aria-label={judul} placeholder="Kata baru" className={`${isian} min-w-0 flex-1`} />
        <button className={kecil}>Tambah</button>
      </form>
      <ul className={`flex flex-wrap content-start gap-1.5 overflow-y-auto ${kelas}`}>
        {kata.map((k) => (
          <li key={k}>
            <button type="button" title="Hapus" className={kecil} onClick={() => onUbah(kata.filter((x) => x !== k))}>
              {k} ×
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AlurData() {
  const [dipilih, setDipilih] = useState<{ id?: number; versi: number; sibuk: boolean }>({ versi: 0, sibuk: false });
  const [status, setStatus] = useState<{ id: number; jumlah: number; selesai: boolean }>();
  const [hasil, setHasil] = useState<{ id: number; ringkasan: Ringkasan }>();
  const [galat, setGalat] = useState("");
  const [menyiapkan, setMenyiapkan] = useState(false);
  const pekerja = useRef<Worker>(null);
  const [dijalankan, setDijalankan] = useState("");
  const [diminta, setDiminta] = useState("");
  const [simpanan, setSimpanan] = useState<Simpanan>();
  const [bersih, setBersih] = useState<{ nomor: number; baris: Baris[] }>();
  const [menghitung, setMenghitung] = useState(false);
  const [diunduh, setDiunduh] = useState<Jenis>();
  const [profil, setProfil] = useState<{ kunci: string; profil: Profil }>();
  const [halaman, setHalaman] = useState<{ nomor: number; baris: Halaman }>();
  const isianBaku = useRef<HTMLInputElement>(null);
  const [asalEmoji, setAsalEmoji] = useState("");
  const [artiEmoji, setArtiEmoji] = useState("");
  const isianArti = useRef<HTMLInputElement>(null);
  const [aturan, setAturan] = useState<Aturan>(ATURAN_AWAL);
  const [asalKamus, setAsalKamus] = useState("");
  const [diDatabase, setDiDatabase] = useState(0);
  const [bakuKamus, setBakuKamus] = useState("");

  useEffect(() => {
    Promise.resolve()
      .then(() => {
        const isi = localStorage.getItem(KUNCI);
        if (isi) setAturan({ ...ATURAN_AWAL, ...JSON.parse(isi) });
        const terakhir = localStorage.getItem(KUNCI_HASIL);
        // salinan hasil kosong yang terlanjur tersimpan diabaikan
        const lama: Simpanan | null = terakhir ? JSON.parse(terakhir) : null;
        if (lama?.profil.baris) setSimpanan(lama);
      })
      .catch(() => {});
  }, []);

  function ubah(sebagian: Partial<Aturan>) {
    const baru = { ...aturan, ...sebagian };
    setMenghitung(true);
    setAturan(baru);
    localStorage.setItem(KUNCI, JSON.stringify(baru));
  }

  const kirim = (p: Perintah) => pekerja.current?.postMessage(p);
  const onPilih = useCallback((id: number | undefined, versi: number, sibuk: boolean) => setDipilih({ id, versi, sibuk }), []);

  useEffect(() => {
    const w = new Worker(new URL("../lib/pekerja.ts", import.meta.url), { type: "module" });
    w.onmessage = ({ data }: MessageEvent<Kabar>) => {
      if (data.tipe === "status") setStatus(data);
      else if (data.tipe === "ringkasan") {
        setHasil(data);
        setMenghitung(false);
      }
      else if (data.tipe === "profil") setProfil(data);
      else if (data.tipe === "halaman") setHalaman(data);
      else if (data.tipe === "halamanBersih") setBersih(data);
      else if (data.tipe === "galat") {
        setGalat(data.pesan);
        setMenghitung(false);
        setMenyiapkan(false);
      } else if (data.tipe === "berkas") {
        const href = URL.createObjectURL(data.isi);
        Object.assign(document.createElement("a"), { href, download: data.nama }).click();
        // beri waktu browser mulai mengunduh file besar
        setTimeout(() => URL.revokeObjectURL(href), 60_000);
        setMenyiapkan(false);
      }
    };
    w.onerror = () => setGalat("Pemrosesan data berhenti. Kemungkinan memori browser tidak cukup, muat ulang halaman.");
    pekerja.current = w;
    return () => {
      w.terminate();
      // Pindah menu hanya menyembunyikan halaman (state tetap ada), padahal data di worker ikut hilang.
      setStatus(undefined);
      setHasil(undefined);
      setProfil(undefined);
      setHalaman(undefined);
      setBersih(undefined);
      setDijalankan("");
      setDiminta("");
      setMenghitung(false);
      setMenyiapkan(false);
      setGalat("");
    };
  }, []);

  useEffect(() => {
    pekerja.current?.postMessage({ tipe: "aturan", aturan } satisfies Perintah);
  }, [aturan]);

  // Pemuatan dijeda selama ada import atau penghapusan berjalan.
  useEffect(() => {
    const { id, versi, sibuk } = dipilih;
    const perintah: Perintah = id && !sibuk ? { tipe: "muat", asal: location.origin, id, versi } : { tipe: "jeda" };
    pekerja.current?.postMessage(perintah);
  }, [dipilih]);

  function unduh(jenis: Jenis) {
    setMenyiapkan(true);
    setDiunduh(jenis);
    kirim({ tipe: "unduh", jenis });
  }

  const ringkasan = hasil && hasil.id === dipilih.id ? hasil.ringkasan : undefined;
  const muatan = status && status.id === dipilih.id ? status : undefined;
  const total = ringkasan?.total ?? 0;
  const tersisa = ringkasan?.tersisa ?? 0;
  const dibuang = ringkasan?.dibuang ?? { kosong: 0, tanpaHuruf: 0, kata: 0, pilihan: 0, duplikat: 0 };
  const singkatan = ringkasan?.singkatan ?? [];
  // selama masih memuat, file belum berisi semua data
  const belumSiap = !muatan?.selesai || menyiapkan;

  // Preprocessing terbuka setelah tombol diklik; kalau data atau aturan berubah, harus dijalankan lagi.
  const kunci = JSON.stringify([dipilih.id, dipilih.versi, aturan.hapusKosong, aturan.hapusTanpaHuruf, aturan.hapusDuplikat, aturan.kataDibuang, aturan.pilihanDibuang]);
  const sudahBersih = dijalankan === kunci;

  const kunciProses = JSON.stringify([kunci, aturan.kamus, aturan.stopword, aturan.emoji, aturan.stemming]);
  const sudahProses = profil?.kunci === kunciProses;
  const memproses = diminta === kunciProses && !sudahProses && !galat;

  function jalankanProses() {
    setDiminta(kunciProses);
    localStorage.setItem(KUNCI_SELESAI, kunciProses);
    kirim({ tipe: "proses", kunci: kunciProses });
  }

  // Setelah halaman dimuat ulang, hasil yang pernah selesai dibuat lagi tanpa harus diklik.
  const bisaPulih = !!muatan?.selesai && total === muatan.jumlah && total > 0 && !menghitung;
  useEffect(() => {
    if (!bisaPulih || localStorage.getItem(KUNCI_BERSIH) !== kunci) return;
    Promise.resolve().then(() => {
      setDijalankan(kunci);
      pekerja.current?.postMessage({ tipe: "halamanBersih", nomor: 0 } satisfies Perintah);
      if (localStorage.getItem(KUNCI_SELESAI) !== kunciProses) return;
      setDiminta(kunciProses);
      pekerja.current?.postMessage({ tipe: "proses", kunci: kunciProses } satisfies Perintah);
    });
  }, [bisaPulih, kunci, kunciProses]);

  // Ringkasan dan halaman pertama disimpan, supaya langsung tampil saat halaman dibuka lagi.
  useEffect(() => {
    if (!profil || profil.kunci !== kunciProses || halaman?.nomor !== 0) return;
    try {
      localStorage.setItem(KUNCI_HASIL, JSON.stringify({ kunci: kunciProses, profil: profil.profil, baris: halaman.baris } satisfies Simpanan));
    } catch {} // penyimpanan penuh: hasil dibuat ulang saja
  }, [profil, halaman, kunciProses]);
  // dipakai selama data lengkap belum selesai dimuat ulang; gugur kalau data atau aturan berubah
  const sementara = !sudahProses && simpanan?.kunci === kunciProses ? simpanan : undefined;

  const langkah = [
    { nama: "Data mentah", jumlah: diDatabase },
    { nama: "Cleansing", jumlah: tersisa },
    { nama: "Preprocessing", jumlah: sudahBersih ? tersisa : 0 },
  ];

  function isiEmoji(emoji: string, arti: string) {
    setAsalEmoji(emoji);
    setArtiEmoji(arti);
    isianArti.current?.focus();
  }

  function tambahEmoji(e: React.FormEvent) {
    e.preventDefault();
    const emoji = asalEmoji.match(/\p{Extended_Pictographic}/u)?.[0];
    const arti = artiEmoji.trim().toLowerCase();
    if (!emoji || !arti) return;
    ubah({ emoji: [[emoji, arti], ...aturan.emoji.filter(([x]) => x !== emoji)] });
    setAsalEmoji("");
    setArtiEmoji("");
  }

  function tambahKamus(e: React.FormEvent) {
    e.preventDefault();
    const a = asalKamus.trim().toLowerCase();
    const b = bakuKamus.trim().toLowerCase();
    if (!a || !b) return;
    // kata yang sudah ada diperbarui
    ubah({ kamus: [[a, b], ...aturan.kamus.filter(([x]) => x !== a)] });
    setAsalKamus("");
    setBakuKamus("");
  }

  return (
    <>
      <ol className="grid gap-3 sm:grid-cols-3">
        {langkah.map((l, i) => (
          <li key={l.nama} className={`rounded-xl border p-3 ${(i === 0 ? diDatabase : total) ? "border-neutral-800 bg-white" : "border-neutral-200 bg-white text-neutral-400"}`}>
            <a href={total || i === 0 ? `#langkah-${i + 1}` : undefined} className="block">
              <span className="text-xs">Langkah {i + 1}</span>
              <span className="block font-medium">{l.nama}</span>
              <span className="text-xs">{i === 0 ? (diDatabase ? `${angka(diDatabase)} baris di database` : "Belum ada data") : total && l.jumlah ? `${angka(l.jumlah)} baris` : total ? "Jalankan cleansing dulu" : "Muat data dulu"}</span>
            </a>
          </li>
        ))}
      </ol>

      <div id="langkah-1">
        <Impor onPilih={onPilih} onTotal={setDiDatabase} />
      </div>

      {dipilih.id && (
        <div role="status" className={`${kotak} space-y-2 text-sm`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              {!muatan?.selesai && !galat && <LoaderCircle className="size-4 animate-spin" />}
              {muatan?.selesai
                ? `Semua ${angka(muatan.jumlah)} baris siap.`
                : `Memuat di latar belakang: ${angka(muatan?.jumlah ?? 0)} dari ${angka(dipilih.versi)} baris. Angka di bawah masih sementara.`}
            </span>
            <button type="button" className={`${kecil} disabled:cursor-default disabled:opacity-40`} disabled={belumSiap} onClick={() => unduh("mentah")}>{menyiapkan && diunduh === "mentah" ? "Menyiapkan file..." : "Unduh data mentah"}</button>
          </div>
          {!muatan?.selesai && <progress value={muatan?.jumlah ?? 0} max={dipilih.versi || 1} className="h-2 w-full accent-green-600" />}
          {menyiapkan && <Kerangka teks="Menyiapkan file CSV..." baris={1} />}
          {galat && <p className="text-red-600">{galat}</p>}
        </div>
      )}

      {dipilih.id && !total && !galat && (
        <div className={kotak}>
          <Kerangka teks="Menyiapkan cleansing..." baris={5} />
        </div>
      )}

      {total > 0 && (
        <>
          <section id="langkah-2" className={`${kotak} space-y-4`}>
            <h2 className="font-medium">2. Cleansing</h2>


            <div className="grid gap-5 lg:grid-cols-2">
              <div className="space-y-2 text-sm">
                {(
                  [
                    ["hapusKosong", "Buang teks kosong", dibuang.kosong],
                    ["hapusTanpaHuruf", "Buang teks hanya angka atau tanda baca", dibuang.tanpaHuruf],
                    ["hapusDuplikat", "Buang teks duplikat", dibuang.duplikat],
                  ] as const
                ).map(([kunci, nama, n]) => (
                  <label key={kunci} className="flex items-center gap-2">
                    <input type="checkbox" checked={aturan[kunci]} onChange={(e) => ubah({ [kunci]: e.target.checked })} />
                    {nama}
                    <span className="ml-auto text-neutral-500">−{angka(n)}</span>
                  </label>
                ))}
              </div>
              <div>
                <DaftarKata judul={`Buang baris yang memuat kata (−${angka(dibuang.kata + dibuang.pilihan)})`} kata={aturan.kataDibuang} onUbah={(kataDibuang) => ubah({ kataDibuang })} />
                {!!ringkasan?.pertimbangan.length && (
                  <p className="mt-2 text-xs leading-6 text-neutral-500">
                    Saran, klik kalau mau ikut dibuang (hanya ulasan yang isinya persis itu):{" "}
                    {ringkasan.pertimbangan.slice(0, 12).map(([k, n]) => {
                      const buang = aturan.pilihanDibuang.includes(k);
                      return (
                        <button
                          key={k}
                          type="button"
                          aria-pressed={buang}
                          className={`mr-3 cursor-pointer underline underline-offset-4 hover:text-neutral-900 ${buang ? "font-medium text-neutral-900 line-through decoration-solid" : "decoration-neutral-300"}`}
                          onClick={() => ubah({ pilihanDibuang: buang ? aturan.pilihanDibuang.filter((x) => x !== k) : [...aturan.pilihanDibuang, k] })}
                        >
                          {k} ({angka(n)})
                        </button>
                      );
                    })}
                  </p>
                )}
              </div>
            </div>

            {menghitung && <Kerangka teks="Sedang menghitung ulang..." baris={2} />}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-100 pt-3 text-sm">
              <p>
                <b>{angka(tersisa)}</b> dari {angka(total)} baris tersisa
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={`${utama} disabled:cursor-default disabled:opacity-40`} disabled={!muatan?.selesai || sudahBersih || menghitung} onClick={() => { setDijalankan(kunci); localStorage.setItem(KUNCI_BERSIH, kunci); kirim({ tipe: "halamanBersih", nomor: 0 }); }}>
                  {sudahBersih ? "Cleansing selesai" : "Jalankan cleansing"}
                </button>
                <button type="button" className="cursor-pointer rounded-lg border border-neutral-300 px-4 py-2 text-sm disabled:cursor-default disabled:opacity-40" disabled={!sudahBersih || belumSiap} onClick={() => unduh("bersih")}>{menyiapkan && diunduh === "bersih" ? "Menyiapkan file..." : "Download CSV bersih"}</button>
              </div>
            </div>

            {sudahBersih && bersih && (
              <TabelBersih baris={bersih.baris} nomor={bersih.nomor} total={tersisa} onHalaman={(nomor) => kirim({ tipe: "halamanBersih", nomor })} />
            )}
          </section>

          {sudahBersih && (
            <section id="langkah-3" className={`${kotak} space-y-4`}>
              <div>
                <h2 className="font-medium">3. Preprocessing</h2>
                <p className="mt-1 text-sm text-neutral-500">Merapikan teks supaya bisa dibaca model: huruf dikecilkan, emoji diberi arti, link dan tanda baca dibuang, singkatan dibakukan, kata umum dihapus, dan imbuhan dipotong menjadi kata dasar.</p>
              </div>

              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={aturan.stemming} onChange={(e) => ubah({ stemming: e.target.checked })} />
                Potong imbuhan jadi kata dasar (stemming Sastrawi), contoh: diperbaiki → baik
              </label>

              <div className="grid gap-5 lg:grid-cols-2">
                <div className="min-w-0">
                  <h3 className="mb-2 text-sm font-medium">Kamus normalisasi ({angka(aturan.kamus.length)})</h3>
                  <form onSubmit={tambahKamus} className="mb-2 flex gap-2">
                    <input value={asalKamus} onChange={(e) => setAsalKamus(e.target.value)} required aria-label="Kata asal" placeholder="Kata asal" className={`${isian} w-0 flex-1`} />
                    <input ref={isianBaku} value={bakuKamus} onChange={(e) => setBakuKamus(e.target.value)} required aria-label="Kata baku" placeholder="Kata baku" className={`${isian} w-0 flex-1`} />
                    <button className={kecil}>Simpan</button>
                  </form>
                  <ul className="grid h-48 content-start gap-x-5 overflow-y-auto rounded-lg border border-neutral-200 px-3 py-1 text-sm sm:grid-cols-2">
                    {aturan.kamus.map(([a, b]) => (
                      <li key={a} className="flex items-center gap-1 border-b border-neutral-100">
                        <button type="button" title="Ubah" className="min-w-0 flex-1 cursor-pointer truncate py-1.5 text-left hover:underline" onClick={() => { setAsalKamus(a); setBakuKamus(b); isianBaku.current?.focus(); }}>
                          {a} <span className="text-neutral-400">→</span> {b}
                        </button>
                        <button type="button" aria-label={`Hapus ${a}`} title="Hapus" className="cursor-pointer rounded px-1.5 text-neutral-400 hover:bg-red-50 hover:text-red-600" onClick={() => ubah({ kamus: aturan.kamus.filter(([x]) => x !== a) })}>×</button>
                      </li>
                    ))}
                  </ul>
                  {singkatan.length > 0 && (
                    <p className="mt-2 text-xs leading-6 text-neutral-500">
                      Saran singkatan yang belum ada di kamus, klik lalu isi kata bakunya:{" "}
                      {singkatan.map(([k, n]) => (
                        <button key={k} type="button" className="mr-3 cursor-pointer underline decoration-neutral-300 underline-offset-4 hover:text-neutral-900" onClick={() => { setAsalKamus(k); setBakuKamus(""); isianBaku.current?.focus(); }}>
                          {k} ({angka(n)})
                        </button>
                      ))}
                    </p>
                  )}
                </div>
                <div className="min-w-0">
                  <DaftarKata judul={`Stopword (${angka(aturan.stopword.length)})`} kata={aturan.stopword} onUbah={(s) => ubah({ stopword: s })} kelas="h-48 rounded-lg border border-neutral-200 p-3" />
                </div>
              </div>

              <div>
                <h3 className="text-sm font-medium">Arti emoji ({angka(aturan.emoji.length)})</h3>
                <p className="mt-1 mb-2 text-sm text-neutral-500">Semua emoji tetap ada di hasil. Yang punya arti diikuti kata artinya.</p>
                <form onSubmit={tambahEmoji} className="mb-2 flex max-w-xl gap-2">
                  <input value={asalEmoji} onChange={(e) => setAsalEmoji(e.target.value)} required aria-label="Emoji" placeholder="Emoji" className={`${isian} w-24`} />
                  <input ref={isianArti} value={artiEmoji} onChange={(e) => setArtiEmoji(e.target.value)} required aria-label="Arti emoji" placeholder="Artinya" className={`${isian} w-0 flex-1`} />
                  <button className={kecil}>Simpan</button>
                </form>
                {!!ringkasan?.emojiBaru.length && (
                  <div className="mb-2 flex flex-wrap items-center gap-1.5 text-xs text-neutral-500">
                    <span className="mr-1">Emoji di datamu yang belum punya arti, klik untuk mengisinya:</span>
                    {ringkasan.emojiBaru.map(([e, n]) => (
                      <button key={e} type="button" className={`${kecil} border-dashed hover:bg-neutral-50`} onClick={() => isiEmoji(e, "")}>
                        <span className="text-sm">{e}</span> {angka(n)}
                      </button>
                    ))}
                  </div>
                )}
                <ul className="grid max-h-48 content-start gap-x-5 overflow-y-auto rounded-lg border border-neutral-200 px-3 py-1 text-sm sm:grid-cols-3 xl:grid-cols-6">
                  {aturan.emoji.map(([e, k]) => (
                    <li key={e} className="flex items-center gap-1 border-b border-neutral-100">
                      <button type="button" title="Ubah arti" className="min-w-0 flex-1 cursor-pointer truncate py-1.5 text-left hover:underline" onClick={() => isiEmoji(e, k)}>
                        {e} <span className="text-neutral-400">→</span> {k}
                      </button>
                      <button type="button" aria-label={`Hapus ${e}`} title="Hapus" className="cursor-pointer rounded px-1.5 text-neutral-400 hover:bg-red-50 hover:text-red-600" onClick={() => ubah({ emoji: aturan.emoji.filter(([x]) => x !== e) })}>×</button>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h3 className="text-sm font-medium">Contoh perubahan</h3>
                  <button type="button" className={kecil} disabled={menghitung} onClick={() => { setMenghitung(true); kirim({ tipe: "contoh" }); }}>Ganti contoh</button>
                </div>
                {menghitung ? <Kerangka teks="Sedang memperbarui contoh..." baris={6} /> : <TabelBanding baris={ringkasan?.contoh ?? []} emoji={aturan.emoji} />}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-100 pt-3 text-sm">
                <p>
                  {memproses ? "Memproses semua baris..." : <><b>{angka(tersisa)}</b> baris {sudahProses ? "sudah" : "siap"} diproses</>}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={`${utama} disabled:cursor-default disabled:opacity-40`} disabled={belumSiap || menghitung || memproses || sudahProses} onClick={jalankanProses}>
                    {sudahProses ? "Preprocessing selesai" : "Jalankan preprocessing"}
                  </button>
                  <button type="button" className="cursor-pointer rounded-lg border border-neutral-300 px-4 py-2 text-sm disabled:cursor-default disabled:opacity-40" disabled={!sudahProses || belumSiap} onClick={() => unduh("praproses")}>
                    {menyiapkan && diunduh === "praproses" ? "Menyiapkan file..." : "Download CSV preprocessing"}
                  </button>
                </div>
              </div>
            </section>
          )}

          {sudahBersih && memproses && !sementara && (
            <section ref={gulir} className={kotak}>
              <Kerangka teks={`Sedang memproses ${angka(tersisa)} baris. Tunggu sampai tabel hasil muncul.`} baris={9} />
            </section>
          )}

          {sudahBersih && sudahProses && profil && (
            <section ref={gulir} className={`${kotak} space-y-4`}>
              <div>
                <h2 className="font-medium">Data hasil preprocessing</h2>
                <p className="mt-1 text-sm text-neutral-500">Data sudah dibersihkan dan diproses. Arahkan kursor ke emoji untuk melihat artinya, tekan untuk menggantinya dengan kata.</p>
              </div>
              <HasilPraproses profil={profil.profil} halaman={halaman} emoji={aturan.emoji} onHalaman={(nomor) => kirim({ tipe: "halaman", nomor })} />
            </section>
          )}
        </>
      )}

      {sementara && (
        <section className={`${kotak} space-y-4`}>
          <div>
            <h2 className="font-medium">Data hasil preprocessing</h2>
            <p className="mt-1 flex items-center gap-2 text-sm text-neutral-500">
              <LoaderCircle className="size-4 animate-spin" />
              Menampilkan hasil terakhir. Data lengkap sedang dimuat ulang, pindah halaman bisa setelah selesai.
            </p>
          </div>
          <HasilPraproses profil={sementara.profil} halaman={{ nomor: 0, baris: sementara.baris }} emoji={aturan.emoji} />
        </section>
      )}
    </>
  );
}
