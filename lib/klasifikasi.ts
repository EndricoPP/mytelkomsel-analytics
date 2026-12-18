export type Dokumen = { teks: string; label: string };
export type MetrikModel = { akurasi: number; precision: number; recall: number; macroF1: number; prediksi: string[] };
export type SimpulModel = { jenis: "daun"; label: string } | { jenis: "cabang"; kata: string; ambang: number; rendah: SimpulModel; tinggi: SimpulModel };
export type HasilModel = { jumlahLatih: number; jumlahUji: number; kategori: string[]; svm: MetrikModel; randomForest: MetrikModel; confusionSvm: number[][]; confusionForest: number[][]; kataSvm: { kategori: string; mendukung: string[]; menentang: string[] }[]; pohonRandomForest: SimpulModel };

type Vektor = Map<number, number>;
type Contoh = { bobot: Vektor; label: string };

function buatTfidf(latih: string[]) {
  const tokenLatih = latih.map((x) => x.toLocaleLowerCase("id-ID").match(/[\p{L}\p{N}]+/gu) ?? []);
  const df = new Map<string, number>();
  tokenLatih.forEach((baris) => new Set(baris).forEach((kata) => df.set(kata, (df.get(kata) ?? 0) + 1)));
  const kataFitur = [...df.keys()];
  const indeks = new Map(kataFitur.map((kata, i) => [kata, i]));
  const ubah = (teks: string) => {
    const baris = teks.toLocaleLowerCase("id-ID").match(/[\p{L}\p{N}]+/gu) ?? [];
    const tf = new Map<string, number>();
    baris.forEach((kata) => tf.set(kata, (tf.get(kata) ?? 0) + 1));
    const vektor: Vektor = new Map();
    for (const [kata, jumlah] of tf) {
      const i = indeks.get(kata);
      if (i !== undefined) vektor.set(i, (1 + Math.log(jumlah)) * (Math.log((latih.length + 1) / (df.get(kata)! + 1)) + 1));
    }
    const norma = Math.sqrt([...vektor.values()].reduce((a, b) => a + b * b, 0)) || 1;
    for (const [i, nilai] of vektor) vektor.set(i, nilai / norma);
    return vektor;
  };
  return { ubah, kataFitur };
}

const dot = (a: Vektor, b: Vektor) => { let hasil = 0; for (const [i, x] of a) hasil += x * (b.get(i) ?? 0); return hasil; };

function latihSvm(latih: Contoh[], uji: Contoh[], kategori: string[], kataFitur: string[]) {
  const fungsi = kategori.map((label) => {
    const bobot = new Float64Array(latih.length);
    let bias = 0;
    for (let epoch = 0; epoch < 10; epoch++) {
      let berubah = 0;
      for (let i = 0; i < latih.length; i++) {
        const y = latih[i].label === label ? 1 : -1;
        let nilai = bias;
        for (let j = 0; j < latih.length; j++) if (bobot[j]) nilai += bobot[j] * (latih[j].label === label ? 1 : -1) * dot(latih[i].bobot, latih[j].bobot);
        if (y * nilai < 1 && bobot[i] < 1) {
          const tambah = Math.min(1 - bobot[i], (1 - y * nilai) / (dot(latih[i].bobot, latih[i].bobot) + 1e-9));
          bobot[i] += tambah;
          bias += tambah * y;
          berubah++;
        }
      }
      if (!berubah) break;
    }
    const koefisien = new Float64Array(kataFitur.length);
    for (let j = 0; j < latih.length; j++) if (bobot[j]) {
      const tanda = bobot[j] * (latih[j].label === label ? 1 : -1);
      for (const [fitur, nilai] of latih[j].bobot) koefisien[fitur] += tanda * nilai;
    }
    const urut = [...koefisien.keys()].sort((a, b) => koefisien[b] - koefisien[a]);
    const kataPenting = {
      mendukung: urut.filter((i) => koefisien[i] > 0).slice(0, 5).map((i) => kataFitur[i]),
      menentang: [...urut].reverse().filter((i) => koefisien[i] < 0).slice(0, 5).map((i) => kataFitur[i]),
    };
    const nilai = (x: Contoh) => {
      let nilai = bias;
      for (let j = 0; j < latih.length; j++) if (bobot[j]) nilai += bobot[j] * (latih[j].label === label ? 1 : -1) * dot(x.bobot, latih[j].bobot);
      return nilai;
    };
    return { nilai, kataPenting };
  });
  return {
    prediksi: uji.map((x) => kategori.reduce((terbaik, _, i) => fungsi[i].nilai(x) > fungsi[terbaik].nilai(x) ? i : terbaik, 0)).map((i) => kategori[i]),
    kataPenting: kategori.map((nama, i) => ({ kategori: nama, ...fungsi[i].kataPenting })),
  };
}

