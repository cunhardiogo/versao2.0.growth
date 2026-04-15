/**
 * Cria usuários dos clientes no Supabase Auth + profiles
 * Uso: node scripts/create-client-users.mjs
 *
 * Requer: SUPABASE_SERVICE_KEY e VITE_SUPABASE_URL no .env
 */

import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __dir = dirname(fileURLToPath(import.meta.url))
const envPath = join(__dir, '..', '.env')

// Parse .env manualmente
const env = Object.fromEntries(
  readFileSync(envPath, 'utf8')
    .split('\n')
    .filter(l => l.includes('=') && !l.startsWith('#'))
    .map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()] })
)

const SUPABASE_URL = env['VITE_SUPABASE_URL']
const SERVICE_KEY  = env['SUPABASE_SERVICE_KEY']
const PASSWORD     = 'Mindor2026'

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('Faltando VITE_SUPABASE_URL ou SUPABASE_SERVICE_KEY no .env')
  process.exit(1)
}

const supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

// Lista de clientes: name = nome exato na tabela clients, slug = username de login
const CLIENTS = [
  { name: '2M',             slug: '2m' },
  { name: 'AF SELECT',      slug: 'afselect' },
  { name: 'BIEL DAS MARCAS', slug: 'bieldasmarcas' },
  { name: 'BIEL DOS IPHONES', slug: 'bieldosiphones' },
  { name: 'BL',             slug: 'bl' },
  { name: 'CHEFAO',         slug: 'chefao' },
  { name: 'DECK OUTLET',    slug: 'deckoutlet' },
  { name: 'DEYSE IPHONES',  slug: 'deyseiphones' },
  { name: 'DEYSE LUPAS',    slug: 'deyselupas' },
  { name: 'DICHAVA MOTO',   slug: 'dichavamoto' },
  { name: 'FV',             slug: 'fv' },
  { name: 'GABR',           slug: 'gabr' },
  { name: 'GG IMPORTS',     slug: 'ggimports' },
  { name: 'GLOW STORE',     slug: 'glowstore' },
  { name: 'GR IMPORTS',     slug: 'grimports' },
  { name: 'GRD',            slug: 'grd' },
  { name: 'GRECCO',         slug: 'grecco' },
  { name: 'GRIFES STORE',   slug: 'grifesstore' },
  { name: 'GROW FOR GIRL',  slug: 'growforgirl' },
  { name: 'JOGADOR CARO',   slug: 'jogadorcaro' },
  { name: 'JOGADOR KIDS',   slug: 'jogadorkids' },
  { name: 'JOIA RARA',      slug: 'joiara' },
  { name: 'KAMIKASE',       slug: 'kamikase' },
  { name: 'KJ',             slug: 'kj' },
  { name: 'LIMAO',          slug: 'limao' },
  { name: 'LOPES STORE',    slug: 'lopesstore' },
  { name: 'MAGNATA',        slug: 'magnata' },
  { name: 'MUNDO PHONE',    slug: 'mundophone' },
  { name: 'NEW IMPORTS',    slug: 'newimports' },
  { name: 'NM',             slug: 'nm' },
  { name: 'QUEIROZ COMP.',  slug: 'queirozcomp' },
  { name: 'RV',             slug: 'rv' },
  { name: 'STATUS',         slug: 'status' },
  { name: 'STOP CAR',       slug: 'stopcar' },
  { name: 'THEO',           slug: 'theo' },
  { name: 'UNI. EQUESTRE',  slug: 'uniequestre' },
  { name: 'VILA D JHONY',   slug: 'viladjhony' },
  { name: 'VITORIOSO 18K',  slug: 'vitorioso18k' },
]

// Busca todos os clients do Supabase de uma vez
async function fetchClients() {
  const { data, error } = await supabase.from('clients').select('id, name')
  if (error) throw new Error('Erro ao buscar clients: ' + error.message)
  return data
}

async function run() {
  console.log('Buscando clientes no Supabase...')
  const dbClients = await fetchClients()

  const results = { ok: [], skipped: [], errors: [] }

  for (const entry of CLIENTS) {
    const email = `${entry.slug}@mindorgrowth.com`

    // Encontra o client_id pelo nome (case-insensitive)
    const match = dbClients.find(
      c => c.name?.toUpperCase().trim() === entry.name.toUpperCase().trim()
    )
    const clientId = match?.id ?? null

    if (!clientId) {
      console.warn(`  [WARN] Cliente não encontrado na tabela clients: "${entry.name}"`)
    }

    // Cria o usuário no Auth
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email,
      password: PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: entry.name },
    })

    if (authError) {
      if (authError.message.includes('already been registered') || authError.message.includes('already exists')) {
        console.log(`  [SKIP] ${entry.name} (${email}) — já existe`)
        results.skipped.push(entry.name)
        continue
      }
      console.error(`  [ERROR] ${entry.name}: ${authError.message}`)
      results.errors.push({ name: entry.name, error: authError.message })
      continue
    }

    const userId = authData.user.id

    // Upsert no profiles
    const { error: profileError } = await supabase.from('profiles').upsert({
      id: userId,
      full_name: entry.name,
      role: 'client',
      client_id: clientId,
    })

    if (profileError) {
      console.error(`  [ERROR] Profile de ${entry.name}: ${profileError.message}`)
      results.errors.push({ name: entry.name, error: profileError.message })
      continue
    }

    console.log(`  [OK] ${entry.name} → ${email}${clientId ? '' : ' (sem client_id)'}`)
    results.ok.push(entry.name)
  }

  console.log('\n--- Resumo ---')
  console.log(`Criados:  ${results.ok.length}`)
  console.log(`Já existiam: ${results.skipped.length}`)
  console.log(`Erros:    ${results.errors.length}`)
  if (results.errors.length) {
    results.errors.forEach(e => console.log(`  - ${e.name}: ${e.error}`))
  }
}

run().catch(err => { console.error(err); process.exit(1) })
