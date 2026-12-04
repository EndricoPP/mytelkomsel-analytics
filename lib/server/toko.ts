import gplay from "google-play-scraper";
import type { Potongan, Ulasan } from "@/lib/ulasan";

// Tiap permintaan hanya mengambil satu potongan, supaya tidak melewati batas waktu server.
const HALAMAN_PER_POTONGAN = 20;
const MAKS_APPSTORE = 500;

async function playStore(appId: string, token: string | null): Promise<Potongan> {
  const dasar = { appId, lang: "id", country: "id" };
  // Jumlah total hanya diminta di potongan pertama.
  const total = token ? null : (await gplay.app(dasar)).reviews;
  const ulasan: Ulasan[] = [];
  let posisi = token;
  for (let i = 0; i < HALAMAN_PER_POTONGAN; i++) {
    const hasil = await gplay.reviews({ ...dasar, sort: gplay.sort.NEWEST, num: 150, paginate: true, nextPaginationToken: posisi });
    ulasan.push(
      ...hasil.data.map((r) => ({
        review_id: r.id,
        tanggal_ulasan: r.date,
        rating: r.score,
        ulasan: r.text ?? "",
        versi_aplikasi: r.version ?? "",
      })),
    );
    posisi = hasil.data.length ? hasil.nextPaginationToken : null;
    if (!posisi) break;
  }
  return { ulasan, token: posisi, total };
}

type Entri = Record<string, { label: string } | undefined>;

// Feed publik Apple: 50 ulasan per halaman, maksimal 10 halaman.
async function appStore(id: string, negara: string): Promise<Ulasan[]> {
  const hasil: Ulasan[] = [];
  for (let halaman = 1; halaman <= 10 && hasil.length < MAKS_APPSTORE; halaman++) {
    const res = await fetch(`https://itunes.apple.com/${negara}/rss/customerreviews/page=${halaman}/id=${id}/sortby=mostrecent/json`);
    if (!res.ok) break;
    const entri: Entri | Entri[] | undefined = (await res.json()).feed?.entry;
    const daftar = [entri ?? []].flat().filter((e) => e["im:rating"]);
    if (!daftar.length) break;
    hasil.push(
      ...daftar.map((e) => ({
        review_id: e.id?.label ?? "",
        tanggal_ulasan: e.updated?.label ?? "",
        rating: Number(e["im:rating"]?.label),
        ulasan: e.content?.label ?? "",
        versi_aplikasi: e["im:version"]?.label ?? "",
      })),
    );
  }
  return hasil;
}

// Hanya dua domain toko resmi. Server tidak pernah mengambil alamat bebas dari pengguna.
export function bacaLink(link: unknown) {
  let url: URL;
  try {
    url = new URL(String(link).trim());
  } catch {
    throw new LinkSalah("Link tidak valid. Tempel alamat lengkap, diawali https://");
  }
  if (url.hostname === "play.google.com") {
    const appId = url.searchParams.get("id");
    if (!appId || !/^[\w.]+$/.test(appId)) throw new LinkSalah("Link Google Play harus memuat ?id=nama.paket");
    return {
      kunci: `https://play.google.com/store/apps/details?id=${appId}`,
      ambil: (token: string | null) => playStore(appId, token),
    };
  }
  if (url.hostname === "apps.apple.com") {
    const id = url.pathname.match(/\/id(\d+)/)?.[1];
    if (!id) throw new LinkSalah("Link App Store harus memuat /id diikuti angka");
    const negara = url.pathname.match(/^\/([a-z]{2})\//)?.[1] ?? "id";
    return {
      kunci: `https://apps.apple.com/${negara}/app/id${id}`,
      ambil: async (): Promise<Potongan> => {
        const ulasan = await appStore(id, negara);
        return { ulasan, token: null, total: ulasan.length };
      },
    };
  }
  throw new LinkSalah("Baru mendukung link Google Play dan App Store.");
}

export class LinkSalah extends Error {}
