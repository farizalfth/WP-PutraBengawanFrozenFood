# Putra Bengawan Frozen Food

Struktur repo:

```text
Frozen Food/
  product-fe/                # Frontend React + TypeScript + Vite
  product-backend-server/    # Backend Supabase (migrations + scripts)
  docs/                      # Dokumentasi/novelty
```

## Frontend (`product-fe`)

```bash
cd product-fe
npm install
cp .env.example .env   # isi VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY
npm run dev
```

Build:
```bash
cd product-fe
npm run build
```

## Backend/Supabase (`product-backend-server`)

- Migrasi SQL: `product-backend-server/supabase/migrations/`
- File gabungan 0011–0014: `product-backend-server/supabase/apply-0011-0014.sql`
- Panduan: `product-backend-server/supabase/README.md`

Push migrasi (setelah `npx supabase login` + link project):
```bash
cd product-backend-server
npx supabase db push --linked
```

Jika migrasi 0001–0010 sudah pernah dijalankan manual, jalankan `supabase/apply-0011-0014.sql` lewat Supabase SQL Editor, atau repair riwayat migrasi lalu `db push`.

## Catatan Deploy
- Vercel: set **Root Directory** ke `product-fe`.
- Env frontend tetap di `product-fe/.env` (lihat `.env.example`).
