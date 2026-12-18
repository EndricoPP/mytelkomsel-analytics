import { KategoriKeluhan } from "@/components/kategori-keluhan";
import { Judul } from "@/components/ui";

export default function Perencanaan() {
  return (
    <>
      <Judul judul="Kategori Keluhan" ket="Label dan rencana model" />
      <KategoriKeluhan />
    </>
  );
}
