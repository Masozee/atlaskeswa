# Panduan Project Yakkum / Atlas Keswa (OMMHA)

Dokumen ini menjelaskan struktur project, fitur utama, dan langkah menjalankan backend, frontend, serta database.

Terakhir diperbarui: 26112026

---

## 1. Ringkasan

Atlas Keswa adalah platform pemetaan layanan kesehatan jiwa berbasis klasifikasi DESDE-LTC. Sistem terdiri dari tiga bagian:

| Bagian | Teknologi | Lokasi | Port default |
| --- | --- | --- | --- |
| Backend API | Django 5 + Django REST Framework, JWT (SimpleJWT) | `backend/` | 8000 |
| Frontend web | Next.js 16 (App Router), React 19, Tailwind CSS v4, TanStack Query/Table/Store | `frontend/` | 3000 |
| Aplikasi mobile | React Native + Expo 56 (survei lapangan, mode offline) | `mobile/` | 8081 (Metro) |

Database:

- **Development:** SQLite (`backend/db.sqlite3`)
- **Production:** MySQL (driver PyMySQL, charset `utf8mb4`)

Domain production: frontend `https://atlaskeswa.id`, API `https://api.atlaskeswa.id`.

---

## 2. Struktur Folder

```
yakkum/
├── backend/                  # Django REST API
│   ├── core/
│   │   ├── settings/
│   │   │   ├── base.py         # Setting bersama (apps, middleware, JWT, static/media)
│   │   │   ├── development.py  # SQLite, DEBUG=True, CORS terbuka
│   │   │   └── production.py   # MySQL, DEBUG=False, WhiteNoise, keamanan
│   │   ├── urls.py             # Routing utama /v1/*
│   │   ├── wsgi.py / asgi.py
│   │   └── __init__.py         # Registrasi PyMySQL sebagai MySQLdb
│   ├── apps/
│   │   ├── accounts/       # User, login, JWT, RBAC (middleware, permissions, mixins)
│   │   ├── directory/      # Direktori layanan, MTC, BSIC, populasi target, kategori
│   │   ├── survey/         # Template survei dinamis, jawaban, verifikasi, foto, wilayah
│   │   ├── analytics/      # Endpoint statistik dan agregasi
│   │   ├── logs/           # Log aktivitas, verifikasi, perubahan data, error, impor/ekspor
│   │   ├── help/           # Artikel bantuan, FAQ, tiket dukungan
│   │   ├── secondary/      # Data sekunder (indikator per kecamatan, impor CSV)
│   │   ├── settings/       # Pengaturan sistem
│   │   └── publications/   # CMS publikasi (/publikasi) dan konten halaman situs
│   ├── media/              # File unggahan (foto survei, gambar publikasi)
│   ├── statics/            # File statis sumber
│   ├── manage.py
│   ├── pyproject.toml      # Dependensi (dikelola dengan uv)
│   ├── requirements.txt    # Alternatif untuk pip
│   └── .env.example
├── frontend/                 # Next.js
│   ├── app/                # Halaman (App Router)
│   ├── components/         # Komponen UI (shadcn/ui + komponen custom)
│   ├── hooks/              # Custom hooks (data fetching, state)
│   ├── lib/                # Utilitas, tipe API, query client
│   ├── providers/          # React context providers
│   ├── store/              # TanStack Store
│   ├── proxy.ts            # Proxy /api/* → Django + proteksi route
│   ├── next.config.ts
│   └── .env.example
├── mobile/                   # Aplikasi Expo
│   ├── screens/            # Login, Home, daftar & form survei, detail, profil
│   ├── services/           # api.ts, database.ts (SQLite lokal), syncQueue.ts
│   └── lib/question-logic.ts  # Mesin alur survei (skip logic, percabangan)
├── server.js                 # Server Node custom untuk produksi frontend
├── ecosystem.config.js       # Konfigurasi PM2
└── docs/                     # Dokumentasi (termasuk dokumen ini)
```

---

## 3. Fitur

### 3.1 Backend (API `/v1/*`)

