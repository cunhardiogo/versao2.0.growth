/**
 * Gera scripts/clients.csv a partir da tabela clients no Supabase.
 *
 * O CSV gerado tem: client_id (UUID), name, email, password
 * Você preenche email e password para cada cliente, depois roda seed-users.mjs.
 *
 * Uso:
 *   node scripts/generate-clients-csv.mjs
 *
 * Variáveis de ambiente necessárias (lê do .env automaticamente):
 *   SUPABASE_URL         — URL do projeto Supabase
 *   SUPABASE_SERVICE_KEY — service role key
 *
 * Flags opcionais:
 *   --overwrite          — sobrescreve clients.csv se já existir
 */

import { readFileSync, writeFileSync, existsSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const CSV_PATH = join(__dirname, 'clients.csv')

// ── env ──────────────────────────────────────────────────────────────────────

function loadEnv() {
  try {
    const lines = readFileSync(join(__dirname, '..', '.env'), 'utf-8').split('\n')
    for (const line of lines) {
      const [key, ...rest] = line.split('=')
      if (key?.trim() && rest.length && !process.env[key.trim()]) {
        process.env[key.trim()] = rest.join('=').trim()
      }
    }
  } catch {}
}
loadEnv()

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY

if (!SUPABASE_URL) { console.error('Erro: SUPABASE_URL não definido'); process.exit(1) }
if (!SUPABASE_SERVICE_KEY) {
  console.error('Erro: SUPABASE_SERVICE_KEY não definido')
  console.error('Adicione no .env: SUPABASE_SERVICE_KEY=eyJ...')
  console.error('Encontre em: Supabase Dashboard > Settings > API > service_role key')
  process.exit(1)
}

// ── main ──────────────────────────────────────────────────────────────────────

async function main() {
  const overwrite = process.argv.includes('--overwrite')

  if (existsSync(CSV_PATH) && !overwrite) {
    console.log(`clients.csv já existe em ${CSV_PATH}`)
    console.log('Use --overwrite para regenerar.')
    process.exit(0)
  }

  const res = await fetch(`${SUPABASE_URL}/rest/v1/clients?select=id,name,slug&status=in.(1,3)&order=name`, {
    headers: {
      'apikey': SUPABASE_SERVICE_KEY,
      'Authorization': `Bearer ${SUPABASE_SERVICE_KEY}`,
    },
  })

  if (!res.ok) {
    console.error('Erro ao buscar clientes:', await res.text())
    process.exit(1)
  }

  const clients = await res.json()
  console.log(`\n${clients.length} clientes encontrados no Supabase\n`)

  // Cabeçalho + uma linha por cliente
  const lines = ['client_id,name,email,password']
  for (const c of clients) {
    const slug = c.slug ?? c.name.toLowerCase().replace(/[^a-z0-9]/g, '')
    const placeholderEmail = `${slug}@mindor.com.br`
    const placeholderPassword = `Mindor@${Math.random().toString(36).slice(2, 8).toUpperCase()}`
    lines.push(`${c.id},${c.name},${placeholderEmail},${placeholderPassword}`)
  }

  writeFileSync(CSV_PATH, lines.join('\n') + '\n', 'utf-8')
  console.log(`CSV gerado: ${CSV_PATH}`)
  console.log()
  console.log('IMPORTANTE:')
  console.log('  1. Abra o arquivo e defina o email real de cada cliente')
  console.log('  2. As senhas foram geradas aleatoriamente — anote ou troque')
  console.log('  3. Depois rode: node scripts/seed-users.mjs')
  console.log()
  console.log('Preview (5 primeiros):')
  lines.slice(1, 6).forEach(l => console.log(' ', l))
}

main().catch(err => {
  console.error('Erro fatal:', err.message)
  process.exit(1)
})
