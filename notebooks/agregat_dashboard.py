# Tempel sebagai sel baru di Colab Big_Data.ipynb.
# Hasil: agregat_dashboard.csv berisi jumlah ulasan per bulan, rating, dan kategori.
# Tidak memuat teks ulasan.
import sqlite3
from contextlib import closing
from pathlib import Path

import pandas as pd
from google.colab import drive, files

drive.mount("/content/drive")
db_path = Path("/content/drive/MyDrive/mytelkomsel_raw.sqlite")

# Sama dengan sel 5.1
KATA_KUNCI = {
    "Akses Akun": r"log ?in\b|\botp\b|verifikasi|kode verif\w*|(?:gak|ga|gk|tidak|tdk|susah) (?:bisa )?masuk|daftar ulang",
    "Pembelian Produk": r"(?:beli|pembelian|membeli) (?:\w+ )?(?:paket|pulsa|kuota)|(?:gagal|tidak bisa|gak bisa|ga bisa) (?:\w+ )?beli|(?:paket|kuota)\w* (?:belum|tidak|gak|ga) masuk",
    "Pembayaran": r"pembayaran|bayar|saldo|terpotong|kepotong|refund|\bdana\b|gopay|ovo|shopeepay|transfer|tagihan",
    "Informasi Akun dan Produk": r"sisa (?:kuota|pulsa|paket)|masa aktif|informasi|\binfo\b|poin|riwayat|(?:tidak|gak|ga) (?:muncul|tampil)",
    "Performa Aplikasi": r"error|eror|\bbug\b|crash|force ?close|loading|(?:aplikasi|apk|apl|app)\w* (?:\w+ )?(?:lemot|lambat|lelet|berat|keluar|macet)|(?:gak|ga|gk|tidak|tdk) bisa (?:di ?)?buka|update",
}

# Pakai data mentah: pembuangan teks duplikat di data bersih akan mengubah tren.
with closing(sqlite3.connect(db_path.as_uri() + "?mode=ro", uri=True)) as db:
    df = pd.read_sql_query("SELECT tanggal_ulasan, rating, ulasan FROM ulasan", db)

df["bulan"] = pd.to_datetime(df["tanggal_ulasan"]).dt.strftime("%Y-%m")
teks = df["ulasan"].fillna("").str.lower()
keluhan = df["rating"].between(1, 3) & (teks.str.split().str.len() >= 4)

skor = pd.DataFrame({k: teks[keluhan].str.count(r) for k, r in KATA_KUNCI.items()})
tertinggi = skor.max(axis=1)
seri = skor.eq(tertinggi, axis=0).sum(axis=1)
saran = skor.idxmax(axis=1).where((tertinggi > 0) & (seri == 1), "Perlu dicek")

df["kategori"] = "Bukan kandidat keluhan"
df.loc[keluhan, "kategori"] = saran

agregat = df.groupby(["bulan", "rating", "kategori"]).size().reset_index(name="jumlah")
agregat.to_csv("agregat_dashboard.csv", index=False)
print(f"{len(agregat):,} baris, total ulasan {agregat['jumlah'].sum():,}")
files.download("agregat_dashboard.csv")

# Kata yang paling sering muncul pada ulasan kandidat keluhan, per kategori.
import re
from collections import Counter

NORMALISASI = {
    "gk": "tidak", "ga": "tidak", "gak": "tidak", "g": "tidak", "nggak": "tidak", "ngga": "tidak",
    "enggak": "tidak", "tdk": "tidak", "yg": "yang", "dgn": "dengan", "udh": "sudah", "udah": "sudah",
    "bgt": "banget", "apk": "aplikasi", "app": "aplikasi", "apps": "aplikasi", "kouta": "kuota",
    "quota": "kuota", "lemot": "lambat", "lelet": "lambat", "eror": "error", "pls": "pulsa",
    "tp": "tapi", "klo": "kalau", "kalo": "kalau", "trs": "terus", "trus": "terus",
}
# Negasi (tidak, belum) sengaja tidak dibuang.
STOPWORD = set(
    "yang di ke dari dan atau ini itu saya kami kita nya sih dong deh kok lah pun juga saja aja untuk "
    "dengan pada adalah ya yah nih tuh min admin tapi kalau sudah bisa ada jadi mau karena sama lagi "
    "malah banget terus sangat padahal tolong mohon kenapa makin jd sy gw gue".split()
)

hitung = {}
for kategori, ulasan in zip(saran, teks[keluhan]):
    token = [NORMALISASI.get(t, t) for t in re.findall(r"[a-z]+", ulasan)]
    unik = {t for t in token if len(t) > 2 and t not in STOPWORD}  # sekali per ulasan
    hitung.setdefault(kategori, Counter()).update(unik)
    hitung.setdefault("Semua keluhan", Counter()).update(unik)

kata = pd.DataFrame(
    [(k, w, n) for k, c in hitung.items() for w, n in c.most_common(50)],
    columns=["kategori", "kata", "jumlah_ulasan"],
)
kata.to_csv("kata_dashboard.csv", index=False)
print(kata[kata["kategori"] == "Semua keluhan"].head(15).to_string(index=False))
files.download("kata_dashboard.csv")