| Prefix URL | App | Fitur |
| --- | --- | --- |
| `/v1/accounts/` | accounts | Login/logout JWT, refresh token, manajemen user, riwayat login, peran |
| `/v1/directory/` | directory | CRUD layanan, Main Type of Care (MTC), Basic Stable Inputs of Care (BSIC), populasi target, jenis layanan, kategori layanan & fasilitas, impor/ekspor Excel |
| `/v1/surveys/` | survey | Template survei dinamis (seksi, pertanyaan, pilihan), respons survei, alur verifikasi (pending/approved/rejected), lampiran & foto, unit geografis (kecamatan, desa), akses editor sementara, trash |
| `/v1/analytics/` | analytics | Statistik dashboard, cakupan, agregasi per wilayah/MTC |
| `/v1/logs/` | logs | Log aktivitas, verifikasi, perubahan data, error sistem, impor/ekspor |
| `/v1/help/` | help | Kategori & artikel bantuan, FAQ, tiket dukungan beserta balasan |
| `/v1/secondary/` | secondary | Dataset & indikator sekunder per kecamatan |
| `/v1/settings/` | settings | Pengaturan sistem |
| `/v1/publications/` | publications | CMS publikasi (siaran pers, laporan, artikel) dengan body berbasis blok |
| `/v1/site-content/` | publications | Konten halaman situs yang dapat diedit dari dashboard |
| `/admin/` | Django admin | Panel admin bawaan Django |

**RBAC (Role-Based Access Control)** — empat peran:

| Peran | Hak akses |
| --- | --- |
| ADMIN | Akses penuh |
| SURVEYOR | Membuat dan mengelola survei sendiri, membuat layanan |
| VERIFIER | Memverifikasi survei, melihat log audit |
| VIEWER | Hanya membaca data yang sudah diverifikasi |

Tiga lapis keamanan: middleware URL (`apps/accounts/middleware.py`), permission class (`apps/accounts/permissions.py`), dan filter queryset (`apps/accounts/mixins.py`). Detail lihat `backend/docs/README_RBAC.md` jika tersedia.

### 3.2 Frontend — halaman publik

| Route | Isi |
| --- | --- |
| `/` | Beranda |
| `/penyedia-layanan` | Atlas penyedia layanan (dulu `/layanan-kesehatan`) |
| `/lokasi/[id]` | Detail satu lokasi layanan |
| `/kecamatan`, `/kecamatan/[nama]` | Profil per kecamatan |
| `/map`, `/map/heatmap`, `/map/mtc-layers`, `/map/regions` | Peta interaktif (Leaflet) |
| `/klasifikasi-ommha` | Penjelasan klasifikasi DESDE-LTC/OMMHA |
| `/publikasi`, `/publikasi/[slug]` | Publikasi |
| `/data/*` | Cakupan, kesenjangan, matriks MTC, daftar layanan, unduh data |
| `/reports/*` | Laporan ketersediaan, fasilitas, MTC, wilayah, tenaga kerja, ekspor |
| `/tentang-kami`, `/hubungi-kami` | Profil dan kontak |
| `/login`, `/signup` | Autentikasi |

### 3.3 Frontend — dashboard (`/dashboard`, perlu login)

| Route | Isi |
| --- | --- |
| `/dashboard` | Ringkasan statistik |
| `/dashboard/survey/*` | Daftar survei, buat/edit, pending/approved/rejected, audit, trash, unggah massal, template & model kuesioner |
| `/dashboard/queue` | Antrean verifikasi |
| `/dashboard/services/*` | Layanan, kategori, unit geografis, MTC, jenis layanan, populasi target |
| `/dashboard/users/*` | Manajemen user, peran, riwayat login |
| `/dashboard/logs/*` | Log aktivitas, perubahan, error, impor/ekspor, verifikasi |
| `/dashboard/publikasi/*` | CMS publikasi (editor WYSIWYG Tiptap) |
| `/dashboard/konten/*` | Edit konten halaman situs |
| `/dashboard/indicators` | Indikator data sekunder |
| `/dashboard/map` | Peta internal |
| `/dashboard/help/*` | Panduan pengguna, panduan enumerator, DESDE-LTC, FAQ, dukungan |
| `/dashboard/settings` | Pengaturan |

Halaman pendukung lain: `/verification/*` (antrean, bukti, diskrepansi, riwayat) dan `/enumerators/*` (aktivitas, penugasan, performa).

### 3.4 Mobile

- Login dengan akun SURVEYOR
- Isi survei dinamis sesuai template dari backend, dengan skip logic dan percabangan (`lib/question-logic.ts`)
- Penyimpanan lokal SQLite dan antrean sinkronisasi saat offline (`services/syncQueue.ts`)
- Lihat daftar dan detail survei yang sudah dikirim

---

## 4. Prasyarat

| Kebutuhan | Versi |
| --- | --- |
| Python | 3.14+ |
| uv (package manager Python) | terbaru — `curl -LsSf https://astral.sh/uv/install.sh \| sh` |
| Node.js | 20 LTS atau lebih baru |
| npm | 10+ (project memakai npm 11) |
| MySQL | 8.x (hanya untuk production) |
| Git | — |

