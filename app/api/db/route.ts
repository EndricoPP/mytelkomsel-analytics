import { createHash } from "node:crypto";
import { connection } from "next/server";
import { db } from "@/lib/server/db";
import { bacaLink, LinkSalah } from "@/lib/server/toko";
import type { Pengambilan } from "@/lib/ulasan";

const PER_HALAMAN = 1000;
const PER_LAYAR = 25;
const KOLOM = "review_id, tanggal_ulasan, rating, ulasan, versi_aplikasi";

const galat = (pesan: string, status = 400) => Response.json({ pesan }, { status });
const gagalDb = (pesan: string) => galat(`Database: ${pesan}`, 500);

async function cariPindahan(supabase: Db, kunci: string) {
  const { data, error } = await supabase.from("pengambilan").select("link").like("link", "browser:%");
  if (error) throw new Error(error.message);
  return data.map((d) => String(d.link)).find((link) => {
    try {
      return bacaLink(link.slice("browser:".length)).kunci === kunci;
    } catch {
      return false;
    }
  });
}

// Tolak permintaan yang datang dari situs lain ke server lokal.
function asalSah(request: Request) {
  const asal = request.headers.get("origin");
  const json = request.headers.get("content-type")?.startsWith("application/json");
  return Boolean(json && asal && new URL(asal).host === request.headers.get("host"));
}

type Db = NonNullable<ReturnType<typeof db>>;

// Rapikan baris dari file. ID dibuat dari isinya kalau tidak ada, supaya import ulang tidak dobel.
function rapikan(b: Record<string, unknown>, id: number) {
  const teks = (v: unknown) => String(v ?? "").replaceAll("\u0000", "");
  const tanggal = new Date(teks(b.tanggal_ulasan));
  const rating = Number(b.rating);
  const isi = {
    tanggal_ulasan: Number.isNaN(tanggal.getTime()) ? null : tanggal.toISOString(),
    rating: Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : null,
    ulasan: teks(b.ulasan),
    versi_aplikasi: teks(b.versi_aplikasi),
  };
  const review_id = teks(b.review_id) || createHash("sha256").update(JSON.stringify(isi)).digest("hex");
  return { pengambilan_id: id, review_id, ...isi };
}

async function induk(supabase: Db, link: string, total?: number | null) {
  const { data, error } = await supabase
    .from("pengambilan")
    .upsert({ link, diperbarui: new Date().toISOString(), ...(total ? { total } : {}) }, { onConflict: "link" })
    .select("id, total")
    .single();
  if (error) throw new Error(error.message);
  return data as { id: number; total: number | null };
}

