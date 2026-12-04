import { createClient } from "@supabase/supabase-js";

// Penulisan database butuh secret key. Hanya dibaca server, jangan pernah diberi awalan NEXT_PUBLIC_.
export function db() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const kunci = process.env.SUPABASE_SECRET_KEY;
  if (!url || !kunci) return null;
  return createClient(url, kunci, { auth: { persistSession: false, autoRefreshToken: false } });
}

// Untuk pengunjung (termasuk Vercel): kunci publik, database hanya mengizinkan membaca.
export function dbPublik() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const kunci = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !kunci) return null;
  return createClient(url, kunci, { auth: { persistSession: false, autoRefreshToken: false } });
}
