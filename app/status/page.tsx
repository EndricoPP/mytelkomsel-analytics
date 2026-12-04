import { connection } from "next/server";
import { Suspense } from "react";

async function SupabaseStatus() {
  // Cek dilakukan saat ada request, bukan saat build.
  await connection();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return <p>Environment variable Supabase belum diisi.</p>;

  let message: string;
  try {
    const res = await fetch(new URL("/auth/v1/settings", url), {
      headers: { apikey: key },
    });
    message = res.ok
      ? "Tersambung ke Supabase."
      : `Gagal tersambung (HTTP ${res.status}).`;
  } catch {
    message = "Gagal tersambung: server Supabase tidak bisa dihubungi.";
  }

  return <p>{message}</p>;
}

export default function StatusPage() {
  return (
    <main className="p-8">
      <Suspense fallback={<p>Memeriksa koneksi...</p>}>
        <SupabaseStatus />
      </Suspense>
    </main>
  );
}
