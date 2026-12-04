// Paketnya tidak mengekspor tipe lewat "exports", jadi yang dipakai dideklarasikan di sini.
declare module "sastrawijs" {
  export class Stemmer {
    stem(kata: string): string;
  }
}
