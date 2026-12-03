import { Judul, Kartu, Tabel } from "@/components/ui";

export default function Perencanaan() {
  return (
    <>
      <Judul judul="Kategori Keluhan" ket="Label dan rencana model" />
      <Kartu judul="Kategori keluhan (draf)">
        <Tabel
          kepala={["Label", "Cakupan"]}
          baris={[
            ["Akses Akun", "Login, OTP, verifikasi, pendaftaran"],
            ["Pembelian Produk", "Pembelian paket atau pulsa gagal, produk tidak masuk"],
            ["Pembayaran", "Metode bayar, saldo terpotong, tagihan ganda, refund"],
            ["Informasi Akun dan Produk", "Kuota, pulsa, masa aktif, poin, info paket"],
            ["Performa Aplikasi", "Error, force close, lambat, masalah setelah update"],
          ]}
        />
      </Kartu>
      <Kartu judul="Rencana model">
        <p>Fitur TF-IDF, dibandingkan antara SVM (LinearSVC) dan Random Forest. Data latih 80%, data uji 20%.</p>
      </Kartu>
    </>
  );
}