---

## 5. Menjalankan Backend

### 5.1 Instalasi

```bash
cd backend
uv sync                      # membuat .venv dan memasang dependensi
source .venv/bin/activate    # Windows: .venv\Scripts\activate
```

Tanpa uv:

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### 5.2 Konfigurasi environment

```bash
cp .env.example .env
```

Untuk development cukup:

```env
DJANGO_ENV=development
```

Dengan `DJANGO_ENV=development`, Django memakai `core/settings/development.py` (SQLite, `DEBUG=True`).

### 5.3 Database dan migrasi

```bash
python manage.py migrate
python manage.py createsuperuser
```

### 5.4 Jalankan server

```bash
python manage.py runserver              # http://127.0.0.1:8000
python manage.py runserver 0.0.0.0:8000 # agar bisa diakses dari HP/perangkat lain di jaringan yang sama
```

Cek:

- Admin Django: `http://127.0.0.1:8000/admin/`
- Contoh endpoint: `http://127.0.0.1:8000/v1/publications/`

### 5.5 Data awal (seed)

| Perintah | Fungsi |
| --- | --- |
| `python manage.py seed_data` | Data contoh DESDE-LTC (user, layanan, MTC, survei, log). Tambah `--clear` untuk mengosongkan dulu |
| `python manage.py seed_publications` | Publikasi awal. `--update` untuk menimpa yang ada |
| `python manage.py seed_site_pages` | Konten halaman situs. `--reset` untuk menimpa hasil edit |
| `python manage.py seed_dynamic_responses --count 50` | Respons survei dinamis acak (opsi `--template`, `--seed`, `--enumerator-count`, `--faskes-ratio`) |
| `python manage.py seed_100_variants` | Varian respons untuk pengujian alur |
| `python manage.py set_service_stopper_conditions` | Mengatur kondisi penghenti survei layanan |
| `python manage.py import_secondary_csv <file.csv> --name "Judul"` | Impor data sekunder (opsi `--slug`, `--source`, `--year`, `--description`) |

> **Perhatian:** `seed_data --clear` dan `seed_site_pages --reset` menghapus atau menimpa data. Backup `db.sqlite3` dulu.

### 5.6 Testing

```bash
python manage.py test                       # semua test
python manage.py test apps.survey           # satu app
python manage.py test apps.accounts.tests_rbac apps.accounts.tests_mixins   # RBAC
python manage.py test --verbosity=2
```

### 5.7 Perintah yang sering dipakai

```bash
python manage.py makemigrations       # setelah mengubah models.py
python manage.py migrate
python manage.py shell
python manage.py collectstatic        # production
uv add <paket>                        # tambah dependensi
```

---

## 6. Menjalankan Frontend

### 6.1 Instalasi

```bash
cd frontend
npm install
```

### 6.2 Konfigurasi environment

Buat `frontend/.env.local`:

```env
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000
```

Isi **tanpa** `/api` dan tanpa `/v1`. Proxy (`proxy.ts`) meneruskan `/api/v1/...` dari browser ke `${NEXT_PUBLIC_API_URL}/v1/...`, menambahkan header autentikasi dari cookie `access_token`, dan menambahkan trailing slash untuk Django. Jika variabel ini kosong, proxy jatuh ke `https://api.atlaskeswa.id` (production) — pastikan diisi saat development.

### 6.3 Jalankan

```bash
npm run dev            # http://localhost:3000
npm run dev:network    # bisa diakses dari perangkat lain (0.0.0.0)
npm run lint
```

### 6.4 Build production

```bash
npm run build
npm start              # atau: npm run start:network
```

Alternatif dengan PM2 dari root project (memakai `server.js` dan `ecosystem.config.js`; sesuaikan `cwd` di file tersebut dengan path server):

```bash
pm2 start ecosystem.config.js --env production
```

---

## 7. Database

### 7.1 Development — SQLite

- File: `backend/db.sqlite3`, otomatis dipakai bila `DJANGO_ENV=development`.
- Tidak perlu instalasi server database.
- Backup sederhana:

  ```bash
  cp backend/db.sqlite3 backend/db.sqlite3.bak-$(date +%d%m%Y)
  ```

- Reset total (data hilang):

  ```bash
  rm backend/db.sqlite3
  python manage.py migrate
  python manage.py createsuperuser
  ```

### 7.2 Production — MySQL

1. Buat database dan user:

   ```sql
   CREATE DATABASE atlaskes_survey CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE USER 'atlas'@'localhost' IDENTIFIED BY 'ganti-password';
   GRANT ALL PRIVILEGES ON atlaskes_survey.* TO 'atlas'@'localhost';
   FLUSH PRIVILEGES;
   ```

