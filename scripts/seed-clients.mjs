/**
 * Seed da tabela clients via Meta API.
 *
 * Uso:
 *   node scripts/seed-clients.mjs
 *
 * Requer variáveis de ambiente (ou define direto abaixo):
 *   META_TOKEN        — token de acesso Meta (do .env: VITE_META_ACCESS_TOKEN)
 *   SUPABASE_URL      — URL do projeto Supabase
 *   SUPABASE_SERVICE_KEY — Service role key
 *
 * O que o script faz:
 *   1. Chama GET /me/adaccounts para listar todas as contas acessíveis
 *   2. Faz upsert na tabela clients (conflict on act_id)
 *   3. Tenta mapear ig_user_id via Page vinculada (opcional)
 */

import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __dirname = dirname(fileURLToPath(import.meta.url))

// Lê do .env se variáveis não estiverem definidas
function loadEnv() {
  try {
    const envPath = join(__dirname, '..', '.env')
    const lines = readFileSync(envPath, 'utf-8').split('\n')
    for (const line of lines) {
      const [key, ...rest] = line.split('=')
      if (key && rest.length && !process.env[key.trim()]) {
        process.env[key.trim()] = rest.join('=').trim()
      }
    }
  } catch {}
}

loadEnv()

const META_TOKEN = process.env.META_TOKEN || process.env.VITE_META_ACCESS_TOKEN
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY || process.env.VITE_SUPABASE_ANON_KEY

if (!META_TOKEN || !SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  console.error('Faltam variáveis: META_TOKEN, SUPABASE_URL, SUPABASE_SERVICE_KEY')
  process.exit(1)
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
})

async function metaGet(path, params = {}) {
  const url = new URL(`https://graph.facebook.com/v19.0${path}`)
  url.searchParams.set('access_token', META_TOKEN)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  const res = await fetch(url.toString())
  const json = await res.json()
  if (json.error) throw new Error(`Meta API: ${json.error.message}`)
  return json
}

// Pagina todos os resultados de um endpoint
async function metaGetAll(path, params = {}) {
  let all = []
  let data = await metaGet(path, { ...params, limit: 200 })
  all = all.concat(data.data ?? [])
  while (data.paging?.next) {
    const url = new URL(data.paging.next)
    const after = url.searchParams.get('after')
    data = await metaGet(path, { ...params, limit: 200, after })
    all = all.concat(data.data ?? [])
  }
  return all
}

function slugify(name) {
  return name
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

async function main() {
  console.log('\nSeed de clients via Meta API\n' + '─'.repeat(50))

  // 1. Buscar todas as ad accounts acessíveis
  console.log('Buscando contas de anúncio...')
  const accounts = await metaGetAll('/me/adaccounts', {
    fields: 'id,name,account_status,currency'
  })
  console.log(`  → ${accounts.length} contas encontradas\n`)

  // Status mapping: 1=ACTIVE, 2=DISABLED, 3=UNSETTLED(irregular)
  // account_status: 1=Active, 2=Disabled, 3=Unsettled, 7=Pending_Risk_Review
  const STATUS_MAP = { 1: 1, 2: 2, 3: 3, 7: 3 }

  let inserted = 0, updated = 0, failed = 0

  for (const account of accounts) {
    const actId = account.id.startsWith('act_') ? account.id : `act_${account.id}`
    const status = STATUS_MAP[account.account_status] ?? 3
    const name = account.name
    const slug = slugify(name)

    process.stdout.write(`${name} (${actId})... `)

    const { error } = await supabase.from('clients').upsert({
      act_id: actId,
      name,
      slug,
      status,
    }, { onConflict: 'act_id', ignoreDuplicates: false })

    if (error) {
      console.log(`ERRO: ${error.message}`)
      failed++
    } else {
      console.log('ok')
      inserted++
    }

    await new Promise(r => setTimeout(r, 100))
  }

  console.log('─'.repeat(50))
  console.log(`\nResumo: ${inserted} inseridos/atualizados | ${failed} erros`)
  console.log('\nPróximo passo: preencher ig_user_id rodando scripts/map-instagram.mjs\n')
}

main().catch(err => {
  console.error('Erro fatal:', err.message)
  process.exit(1)
})
