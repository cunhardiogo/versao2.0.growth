/**
 * Aplica a migration de RLS via Supabase Management API.
 *
 * Uso:
 *   SUPABASE_ACCESS_TOKEN=sbp_xxx node scripts/apply-rls.mjs
 *
 * Como gerar o token:
 *   supabase.com/dashboard/account/tokens → "Generate new token"
 */

import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __dir = dirname(fileURLToPath(import.meta.url))

const PROJECT_REF = 'gvixpyundmdzogyfszzd'
const TOKEN = process.env.SUPABASE_ACCESS_TOKEN

if (!TOKEN) {
  console.error('Erro: SUPABASE_ACCESS_TOKEN não definido.')
  console.error('Gere em: https://supabase.com/dashboard/account/tokens')
  console.error('Uso: SUPABASE_ACCESS_TOKEN=sbp_xxx node scripts/apply-rls.mjs')
  process.exit(1)
}

const sql = readFileSync(join(__dir, 'rls-migration.sql'), 'utf8')

console.log(`Aplicando RLS no projeto ${PROJECT_REF}...`)

const res = await fetch(`https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`, {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${TOKEN}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({ query: sql }),
})

const body = await res.json().catch(() => res.text())

if (!res.ok) {
  console.error('Falha:', res.status, JSON.stringify(body, null, 2))
  process.exit(1)
}

console.log('RLS aplicado com sucesso.')
console.log(JSON.stringify(body, null, 2))
