# Product Backend (Supabase)

Folder ini berisi aset backend berbasis Supabase.

- `supabase/migrations/` — migrasi SQL urut.
- `supabase/apply-0011-0014.sql` — gabungan migrasi 0011–0014 (untuk SQL Editor).
- `supabase/README.md` — panduan setup.
- `scripts/` — script utilitas (`setup-supabase-auth.mjs`, `migrate.mjs`).

Jalankan command Supabase dari folder ini:
```bash
npx supabase login
npx supabase link --project-ref <PROJECT_REF>
npx supabase db push --linked
```
