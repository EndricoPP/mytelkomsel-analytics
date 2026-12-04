import { createHash } from "node:crypto";
import { connection } from "next/server";
import { db, dbPublik } from "@/lib/server/db";
import { bacaLink, LinkSalah } from "@/lib/server/toko";
import type { Pengambilan } from "@/lib/ulasan";

const PER_HALAMAN = 1000;
const PER_LAYAR = 25;
const KOLOM = "review_id, tanggal_ulasan, rating, ulasan, versi_aplikasi";

// Menghapus data hanya boleh dari komputer sendiri.
function dariLokal(request: Request) {
  const host = request.headers.get("host")?.split(":")[0];
  return !process.env.VERCEL && (host === "localhost" || host === "127.0.0.1");
}

const galat = (pesan: string, status = 400) => Response.json({ pesan }, { status });
const gagalDb = (pesan: string) => galat(`Database: ${pesan}`, 500);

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

async function induk(supabase: Db, link: string) {
  const { data, error } = await supabase
    .from("pengambilan")
    .upsert({ link, diperbarui: new Date().toISOString() }, { onConflict: "link" })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data as { id: number };
}

const KOLOM_DATA = "id, link, sumber, token, total, batas, jumlah";
type Data = { id: number; link: string; sumber: string | null; token: string | null; total: number | null; batas: string | null; token_baru: string | null; jumlah: number };

async function baca(supabase: Db, id: number) {
  const { data, error } = await supabase.from("pengambilan").select(`${KOLOM_DATA}, token_baru`).eq("id", id).single();
  if (error) throw new Error(error.message);
  return data as Data;
}

// Data tujuan: yang dipilih, kalau tidak ada dicari dari link aplikasinya, kalau belum ada dibuat.
async function tujuan(supabase: Db, id: number, kunci: string) {
  if (id) return baca(supabase, id);
  const { data, error } = await supabase.from("pengambilan").select("id").eq("sumber", kunci).limit(1);
  if (error) throw new Error(error.message);
  return baca(supabase, data[0]?.id ?? (await induk(supabase, kunci)).id);
}

async function tanggalTerbaru(supabase: Db, id: number) {
  const { data, error } = await supabase
    .from("ulasan")
    .select("tanggal_ulasan")
    .eq("pengambilan_id", id)
    .not("tanggal_ulasan", "is", null)
    .order("tanggal_ulasan", { ascending: false })
    .limit(1);
  if (error) throw new Error(error.message);
  return (data[0]?.tanggal_ulasan as string | undefined) ?? null;
}

// Tanpa ?id: daftar data. Dengan ?id: isi data, 1000 baris setelah review_id "setelah".
export async function GET(request: Request) {
  await connection();
  // Di komputer sendiri dibaca dengan secret key tanpa cache. Pengunjung membaca dengan kunci publik.
  const lokal = dariLokal(request) ? db() : null;
  const supabase = lokal ?? dbPublik();
  if (!supabase) return Response.json({ aktif: false });
  // Jawaban untuk pengunjung disimpan CDN, supaya kuota database tidak habis dibaca ulang.
  const jawab = (isi: object) => Response.json(isi, lokal ? undefined : { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } });

  const param = new URL(request.url).searchParams;
  const id = Number(param.get("id"));
  // Satu halaman untuk ditampilkan di tabel.
  if (id && param.has("halaman")) {
    const awal = Math.max(0, Math.trunc(Number(param.get("halaman"))) || 0) * PER_LAYAR;
    let query = supabase.from("ulasan").select(KOLOM).eq("pengambilan_id", id);
    const cari = param.get("cari")?.replace(/[%_\\]/g, "\\$&");
    if (cari) query = query.ilike("ulasan", `%${cari}%`);
    // Halaman di paruh akhir dibaca dari ujung belakang, karena melompati ratusan ribu baris kehabisan waktu.
    const jumlah = cari ? 0 : (await baca(supabase, id)).jumlah;
    if (awal > jumlah / 2 && awal < jumlah) {
      const { data, error } = await query
        .order("tanggal_ulasan", { ascending: true })
        .order("review_id", { ascending: false })
        .range(Math.max(0, jumlah - awal - PER_LAYAR), jumlah - awal - 1);
      return error ? gagalDb(error.message) : jawab({ baris: data.reverse(), adaLagi: awal + PER_LAYAR < jumlah });
    }
    // minta satu baris lebih untuk tahu apakah masih ada halaman berikutnya
    const { data, error } = await query
      .order("tanggal_ulasan", { ascending: false })
      .order("review_id")
      .range(awal, awal + PER_LAYAR);
    return error ? gagalDb(error.message) : jawab({ baris: data.slice(0, PER_LAYAR), adaLagi: data.length > PER_LAYAR });
  }
  if (id) {
    const { data, error } = await supabase
      .from("ulasan")
      .select(KOLOM)
      .eq("pengambilan_id", id)
      .gt("review_id", param.get("setelah") ?? "")
      .order("review_id")
      .limit(PER_HALAMAN);
    return error ? gagalDb(error.message) : jawab({ baris: data });
  }

  const { data, error } = await supabase.from("pengambilan").select(KOLOM_DATA).order("diperbarui", { ascending: false });
  if (error) return gagalDb(error.message);
  const daftar: Pengambilan[] = data.map(({ jumlah, ...p }) => ({ ...p, tersimpan: jumlah }));
  // daftar tidak di-cache, supaya data yang baru ditambahkan langsung terlihat
  return Response.json({ aktif: true, bisaTulis: Boolean(db()), bisaHapus: Boolean(lokal), daftar });
}