type Pohon = { label: string } | { fitur: number; ambang: number; rendah: Pohon; tinggi: Pohon };

function latihForest(latih: Contoh[], uji: Contoh[], kategori: string[], kataFitur: string[]) {
  const semuaFitur = [...new Set(latih.flatMap((x) => [...x.bobot.keys()]))];
  const jumlahFitur = Math.max(1, Math.ceil(Math.sqrt(semuaFitur.length)));
  const gini = (jumlah: Map<string, number>, total: number) => {
    let kuadrat = 0;
    for (const n of jumlah.values()) kuadrat += (n / total) ** 2;
    return 1 - kuadrat;
  };
  const mayoritas = (jumlah: Map<string, number>) =>
    kategori.reduce((a, b) => (jumlah.get(b) ?? 0) > (jumlah.get(a) ?? 0) ? b : a, kategori[0]);

  const pohon: Pohon[] = [];
  for (let t = 0; t < 25; t++) {
    let seed = ((t + 1) * 2654435761) >>> 0;
    const acak = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const bootstrap = Array.from({ length: latih.length }, () => latih[Math.floor(acak() * latih.length)]);

    const bangun = (sampel: Contoh[], kedalaman: number): Pohon => {
      const jumlah = new Map<string, number>();
      for (const contoh of sampel) jumlah.set(contoh.label, (jumlah.get(contoh.label) ?? 0) + 1);
      const labelMayoritas = mayoritas(jumlah);
      if (kedalaman >= 5 || sampel.length < 4 || jumlah.size < 2) return { label: labelMayoritas };

      const kandidat = new Set<number>();
      while (kandidat.size < Math.min(jumlahFitur, semuaFitur.length)) {
        kandidat.add(semuaFitur[Math.floor(acak() * semuaFitur.length)]);
      }

      let mutuTerbaik = gini(jumlah, sampel.length);
      let splitTerbaik: { fitur: number; ambang: number } | undefined;
      for (const fitur of kandidat) {
        const terurut = sampel
          .map((contoh) => ({ nilai: contoh.bobot.get(fitur) ?? 0, label: contoh.label }))
          .sort((a, b) => a.nilai - b.nilai);
        const kiri = new Map<string, number>();
        const kanan = new Map(jumlah);
        for (let i = 0; i < terurut.length - 1; i++) {
          const sekarang = terurut[i];
          kiri.set(sekarang.label, (kiri.get(sekarang.label) ?? 0) + 1);
          const sisa = (kanan.get(sekarang.label) ?? 0) - 1;
          if (sisa) kanan.set(sekarang.label, sisa);
          else kanan.delete(sekarang.label);

          const jumlahKiri = i + 1;
          const jumlahKanan = terurut.length - jumlahKiri;
          if (jumlahKiri < 2 || jumlahKanan < 2 || sekarang.nilai === terurut[i + 1].nilai) continue;
          const mutu = (jumlahKiri * gini(kiri, jumlahKiri) + jumlahKanan * gini(kanan, jumlahKanan)) / sampel.length;
          if (mutu < mutuTerbaik) {
            mutuTerbaik = mutu;
            splitTerbaik = { fitur, ambang: (sekarang.nilai + terurut[i + 1].nilai) / 2 };
          }
        }
      }

      if (!splitTerbaik) return { label: labelMayoritas };
      const rendah = sampel.filter((x) => (x.bobot.get(splitTerbaik!.fitur) ?? 0) <= splitTerbaik!.ambang);
      const tinggi = sampel.filter((x) => (x.bobot.get(splitTerbaik!.fitur) ?? 0) > splitTerbaik!.ambang);
      if (!rendah.length || !tinggi.length) return { label: labelMayoritas };
      return {
        ...splitTerbaik,
        rendah: bangun(rendah, kedalaman + 1),
        tinggi: bangun(tinggi, kedalaman + 1),
      };
    };

    pohon.push(bangun(bootstrap, 0));
  }

  const prediksi = uji.map((contoh) => {
    const suara = new Map<string, number>();
    for (const akar of pohon) {
      let simpul = akar;
      while ("fitur" in simpul) {
        simpul = (contoh.bobot.get(simpul.fitur) ?? 0) <= simpul.ambang ? simpul.rendah : simpul.tinggi;
      }
      suara.set(simpul.label, (suara.get(simpul.label) ?? 0) + 1);
    }
    return kategori.reduce((a, b) => (suara.get(b) ?? 0) > (suara.get(a) ?? 0) ? b : a, kategori[0]);
  });
  const tampilkan = (simpul: Pohon): SimpulModel => "fitur" in simpul
    ? { jenis: "cabang", kata: kataFitur[simpul.fitur] ?? "kata tidak diketahui", ambang: simpul.ambang, rendah: tampilkan(simpul.rendah), tinggi: tampilkan(simpul.tinggi) }
    : { jenis: "daun", label: simpul.label };
  return { prediksi, pohonContoh: tampilkan(pohon[0]) };
}

