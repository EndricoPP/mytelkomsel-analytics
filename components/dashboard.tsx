import { Database, MessageSquareWarning, Sparkles, TriangleAlert } from "lucide-react";
import { angka } from "@/components/ui";
import { labelSaran, rating, ringkasan } from "@/lib/data";

const kotak = "flex min-w-0 flex-col rounded-xl border border-neutral-200 bg-white p-4 shadow-sm";
const des = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 1 });
const warna = ["#dc2626", "#f97316", "#f59e0b", "#84cc16", "#16a34a"];
const kategori = ["Performa", "Pembelian", "Akun", "Pembayaran", "Informasi"];
const singkatan = ["Perf", "Beli", "Akun", "Bayar", "Info"];

function Panel({ judul, ket, lebar, children }: { judul: string; ket: string; lebar: string; children: React.ReactNode }) {
  return (
    <section className={`${kotak} ${lebar}`}>
      <h2 className="text-sm font-semibold">{judul}</h2>
      <p className="mb-3 text-xs text-neutral-500">{ket}</p>
      <div className="flex flex-1 flex-col justify-center">{children}</div>
    </section>
  );
}

function Batang({ data }: { data: { label: string; nilai: number; persen: number; warna: string }[] }) {
  const maks = Math.max(...data.map((d) => d.nilai));
  return (
    <ul className="space-y-2.5 text-xs">
      {data.map((d) => (
        <li key={d.label} title={`${angka(d.nilai)} ulasan`}>
          <div className="mb-1 flex justify-between gap-2">
            <span>{d.label}</span>
            <span className="tabular-nums text-neutral-500">
              {angka(d.nilai)} · <b className="text-neutral-800">{des(d.persen)}%</b>
            </span>
          </div>
          <div className="h-2 rounded-full bg-neutral-100">
            <div className="h-full rounded-full" style={{ width: `${(d.nilai / maks) * 100}%`, background: d.warna }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Dashboard() {
  const keluhan = labelSaran.filter((l) => l.label !== "Perlu dicek").sort((a, b) => b.nilai - a.nilai);
  const terkategori = keluhan.reduce((s, k) => s + k.nilai, 0);
  const tidakPuas = (rating.slice(0, 3).reduce((s, r) => s + r.mentah, 0) / ringkasan.mentah) * 100;
  const dari = (n: number) => (n / ringkasan.mentah) * 100;

  const kpi = [
    { label: "Ulasan Terkumpul", nilai: angka(ringkasan.mentah), ket: `dari ${ringkasan.totalPlayStore} di Play Store`, Ikon: Database },
    { label: "Data Bersih", nilai: angka(ringkasan.bersih), ket: `${des(dari(ringkasan.bersih))}% dari terkumpul`, Ikon: Sparkles },
    { label: "Kandidat Keluhan", nilai: angka(ringkasan.kandidatKeluhan), ket: "rating 1–3, minimal 4 kata", Ikon: MessageSquareWarning },
    { label: "Keluhan Teratas", nilai: `${des((keluhan[0].nilai / terkategori) * 100)}%`, ket: keluhan[0].label, Ikon: TriangleAlert },
  ];

  return (
    <>
      <h1 className="text-xl font-semibold">Dashboard</h1>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {kpi.map(({ label, nilai, ket, Ikon }) => (
          <section key={label} className={`${kotak} !flex-row items-center justify-between gap-2`}>
            <div>
              <p className="text-xs text-neutral-500">{label}</p>
              <p className="text-2xl font-semibold tabular-nums">{nilai}</p>
              <p className="text-xs text-neutral-500">{ket}</p>
            </div>
            <span className="hidden size-10 shrink-0 place-items-center rounded-lg bg-neutral-800 text-white sm:grid">
              <Ikon className="size-4" />
            </span>
          </section>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-12">
        <Panel judul="Jenis Keluhan" ket={`Sementara: saran kata kunci, baru ${des((terkategori / ringkasan.kandidatKeluhan) * 100)}% keluhan terkategori`} lebar="xl:col-span-5">
          <Batang data={keluhan.map((k, i) => ({ label: k.label, nilai: k.nilai, persen: (k.nilai / terkategori) * 100, warna: i === 0 ? "#dc2626" : "#a3a3a3" }))} />
        </Panel>
        <Panel judul="Distribusi Rating" ket="Seluruh ulasan terkumpul" lebar="xl:col-span-4">
          <Batang data={rating.map((r, i) => ({ label: r.label, nilai: r.mentah, persen: dari(r.mentah), warna: warna[i] }))} />
        </Panel>
        <Panel judul="Kepuasan" ket="Rating 1–3 dianggap tidak puas" lebar="xl:col-span-3">
          <div className="mx-auto grid size-36 place-items-center rounded-full" style={{ background: `conic-gradient(#dc2626 0 ${tidakPuas}%, #16a34a 0)` }}>
            <div className="grid size-24 place-items-center rounded-full bg-white text-center">
              <p>
                <b className="block text-2xl">{des(tidakPuas)}%</b>
                <span className="text-xs text-neutral-500">tidak puas</span>
              </p>
            </div>
          </div>
          <p className="mt-3 text-center text-xs text-neutral-500">
            <span className="text-red-600">●</span> Tidak puas <span className="ml-2 text-green-600">●</span> Puas {des(100 - tidakPuas)}%
          </p>
        </Panel>

        <Panel judul="Penyaringan Data" ket="Dibanding data terkumpul" lebar="xl:col-span-4">
          <Batang
            data={[
              { label: "Terkumpul", nilai: ringkasan.mentah, persen: 100, warna: "#262626" },
              { label: "Bersih", nilai: ringkasan.bersih, persen: dari(ringkasan.bersih), warna: "#525252" },
              { label: "Kandidat keluhan", nilai: ringkasan.kandidatKeluhan, persen: dari(ringkasan.kandidatKeluhan), warna: "#a3a3a3" },
            ]}
          />
        </Panel>
        <Panel judul="SVM vs Random Forest" ket="Belum ada hasil pengujian" lebar="xl:col-span-4">
          <table className="w-full text-left text-xs">
            <thead className="text-neutral-400">
              <tr>{["Metrik", "SVM", "Random Forest"].map((k) => <th key={k} className="py-1.5 font-medium">{k}</th>)}</tr>
            </thead>
            <tbody>
              {["Accuracy", "Precision", "Recall", "Macro-F1"].map((m) => (
                <tr key={m} className="border-t border-neutral-100">
                  <td className="py-2">{m}</td>
                  <td className="text-neutral-400">–</td>
                  <td className="text-neutral-400">–</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
        <Panel judul="Confusion Matrix" ket="Baris: aktual, kolom: prediksi" lebar="xl:col-span-4">
          <table className="w-full table-fixed text-center text-xs">
            <thead className="text-neutral-500">
              <tr><th />{singkatan.map((k) => <th key={k} className="font-medium">{k}</th>)}</tr>
            </thead>
            <tbody>
              {kategori.map((baris, i) => (
                <tr key={baris}>
                  <th className="text-left font-medium text-neutral-500">{singkatan[i]}</th>
                  {kategori.map((kolom) => <td key={kolom} className="border-2 border-white bg-neutral-100 py-1.5 text-neutral-400">–</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      </div>
    </>
  );
}
