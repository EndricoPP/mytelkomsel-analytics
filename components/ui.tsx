export const angka = (n: number) => n.toLocaleString("id-ID");

export function Judul({ judul, ket }: { judul: string; ket: string }) {
  return (
    <header>
      <h1 className="text-xl font-semibold">{judul}</h1>
      <p className="text-sm text-neutral-500">{ket}</p>
    </header>
  );
}

export function Kartu({ judul, children }: { judul: string; children: React.ReactNode }) {
  return (
    <section className="h-full rounded-xl border border-neutral-200 bg-white shadow-sm p-5">
      <h2 className="mb-3 font-medium">{judul}</h2>
      {children}
    </section>
  );
}

export function Statistik({ item }: { item: [string, string][] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {item.map(([label, nilai]) => (
        <div key={label} className="rounded-xl border border-neutral-200 bg-white shadow-sm p-4">
          <dt className="text-sm text-zinc-500">{label}</dt>
          <dd className="mt-1 text-2xl font-semibold">{nilai}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Batang({ data }: { data: { label: string; nilai: number }[] }) {
  const maks = Math.max(...data.map((d) => d.nilai));
  return (
    <ul className="space-y-2 text-sm">
      {data.map((d) => (
        <li key={d.label} className="grid grid-cols-[9rem_1fr_5rem] items-center gap-3">
          <span>{d.label}</span>
          <span className="h-3">
            <span className="block h-full rounded bg-green-600" style={{ width: `${(d.nilai / maks) * 100}%` }} />
          </span>
          <span className="text-right tabular-nums">{angka(d.nilai)}</span>
        </li>
      ))}
    </ul>
  );
}

export function Tabel({ kepala, baris }: { kepala: string[]; baris: string[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr>{kepala.map((k) => <th key={k} className="py-2 pr-4 font-medium text-zinc-500">{k}</th>)}</tr>
        </thead>
        <tbody>
          {baris.map((b, i) => (
            <tr key={i} className="border-t border-zinc-500/20">
              {b.map((sel, j) => <td key={j} className="py-2 pr-4 align-top">{sel}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