2. Isi `backend/.env`:

   ```env
   DJANGO_ENV=production
   DJANGO_SECRET_KEY=<hasil generate>
   DB_NAME=atlaskes_survey
   DB_USER=atlas
   DB_PASSWORD=ganti-password
   DB_HOST=localhost
   DB_PORT=3306
   ```

   Generate secret key:

   ```bash
   python -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"
   ```

   > `.env.example` masih menulis PostgreSQL dengan port 5432. Itu tidak sesuai: `production.py` memakai **MySQL** (port default 3306) lewat PyMySQL.

3. Migrasi dan static:

   ```bash
   python manage.py migrate
   python manage.py collectstatic --noinput
   ```

4. Tambahkan domain/IP server ke `ALLOWED_HOSTS` di `core/settings/production.py` bila berbeda.

### 7.3 Pindah data SQLite → MySQL

```bash
# di environment development (SQLite)
python manage.py dumpdata --natural-foreign --natural-primary \
  -e contenttypes -e auth.permission -e admin.logentry --indent 2 > data.json

# di environment production (MySQL), setelah migrate
python manage.py loaddata data.json
```

### 7.4 Model utama

| App | Model |
| --- | --- |
| accounts | `User`, `UserActivityLog` |
| directory | `Service`, `MainTypeOfCare`, `BasicStableInputsOfCare`, `TargetPopulation`, `ServiceType`, `KategoriLayanan`, `KategoriFasilitas` |
| survey | `SurveyTemplate`, `QuestionSection`, `Question`, `QuestionChoice`, `DynamicSurveyResponse`, `QuestionAnswer`, `Survey`, `SurveyAttachment`, `SurveyPhoto`, `SurveyAuditLog`, `GeographicUnit`, `TemporaryEditorAccess` |
| logs | `ActivityLog`, `VerificationLog`, `DataChangeLog`, `SystemError`, `ImportExportLog` |
| help | `HelpCategory`, `HelpArticle`, `FAQ`, `SupportTicket`, `SupportTicketReply` |
| secondary | `SecondaryDataset`, `SecondaryIndicator`, `KecamatanIndicatorValue` |
| settings | `SystemSettings` |
| publications | `Publication`, `SitePage` |

---

## 8. Menjalankan Mobile (opsional)

```bash
cd mobile
npm install
npm start              # Expo dev server; scan QR dengan Expo Go
npm run android        # build & jalankan di emulator/perangkat Android
```

Backend harus berjalan dengan `runserver 0.0.0.0:<port>`, dan HP serta komputer berada di jaringan Wi-Fi yang sama. Alamat IP backend diatur di konfigurasi mobile — lihat `mobile/MOBILE_SETUP.md`.

---

## 9. Urutan Cepat (Development)

Terminal 1 — backend:

```bash
cd backend
uv sync && source .venv/bin/activate
cp -n .env.example .env   # set DJANGO_ENV=development
python manage.py migrate
python manage.py createsuperuser   # sekali saja
python manage.py runserver
```

Terminal 2 — frontend:

```bash
cd frontend
npm install
echo "NEXT_PUBLIC_API_URL=http://127.0.0.1:8000" > .env.local
npm run dev
```

Buka `http://localhost:3000`, login di `/login` dengan akun superuser.

---

## 10. Troubleshooting

| Masalah | Penyebab / solusi |
| --- | --- |
| Frontend memanggil API production saat development | `NEXT_PUBLIC_API_URL` belum diisi di `.env.local`. Restart `npm run dev` setelah mengubah env |
| Error 404 dari API | Isi `NEXT_PUBLIC_API_URL` tanpa `/api` atau `/v1` |
| `ValueError: DJANGO_SECRET_KEY environment variable is required` | `DJANGO_ENV=production` tanpa secret key. Untuk lokal set `DJANGO_ENV=development` |
| `django.db.utils.OperationalError` di production | Cek kredensial `DB_*` di `.env` dan pastikan MySQL berjalan |
| Gambar dari backend tidak tampil di Next.js | Host belum ada di `images.remotePatterns` pada `next.config.ts` |
| HP tidak bisa mengakses backend | Jalankan `runserver 0.0.0.0:<port>`, cek firewall dan IP di konfigurasi mobile |
| Error `no such table` | Belum `python manage.py migrate` |
| Peringatan "multiple lockfiles" di Next.js | Sudah ditangani `turbopack.root` di `next.config.ts`; hapus lockfile liar di folder induk bila masih muncul |
