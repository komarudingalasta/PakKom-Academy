# Uji penerimaan V2.7.1 AI Automatic Integration

Kandidat Jalur B. Produksi tetap External Edition sampai verifikasi selesai.

## Persiapan

1. Di Vercel, pilih proyek pakkom-academy-ai dan lingkungan Preview khusus branch v2.7.0-ai. Pertahankan proteksi Vercel. Gunakan kunci uji terpisah bila tersedia.
2. Rilis ini hanya menggunakan Gemini sebagai AI otomatis. OpenRouter tidak termasuk kriteria rilis; AI External tetap tersedia.
3. Untuk Gemini, periksa kuota di AI Studio dan pastikan billing proyek tidak aktif. Pilih model Flash atau Flash Lite stabil untuk teks dengan JSON dan kuota gratis. Isi GEMINI_API_KEY dan GEMINI_MODEL. Isi GEMINI_FREE_MODEL_CONFIRMED dengan nama yang sama setelah pemeriksaan itu. API metadata hanya memastikan ketersediaan dan generateContent. Hapus konfirmasi bila billing atau kuota berubah.
4. Setelah perubahan variabel, deploy ulang **Preview** untuk commit yang sama. Gemini dapat dinonaktifkan dengan menghapus kunci Preview dan melakukan deploy ulang.
5. Gunakan [alias branch](https://pakkom-academy-ai-git-v270-ai-komarudingalasta.vercel.app/) dan masuk melalui Vercel. Bila Firebase mengembalikan auth/unauthorized-domain, izinkan hanya hostname alias branch tersebut di Firebase Authentication selama pengujian. Hapus izin tambahan setelah selesai.

## Uji penerimaan Gemini

- Buka halaman alias, login Google administrator, pilih Gemini. Jalankan pemeriksaan model, teks, JSON, satu modul dan kursus dua modul berurutan. Tunggu sedikitnya 15 detik antarpermintaan. Catat SHA, tahap, HTTP dan hasil tanpa token, kunci atau data siswa. Uji teks menguji akses kunci.
- Buka [Studio](https://pakkom-academy-ai-git-v270-ai-komarudingalasta.vercel.app/studio.html), masuk sebagai administrator dan buka AI Course Studio. Pilih Gemini. Gunakan topik sintetis, dua modul dan empat soal. Periksa materi, contoh, tugas tautan, pemetaan kunci, pretest tanpa batas, serta batas evaluasi dan posttest.
- Edit judul, regenerasi satu modul dan terapkan setelah meninjau hasil. Pastikan modul lain tetap sama. Tutup dan buka lagi editor untuk memeriksa pemulihan lokal. Coba AI External tanpa menghubungi API.
- **Studio menggunakan Firebase utama.** Halaman diagnostik tidak menulis kursus. Tombol Simpan draft di Studio menulis draft nyata. Untuk pengujian tanpa perubahan data, berhenti sebelum menyimpan dan gunakan hasil emulator untuk memeriksa batch. Jangan menerbitkan kursus uji.

## Bukti pengujian dan keputusan rilis

Pada 14 Desember 2026 administrator melaporkan seluruh tahap diagnostik Gemini 3.8 Flash berhasil. Pengujian Studio dengan akun asli, regenerasi dan penyimpanan draft nyata belum dikonfirmasi. OpenRouter tidak menjadi syarat rilis berdasarkan keputusan pengguna.

## Pemulihan

Tahan merge sampai pengujian admin, pemeriksaan gratis, CI dan preview lulus. Periksa kembali variabel produksi sebelum rilis. Jika regresi kritis muncul setelah merge, lakukan rollback Vercel ke deployment produksi terakhir yang terverifikasi dan revert commit merge Jalur B melalui PR. Verifikasi Pages, impor External serta pemulihan draft. Baseline External saat integrasi adalah 82db06204912f381edd61607b6f093d752794709. Jangan mengubah data atau aturan Firebase saat rollback.


## V2.7.2 release gate (2026-12-14)
- Gemini only for automatic generation; AI External remains manual fallback. User reported successful complete course generation with Flash Lite.
- Baseline main before release: `82db06204912f381edd61607b6f093d752794709`. Do not merge until release gates are satisfied.
- Checkpoint `de86756`: all four CI workflows passed. `fd93131`: backend #162 passed; browser #35 pending at time of recording.
- Verify real administrator draft save, full preview, YouTube playback and video preservation on regeneration. Synthetic tests are not a substitute.
- Confirm production GEMINI_MODEL and GEMINI_FREE_MODEL_CONFIRMED match the tested free model before production deployment; do not enable billing. Keep Firebase rules unchanged.
- Rollback: revert release merge on main and restore prior Vercel production deployment if necessary; do not delete course data.
