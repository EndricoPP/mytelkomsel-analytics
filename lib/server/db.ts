import { createClient } from "@supabase/supabase-js";

// Penulisan database hanya aktif di komputer sendiri: butuh secret key, dan tidak pernah di Vercel.
export function db() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const kunci = process.env.SUPABASE_SECRET_KEY;
  if (process.env.VERCEL || !url || !kunci) return null;
  return createClient(url, kunci, { auth: { persistSession: false, autoRefreshToken: false } });
}

// Untuk pengunjung (termasuk Vercel): kunci publik, database hanya mengizinkan membaca.
export function dbPublik() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const kunci = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !kunci) return null;
  return createClient(url, kunci, { auth: { persistSession: false, autoRefreshToken: false } });
}