async function hitung(supabase: Db, id: number) {
  const { count, error } = await supabase.from("ulasan").select("*", { count: "estimated", head: true }).eq("pengambilan_id", id);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

// Tanpa ?id: daftar data. Dengan ?id: isi data, 1000 baris setelah review_id "setelah".
export async function GET(request: Request) {
  await connection();
  const supabase = db();
  if (!supabase) return Response.json({ aktif: false });
  // Tolak permintaan lewat nama domain lain (DNS rebinding).
  const host = request.headers.get("host")?.split(":")[0];
  if (host !== "localhost" && host !== "127.0.0.1") return Response.json({ aktif: false });

  const param = new URL(request.url).searchParams;
  const id = Number(param.get("id"));
  // Satu halaman untuk ditampilkan di tabel.
  if (id && param.has("halaman")) {
    const awal = Math.max(0, Math.trunc(Number(param.get("halaman"))) || 0) * PER_LAYAR;
    let query = supabase.from("ulasan").select(KOLOM).eq("pengambilan_id", id);
    const cari = param.get("cari")?.replace(/[%_\\]/g, "\\$&");
    if (cari) query = query.ilike("ulasan", `%${cari}%`);
    // minta satu baris lebih untuk tahu apakah masih ada halaman berikutnya
    const { data, error } = await query
      .order("tanggal_ulasan", { ascending: false })
      .order("review_id")
      .range(awal, awal + PER_LAYAR);
    return error ? gagalDb(error.message) : Response.json({ baris: data.slice(0, PER_LAYAR), adaLagi: data.length > PER_LAYAR });
  }
  if (id) {
    const { data, error } = await supabase
      .from("ulasan")
      .select(KOLOM)
      .eq("pengambilan_id", id)
      .gt("review_id", param.get("setelah") ?? "")
      .order("review_id")
      .limit(PER_HALAMAN);
    return error ? gagalDb(error.message) : Response.json({ baris: data });
  }

  const { data, error } = await supabase.from("pengambilan").select("id, link, token, total").order("diperbarui", { ascending: false });
  if (error) return gagalDb(error.message);
  try {
    const daftar: Pengambilan[] = await Promise.all(data.map(async (p) => ({ ...p, tersimpan: await hitung(supabase, p.id) })));
    return Response.json({ aktif: true, daftar });
  } catch (e) {
    return gagalDb((e as Error).message);
  }
}

// { link, token }: ambil satu potongan dari toko. { berkas, baris }: simpan isi file.
export async function POST(request: Request) {
  const supabase = db();
  if (!supabase || !asalSah(request)) return galat("Penyimpanan database tidak aktif di sini.", 403);
  const body = await request.json().catch(() => null);

  try {
    if (Array.isArray(body?.baris)) {
      const { id } = await induk(supabase, String(body.berkas));
      const { error } = await supabase.from("ulasan").upsert(
        body.baris.slice(0, PER_HALAMAN).map((x: Record<string, unknown>) => rapikan(x, id)),
        { onConflict: "pengambilan_id,review_id", ignoreDuplicates: true },
      );
      return error ? gagalDb(error.message) : Response.json({ id });
    }

    const toko = bacaLink(String(body?.link).replace(/^browser:/, ""));
    const potongan = await toko.ambil(typeof body?.token === "string" ? body.token : null);
    // Data pindahan dari browser untuk aplikasi yang sama dilanjutkan, bukan dibuat baru.
    const pindahan = await cariPindahan(supabase, toko.kunci);
    const { id, total } = await induk(supabase, pindahan ?? toko.kunci, potongan.total);

    const isi = await supabase.from("ulasan").upsert(
      // Data pindahan tidak punya ID toko, jadi dicocokkan lewat ID dari isi.
      potongan.ulasan.map((u) => (pindahan ? rapikan({ ...u, review_id: "" }, id) : { ...u, pengambilan_id: id, tanggal_ulasan: u.tanggal_ulasan || null })),
      { onConflict: "pengambilan_id,review_id", ignoreDuplicates: true },
    );
    if (isi.error) return gagalDb(isi.error.message);

    // Posisi dicatat setelah ulasannya benar-benar tersimpan.
    const posisi = await supabase.from("pengambilan").update({ token: potongan.token }).eq("id", id);
    if (posisi.error) return gagalDb(posisi.error.message);

    return Response.json({ id, token: potongan.token, total, diperiksa: potongan.ulasan.length, tersimpan: await hitung(supabase, id) });
  } catch (e) {
    if (e instanceof LinkSalah) return galat(e.message);
    return galat(`Gagal menyimpan ulasan. ${(e as Error).message}`, 502);
  }
}

// Hapus satu data beserta isinya (bertahap).
export async function DELETE(request: Request) {
  const supabase = db();
  if (!supabase || !asalSah(request)) return galat("Penyimpanan database tidak aktif di sini.", 403);
  const body = await request.json().catch(() => null);
  const id = Number(body?.id);
  if (!id) return galat("id tidak valid");

  const { data, error } = await supabase.rpc("hapus_ulasan_sebagian", { p_id: id, p_batas: 5000 });
  if (error) return gagalDb(error.message);
  if (data > 0) return Response.json({ selesai: false });
  const induk = await supabase.from("pengambilan").delete().eq("id", id);
  return induk.error ? gagalDb(induk.error.message) : Response.json({ selesai: true });
}
