import { KualitasData } from "@/components/kualitas-data";
import { Judul } from "@/components/ui";

export default function Persiapan() {
  return (
    <>
      <Judul judul="Kualitas Data" ket="Hasil pembersihan dan pemeriksaan data" />
      <KualitasData />
    </>
  );
}
