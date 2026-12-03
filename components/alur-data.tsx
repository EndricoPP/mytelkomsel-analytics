"use client";

import { useEffect, useMemo, useState } from "react";
import { Impor, unduh } from "@/components/impor";
import { ATURAN_AWAL, cleansing, praproses, saranSingkatan, tebakKolom, type Aturan, type Baris } from "@/lib/bersihkan";

const KUNCI = "aturan-cleansing";
const kotak = "rounded-xl border border-neutral-200 bg-white p-5 shadow-sm";
const utama = "cursor-pointer rounded-lg bg-neutral-800 px-4 py-2 text-sm text-white";
const kecil = "cursor-pointer rounded-md border border-neutral-300 px-2.5 py-1 text-xs";
const isian = "rounded-md border border-neutral-300 px-2 py-1.5 text-sm";
const angka = (n: number) => n.toLocaleString("id-ID");

// Daftar kata yang bisa ditambah dan dihapus.
function DaftarKata({ judul, kata, onUbah }: { judul: string; kata: string[]; onUbah: (kata: string[]) => void }) {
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
      <ul className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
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
  const [data, setData] = useState<Baris[]>([]);
  const [aturan, setAturan] = useState<Aturan>(ATURAN_AWAL);
  const [asalKamus, setAsalKamus] = useState("");
  const [diDatabase, setDiDatabase] = useState(0);
  const [bakuKamus, setBakuKamus] = useState("");

  useEffect(() => {
    Promise.resolve()
      .then(() => {
        const isi = localStorage.getItem(KUNCI);
        if (isi) setAturan({ ...ATURAN_AWAL, ...JSON.parse(isi) });
      })
      .catch(() => {});
  }, []);

  function ubah(sebagian: Partial<Aturan>) {
    const baru = { ...aturan, ...sebagian };
    setAturan(baru);
    localStorage.setItem(KUNCI, JSON.stringify(baru));
  }

  const kolom = Object.keys(data[0] ?? {});
  const kolomTeks = kolom.includes(aturan.kolom) ? aturan.kolom : tebakKolom(data);
  const { hasil, dibuang } = useMemo(() => cleansing(data, { ...aturan, kolom: kolomTeks }), [data, aturan, kolomTeks]);
  // Saran dihitung dari data tanpa aturan, supaya terlihat juga yang belum diaktifkan.
  const temuan = useMemo(
    () => cleansing(data, { ...ATURAN_AWAL, kolom: kolomTeks, minKata: 4 }).dibuang,
    [data, kolomTeks],
  );
  const singkatan = useMemo(() => saranSingkatan(hasil, { ...aturan, kolom: kolomTeks }), [hasil, aturan, kolomTeks]);
  const kamus = useMemo(() => new Map(aturan.kamus), [aturan.kamus]);
  const stopword = useMemo(() => new Set(aturan.stopword), [aturan.stopword]);
  const proses = (b: Baris) => praproses(String(b[kolomTeks] ?? ""), kamus, stopword);

  const saran = [
    { ada: !aturan.hapusKosong && temuan.kosong, teks: `${angka(temuan.kosong)} baris teksnya kosong`, terapkan: { hapusKosong: true } },
    { ada: !aturan.hapusTanpaHuruf && temuan.tanpaHuruf, teks: `${angka(temuan.tanpaHuruf)} baris tanpa huruf (hanya angka atau emoji)`, terapkan: { hapusTanpaHuruf: true } },
    { ada: !aturan.hapusDuplikat && temuan.duplikat, teks: `${angka(temuan.duplikat)} baris teksnya duplikat`, terapkan: { hapusDuplikat: true } },
    { ada: aturan.minKata < 4 && temuan.pendek, teks: `${angka(temuan.pendek)} baris kurang dari 4 kata, informasinya minim`, terapkan: { minKata: 4 } },
  ].filter((s) => s.ada);

  const langkah = [
    { nama: "Data mentah", jumlah: diDatabase },
    { nama: "Cleansing", jumlah: hasil.length },
    { nama: "Preprocessing", jumlah: hasil.length },
  ];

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
          <li key={l.nama} className={`rounded-xl border p-3 ${(i === 0 ? diDatabase : data.length) ? "border-neutral-800 bg-white" : "border-neutral-200 bg-white text-neutral-400"}`}>
            <a href={data.length || i === 0 ? `#langkah-${i + 1}` : undefined} className="block">
              <span className="text-xs">Langkah {i + 1}</span>
              <span className="block font-medium">{l.nama}</span>
              <span className="text-xs">{i === 0 ? (diDatabase ? `±${angka(diDatabase)} baris di database` : "Belum ada data") : data.length ? `${angka(l.jumlah)} baris` : "Muat data dulu"}</span>
            </a>
          </li>
        ))}
      </ol>

      <div id="langkah-1">
        <Impor onData={setData} onTotal={setDiDatabase} />
      </div>

      {data.length > 0 && (
        <>
          <section id="langkah-2" className={`${kotak} space-y-4`}>
            <h2 className="font-medium">2. Cleansing</h2>

            {saran.length > 0 && (
              <ul className="space-y-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                {saran.map((s) => (
                  <li key={s.teks} className="flex flex-wrap items-center justify-between gap-2">
                    <span>Saran: {s.teks}.</span>
                    <button type="button" className={`${kecil} bg-white`} onClick={() => ubah(s.terapkan)}>Terapkan</button>
                  </li>
                ))}
              </ul>
            )}

            <div className="grid gap-5 lg:grid-cols-2">
              <div className="space-y-2 text-sm">
                <label className="flex items-center gap-2">
                  Kolom teks
                  <select value={kolomTeks} onChange={(e) => ubah({ kolom: e.target.value })} className={isian}>
                    {kolom.map((k) => <option key={k}>{k}</option>)}
                  </select>
                </label>
                {(
                  [
                    ["hapusKosong", "Buang teks kosong", dibuang.kosong],
                    ["hapusTanpaHuruf", "Buang teks tanpa huruf", dibuang.tanpaHuruf],
                    ["hapusDuplikat", "Buang teks duplikat", dibuang.duplikat],
                  ] as const
                ).map(([kunci, nama, n]) => (
                  <label key={kunci} className="flex items-center gap-2">
                    <input type="checkbox" checked={aturan[kunci]} onChange={(e) => ubah({ [kunci]: e.target.checked })} />
                    {nama}
                    <span className="ml-auto text-neutral-500">−{angka(n)}</span>
                  </label>
                ))}
                <label className="flex items-center gap-2">
                  Minimal kata
                  <input type="number" min={1} value={aturan.minKata} onChange={(e) => ubah({ minKata: Math.max(1, Number(e.target.value) || 1) })} className={`${isian} w-20`} />
                  <span className="ml-auto text-neutral-500">−{angka(dibuang.pendek)}</span>
                </label>
              </div>
              <DaftarKata judul={`Buang baris yang memuat kata (−${angka(dibuang.kata)})`} kata={aturan.kataDibuang} onUbah={(kataDibuang) => ubah({ kataDibuang })} />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-100 pt-3 text-sm">
              <p>
                <b>{angka(hasil.length)}</b> dari {angka(data.length)} baris tersisa
              </p>
              <button type="button" className={utama} onClick={() => unduh(hasil, "data_bersih.csv")}>Unduh data bersih</button>
            </div>
          </section>

          <section id="langkah-3" className={`${kotak} space-y-4`}>
            <h2 className="font-medium">3. Preprocessing</h2>
            <p className="text-sm text-neutral-500">Case folding, hapus URL dan simbol, normalisasi, tokenisasi, lalu stopword. Stemming Sastrawi tetap dijalankan di Colab.</p>

            <div className="grid gap-5 lg:grid-cols-2">
              <div>
                <h3 className="mb-2 text-sm font-medium">Kamus normalisasi</h3>
                <form onSubmit={tambahKamus} className="mb-2 flex gap-2">
                  <input value={asalKamus} onChange={(e) => setAsalKamus(e.target.value)} required aria-label="Kata asal" placeholder="Kata asal" className={`${isian} min-w-0 flex-1`} />
                  <input value={bakuKamus} onChange={(e) => setBakuKamus(e.target.value)} required aria-label="Kata baku" placeholder="Kata baku" className={`${isian} min-w-0 flex-1`} />
                  <button className={kecil}>Simpan</button>
                </form>
                <ul className="max-h-32 overflow-y-auto text-sm">
                  {aturan.kamus.map(([a, b]) => (
                    <li key={a} className="flex items-center gap-2 border-t border-neutral-100 py-1">
                      <span className="flex-1">{a} → {b}</span>
                      <button type="button" className={kecil} onClick={() => { setAsalKamus(a); setBakuKamus(b); }}>Ubah</button>
                      <button type="button" className={`${kecil} text-red-600`} onClick={() => ubah({ kamus: aturan.kamus.filter(([x]) => x !== a) })}>Hapus</button>
                    </li>
                  ))}
                </ul>
              </div>
              <DaftarKata judul="Stopword" kata={aturan.stopword} onUbah={(s) => ubah({ stopword: s })} />
            </div>

            {singkatan.length > 0 && (
              <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                <p className="mb-2">Saran: singkatan yang belum ada di kamus. Klik, lalu isi kata bakunya.</p>
                <div className="flex flex-wrap gap-1.5">
                  {singkatan.map(([k, n]) => (
                    <button key={k} type="button" className={`${kecil} bg-white`} onClick={() => setAsalKamus(k)}>
                      {k} ({angka(n)})
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-neutral-500">
                  <tr><th className="w-1/2 py-2 pr-4 font-medium">Sebelum</th><th className="py-2 font-medium">Sesudah</th></tr>
                </thead>
                <tbody>
                  {hasil.slice(0, 5).map((b, i) => (
                    <tr key={i} className="border-t border-neutral-100">
                      <td className="py-2 pr-4 align-top break-words">{String(b[kolomTeks] ?? "")}</td>
                      <td className="py-2 align-top break-words">{proses(b)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button type="button" className={utama} onClick={() => unduh(hasil.map((b) => ({ ...b, teks_praproses: proses(b) })), "data_preprocessed.csv")}>
              Unduh hasil preprocessing
            </button>
          </section>
        </>
      )}
    </>
  );
}