// { link, id?, terbaru? }: ambil satu potongan dari toko, posisinya disimpan di database. { berkas, baris }: simpan isi file.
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
    const data = await tujuan(supabase, Number(body?.id) || 0, toko.kunci);
    const { id } = data;
    if (data.sumber && data.sumber !== toko.kunci) return galat("Link ini aplikasinya berbeda dengan data tujuan.");

    // Ulasan terbaru: ambil dari yang paling baru, berhenti begitu sampai di data yang sudah ada.
    const batas = body?.terbaru ? (data.batas ?? (await tanggalTerbaru(supabase, id))) : null;
    const potongan = await toko.ambil(batas ? data.token_baru : data.token);
    const sampai = batas ? Date.parse(batas) : null;
    const baru = sampai === null ? potongan.ulasan : potongan.ulasan.filter((u) => Date.parse(u.tanggal_ulasan) >= sampai);
    const selesai = !potongan.token || baru.length < potongan.ulasan.length;

    const isi = await supabase.from("ulasan").upsert(
      // Data pindahan tidak punya ID toko, jadi dicocokkan lewat ID dari isi.
      baru.map((u) => (data.link.startsWith("browser:") ? rapikan({ ...u, review_id: "" }, id) : { ...u, pengambilan_id: id, tanggal_ulasan: u.tanggal_ulasan || null })),
      { onConflict: "pengambilan_id,review_id", ignoreDuplicates: true },
    );
    if (isi.error) return gagalDb(isi.error.message);

    // Posisi dicatat setelah ulasannya benar-benar tersimpan.
    const posisi = await supabase
      .from("pengambilan")
      .update({
        sumber: toko.kunci,
        diperbarui: new Date().toISOString(),
        ...(potongan.total ? { total: potongan.total } : {}),
        ...(batas ? { batas: selesai ? null : batas, token_baru: selesai ? null : potongan.token } : { token: potongan.token }),
      })
      .eq("id", id);
    if (posisi.error) return gagalDb(posisi.error.message);

    const { jumlah, total } = await baca(supabase, id);
    return Response.json({ id, selesai, total, diperiksa: potongan.ulasan.length, tersimpan: jumlah });
  } catch (e) {
    if (e instanceof LinkSalah) return galat(e.message);
    return galat(`Gagal menyimpan ulasan. ${(e as Error).message}`, 502);
  }
}

// Hapus satu data beserta isinya (bertahap).
export async function DELETE(request: Request) {
  const supabase = db();
  if (!supabase || !dariLokal(request) || !asalSah(request)) return galat("Hapus data hanya bisa dari komputer peneliti.", 403);
  const body = await request.json().catch(() => null);
  const id = Number(body?.id);
  if (!id) return galat("id tidak valid");

  const { data, error } = await supabase.rpc("hapus_ulasan_sebagian", { p_id: id, p_batas: 5000 });
  if (error) return gagalDb(error.message);
  if (data > 0) return Response.json({ selesai: false });
  const induk = await supabase.from("pengambilan").delete().eq("id", id);
  return induk.error ? gagalDb(induk.error.message) : Response.json({ selesai: true });
}