function evaluasi(aktual: string[], prediksi: string[], kategori: string[]) {
  const confusion = kategori.map(() => kategori.map(() => 0));
  aktual.forEach((x, i) => { confusion[kategori.indexOf(x)][kategori.indexOf(prediksi[i])]++; });
  let precision = 0, recall = 0, macroF1 = 0;
  kategori.forEach((_, i) => {
    const tp = confusion[i][i], fp = confusion.reduce((s, baris) => s + baris[i], 0) - tp;
    const fn = confusion[i].reduce((s, x) => s + x, 0) - tp;
    const p = tp / (tp + fp || 1), r = tp / (tp + fn || 1);
    precision += p; recall += r; macroF1 += 2 * p * r / (p + r || 1);
  });
  return { metrik: { akurasi: aktual.filter((x, i) => x === prediksi[i]).length / (aktual.length || 1), precision: precision / kategori.length, recall: recall / kategori.length, macroF1: macroF1 / kategori.length, prediksi }, confusion };
}

export function latihModel(dokumen: Dokumen[], acakSplit: () => number = Math.random): HasilModel {
  const data = dokumen.filter((x) => x.teks.trim() && x.label.trim());
  const kategori = [...new Set(data.map((x) => x.label))].sort();
  if (kategori.length < 2) throw new Error("Beri label manual pada ulasan di minimal dua kategori.");
  if (data.length < kategori.length * 2) throw new Error("Setiap kategori perlu sedikitnya dua ulasan berlabel.");
  const indeks = data.map((_, i) => i);
  for (let i = indeks.length - 1; i > 0; i--) { const j = Math.floor(acakSplit() * (i + 1)); [indeks[i], indeks[j]] = [indeks[j], indeks[i]]; }
  const jumlahUji = Math.min(indeks.length - kategori.length, Math.max(kategori.length, Math.round(indeks.length * 0.2)));
  const ujiSet = new Set(indeks.slice(0, jumlahUji));
  const latihIndex = indeks.filter((i) => !ujiSet.has(i)), ujiIndex = indeks.filter((i) => ujiSet.has(i));
  const tfidf = buatTfidf(latihIndex.map((i) => data[i].teks));
  const latih = latihIndex.map((i) => ({ bobot: tfidf.ubah(data[i].teks), label: data[i].label }));
  const uji = ujiIndex.map((i) => ({ bobot: tfidf.ubah(data[i].teks), label: data[i].label }));
  const aktual = uji.map((x) => x.label);
  const svm = latihSvm(latih, uji, kategori, tfidf.kataFitur);
  const hasilSvm = evaluasi(aktual, svm.prediksi, kategori);
  const forest = latihForest(latih, uji, kategori, tfidf.kataFitur);
  const hasilForest = evaluasi(aktual, forest.prediksi, kategori);
  return { jumlahLatih: latih.length, jumlahUji: uji.length, kategori, svm: hasilSvm.metrik, randomForest: hasilForest.metrik, confusionSvm: hasilSvm.confusion, confusionForest: hasilForest.confusion, kataSvm: svm.kataPenting, pohonRandomForest: forest.pohonContoh };
}

export function prediksiModel(dokumen: Dokumen[], teks: string[]) {
  const data = dokumen.filter((x) => x.teks.trim() && x.label.trim());
  const kategori = [...new Set(data.map((x) => x.label))].sort();
  if (kategori.length < 2) throw new Error("Data latih perlu memiliki minimal dua kategori.");
  if (data.length < kategori.length * 2) throw new Error("Setiap kategori perlu sedikitnya dua ulasan berlabel.");
  const tfidf = buatTfidf(data.map((x) => x.teks));
  const latih = data.map((x) => ({ bobot: tfidf.ubah(x.teks), label: x.label }));
  const masukan = teks.filter((x) => x.trim()).map((x) => ({ bobot: tfidf.ubah(x), label: "" }));
  return {
    svm: latihSvm(latih, masukan, kategori, tfidf.kataFitur).prediksi,
    randomForest: latihForest(latih, masukan, kategori, tfidf.kataFitur).prediksi,
  };
}
