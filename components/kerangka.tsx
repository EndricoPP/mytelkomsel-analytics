import { LoaderCircle } from "lucide-react";

// Penanda bahwa data sedang dikerjakan: keterangan dan baris bayangan.
export function Kerangka({ teks, baris = 3 }: { teks: string; baris?: number }) {
  return (
    <div role="status" className="space-y-3 text-sm">
      <p className="flex items-center gap-2 text-neutral-500">
        <LoaderCircle className="size-4 animate-spin" />
        {teks}
      </p>
      <div aria-hidden className="animate-pulse space-y-2">
        {Array.from({ length: baris }, (_, i) => (
          <div key={i} className={`h-4 rounded bg-neutral-200 ${i % 3 === 2 ? "w-2/3" : "w-full"}`} />
        ))}
      </div>
    </div>
  );
}
