import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

/**
 * Script pengaturan otomatis Supabase Auth untuk fitur reset password.
 *
 * Pakai (dari root project):
 *   SUPABASE_ACCESS_TOKEN=sbp_xxx node product-backend-server/scripts/setup-supabase-auth.mjs
 * atau dari folder product-fe:
 *   SUPABASE_ACCESS_TOKEN=sbp_xxx npm run setup:auth
 */

const token = process.env.SUPABASE_ACCESS_TOKEN
if (!token) {
  console.error(
    'Set SUPABASE_ACCESS_TOKEN dulu.\n' +
      'Buat di: https://supabase.com/dashboard/account/tokens',
  )
  process.exit(1)
}

async function readEnv(key) {
  const candidates = [
    join(process.cwd(), '.env'),
    resolve(import.meta.dirname, '../../product-fe/.env'),
    resolve(import.meta.dirname, '../.env'),
  ]
  for (const p of candidates) {
    try {
      const raw = await readFile(p, 'utf8')
      const match = raw.match(new RegExp(`^${key}=(.*)$`, 'm'))
      if (match?.[1]?.trim()) return match[1].trim()
    } catch {}
  }
  return null
}

function projectRefFromUrl(url) {
  if (!url) return null
  const m = url.match(/https:\/\/([^.]+)\.supabase\.co/)
  return m?.[1] ?? null
}

const siteUrl =
  process.env.SITE_URL || 'https://putrabengawanfrozenfood.vercel.app'

const projectRef =
  process.env.SUPABASE_PROJECT_REF ||
  projectRefFromUrl(await readEnv('VITE_SUPABASE_URL'))

if (!projectRef) {
  console.error(
    'Tidak menemukan project ref. Set SUPABASE_PROJECT_REF=xxxx di environment.',
  )
  process.exit(1)
}

const apiBase = `https://api.supabase.com/v1/projects/${projectRef}/config/auth`
const headers = {
  Authorization: `Bearer ${token}`,
  'Content-Type': 'application/json',
}

const wantedRedirects = [
  `${siteUrl}/admin/reset-password`,
  'http://localhost:5173/admin/reset-password',
  ...(process.env.EXTRA_REDIRECT_URLS
    ? process.env.EXTRA_REDIRECT_URLS.split(',').map((s) => s.trim())
    : []),
].filter(Boolean)

console.log(`Project ref : ${projectRef}`)
console.log(`Site URL    : ${siteUrl}`)
console.log(`Redirect    : ${wantedRedirects.join(', ')}`)

const getRes = await fetch(apiBase, { headers })
if (!getRes.ok) {
  console.error(`Gagal membaca config auth (${getRes.status}):`, await getRes.text())
  process.exit(1)
}
const current = await getRes.json()

const existing = (current.uri_allow_list ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)
const merged = Array.from(new Set([...existing, ...wantedRedirects]))

const payload = {
  site_url: siteUrl,
  uri_allow_list: merged.join(','),
}

const smtpKeys = {
  SMTP_HOST: 'smtp_host',
  SMTP_PORT: 'smtp_port',
  SMTP_USER: 'smtp_user',
  SMTP_PASS: 'smtp_pass',
  SMTP_SENDER_EMAIL: 'smtp_admin_email',
  SMTP_SENDER_NAME: 'smtp_sender_name',
}
let smtpConfigured = false
for (const [envKey, apiKey] of Object.entries(smtpKeys)) {
  const value = process.env[envKey]
  if (value) {
    payload[apiKey] = value
    smtpConfigured = true
  }
}

const patchRes = await fetch(apiBase, {
  method: 'PATCH',
  headers,
  body: JSON.stringify(payload),
})

if (!patchRes.ok) {
  console.error(`Gagal update config auth (${patchRes.status}):`, await patchRes.text())
  process.exit(1)
}

const updated = await patchRes.json()
console.log('✓ Auth config updated.')
console.log(`  site_url      : ${updated.site_url}`)
console.log(`  uri_allow_list: ${updated.uri_allow_list}`)
console.log(`  smtp          : ${smtpConfigured ? 'dikonfigurasi' : 'tidak diubah (pakai default Supabase)'}`)
