# Pembaruan performa Kasirrr 2.1 — 7 Desember 2026

Status: selesai dan diuji secara lokal; pembaruan repository disiapkan untuk publikasi. Apps Script produksi tetap memerlukan pemasangan kode dan deployment versi 2.1 oleh pemilik.

## Yang berubah

- Login mengembalikan token, pengguna, dan data awal dalam satu respons.
- Penyimpanan mengembalikan hasil serta daftar baris yang ditambah, berubah, atau dihapus. Frontend menggabungkannya tanpa meminta seluruh data lagi.
- Penulisan memakai posisi baris asli. Baris berurutan ditulis bersama; transaksi/detail/audit baru ditambahkan di akhir. Penghapusan master mengosongkan barisnya sehingga posisi baris lain tetap stabil.
- Spreadsheet dan daftar tab dibuka sekali per permintaan. Tabel dibaca berdasarkan dependensi aksi dan hak akses. Checkout tidak memuat seluruh transaksi/detail/audit lama; nomor invoice diperoleh dari kolom invoice. Pemeriksaan request ID membaca kolom ID dan hanya mengambil catatan yang cocok.
- Login, baca data, riwayat, laporan, quote, dan logout tidak mengambil kunci penulisan. Aksi yang mengubah data tetap dikunci, termasuk pemeriksaan stok dan nomor invoice.
- Data awal transaksi dibatasi hari ini (WIB). Menu Transaksi memiliki rentang tanggal dan tombol Muat berikutnya, 50 transaksi per permintaan. Detail nota hanya diambil untuk transaksi yang dimuat. Laporan tetap dihitung dari seluruh baris pada tanggal yang dipilih, bukan hanya halaman riwayat.
- Respons API tidak disimpan dalam service worker. Nomor cache aset sudah diperbarui.

## Cara memasang

1. Buka `backend/Code.gs` dalam paket ini. Salin **seluruh** isinya untuk mengganti kode POS pada editor Google Apps Script. Simpan. Jangan tempel di bawah kode lama.
2. Pilih **Deploy → Manage deployments → Edit (pensil) → Version: New version → Deploy**. Pertahankan deployment yang sama agar URL `/exec` tetap sama. Pengaturan akses yang sudah bekerja tidak perlu diubah.
3. Buka URL `/exec`; versi API harus menjadi `2.1.0`. Tidak ada perubahan kolom, sehingga `setup()` tidak perlu dijalankan lagi untuk upgrade dari versi 2.0 yang sudah berfungsi.
4. Unggah berkas yang berubah berikut ke repository `heruarfians/kasirrr`, pada lokasi yang sama: `app.js`, `core.js`, `sw.js`, `package.json`, `README.md`, `PANDUAN-PERFORMA.md`, `backend/adapter.js`, `backend/Code.gs`, `tests/adapter.test.cjs`, dan `tests/ui.test.cjs`. Berkas `config.js` dan `index.html` dalam paket sudah diselaraskan dengan repository saat diperiksa, tetapi keduanya tidak perlu diunggah ulang untuk pembaruan ini.
5. Tunggu GitHub Pages selesai, muat ulang aplikasi (Ctrl+F5 di komputer), kemudian login ulang.
6. Uji satu pesanan, stok, nota WhatsApp, laporan tanggal lama, serta tutup shift. Di menu Transaksi, pilih tanggal lama lalu Tampilkan; gunakan Muat berikutnya untuk halaman selanjutnya.

Frontend memiliki jalur kompatibilitas untuk respons login/penyimpanan backend lama, tetapi optimasi penuh dan pencarian riwayat memerlukan backend 2.1.

## Verifikasi dan batas

Seluruh suite Node lulus: aturan bisnis, autentikasi, adapter Sheets tiruan, frontend DOM tiruan, XLSX, dan nota WhatsApp. Pengujian tambahan memeriksa satu permintaan login/simpan, pembacaan tanpa lock, append baris, pemulihan kesalahan tulis, retry tanpa duplikat, filter tanggal, pagination 50+5 catatan, serta edit setelah baris master dihapus.

Belum ada pengukuran waktu pada data produksi. Sheets masih memerlukan pemindaian kolom indeks untuk tanggal/invoice/request ID, dan master serta tabel yang memang dibutuhkan aksi tetap dibaca. Penghapusan dengan pemeriksaan referensi memerlukan beberapa tabel historis. Login Admin juga membaca lebih banyak tabel dibanding Kasir sesuai hak aksesnya. Versi ini tidak menjadikan Google Sheets database berindeks.

Pembacaan tidak menunggu lock penulis sehingga sebuah pembacaan yang bertepatan dengan penyimpanan beberapa tabel dapat melihat kondisi sementara; perubahan tetap divalidasi ulang di bawah lock. Rollback menangani kesalahan tulis yang terdeteksi, bukan penghentian paksa eksekusi Apps Script. Jangan menyunting stok langsung di spreadsheet bersamaan dengan transaksi.

Perubahan teks login milik pengguna dipertahankan; penutup tag judul yang kurang diperbaiki. Tidak ada data atau transaksi produksi yang diubah saat mengerjakan pembaruan ini.
