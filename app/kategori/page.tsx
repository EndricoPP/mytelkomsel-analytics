import { KategoriKeluhan } from "@/components/kategori-keluhan";
import { Judul, Kartu } from "@/components/ui";

export default function Perencanaan() {
  return (
    <>
      <Judul judul="Kategori Keluhan" ket="Label dan rencana model" />
      <KategoriKeluhan />
      <Kartu judul="Rencana model">
        <p>Fitur TF-IDF, dibandingkan antara SVM (LinearSVC) dan Random Forest. Data latih 80%, data uji 20%.</p>
      </Kartu>
    </>
  );
}
