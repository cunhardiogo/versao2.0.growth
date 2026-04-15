/**
 * Atualiza emails dos usuários no Supabase Auth: remove hífens.
 * Ex: biel-das-marcas@mindor.com.br → bieldasmarcas@mindor.com.br
 *
 * Uso: node scripts/update-user-emails.mjs
 * Requer: VITE_SUPABASE_URL e SUPABASE_SERVICE_KEY no .env
 */

import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __dir = dirname(fileURLToPath(import.meta.url))
const envPath = join(__dir, '..', '.env')

const env = Object.fromEntries(
  readFileSync(envPath, 'utf8')
    .split('\n')
    .filter(l => l.includes('=') && !l.startsWith('#'))
    .map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()] })
)

const SUPABASE_URL = env['VITE_SUPABASE_URL']
const SERVICE_KEY  = env['SUPABASE_SERVICE_KEY']

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('Faltando VITE_SUPABASE_URL ou SUPABASE_SERVICE_KEY no .env')
  process.exit(1)
}

const supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

// Mapeamento: email antigo → email novo
const EMAIL_UPDATES = [
  ['af-select@mindor.com.br',       'afselect@mindor.com.br'],
  ['biel-das-marcas@mindor.com.br', 'bieldasmarcas@mindor.com.br'],
  ['biel-dos-iphones@mindor.com.br','bieldosiphones@mindor.com.br'],
  ['deck-outlet@mindor.com.br',     'deckoutlet@mindor.com.br'],
  ['deyse-iphones@mindor.com.br',   'deyseiphones@mindor.com.br'],
  ['deyse-lupas@mindor.com.br',     'deyselupas@mindor.com.br'],
  ['dichava-moto@mindor.com.br',    'dichavamoto@mindor.com.br'],
  ['gg-imports@mindor.com.br',      'ggimports@mindor.com.br'],
  ['glow-store@mindor.com.br',      'glowstore@mindor.com.br'],
  ['gr-imports@mindor.com.br',      'grimports@mindor.com.br'],
  ['grifes-store@mindor.com.br',    'grifesstore@mindor.com.br'],
  ['grow-for-girl@mindor.com.br',   'growforgirl@mindor.com.br'],
  ['jogador-caro@mindor.com.br',    'jogadorcaro@mindor.com.br'],
  ['jogador-kids@mindor.com.br',    'jogadorkids@mindor.com.br'],
  ['joia-rara@mindor.com.br',       'joiara@mindor.com.br'],
  ['lopes-store@mindor.com.br',     'lopesstore@mindor.com.br'],
  ['mundo-phone@mindor.com.br',     'mundophone@mindor.com.br'],
  ['new-imports@mindor.com.br',     'newimports@mindor.com.br'],
  ['queiroz-comp@mindor.com.br',    'queirozcomp@mindor.com.br'],
  ['stop-car@mindor.com.br',        'stopcar@mindor.com.br'],
  ['uni-equestre@mindor.com.br',    'uniequestre@mindor.com.br'],
  ['vila-d-jhony@mindor.com.br',    'viladjhony@mindor.com.br'],
  ['vitorioso-18k@mindor.com.br',   'vitorioso18k@mindor.com.br'],
]

async function run() {
  // Busca todos os usuários do Auth
  const { data: { users }, error: listError } = await supabase.auth.admin.listUsers({ perPage: 200 })
  if (listError) { console.error('Erro ao listar usuários:', listError.message); process.exit(1) }

  const userByEmail = Object.fromEntries(users.map(u => [u.email, u]))

  const results = { ok: [], skipped: [], errors: [] }

  for (const [oldEmail, newEmail] of EMAIL_UPDATES) {
    const user = userByEmail[oldEmail]

    if (!user) {
      console.log(`  [SKIP] ${oldEmail} — não encontrado`)
      results.skipped.push(oldEmail)
      continue
    }

    const { error } = await supabase.auth.admin.updateUserById(user.id, { email: newEmail })
    if (error) {
      console.error(`  [ERROR] ${oldEmail} → ${newEmail}: ${error.message}`)
      results.errors.push({ old: oldEmail, error: error.message })
      continue
    }

    console.log(`  [OK] ${oldEmail} → ${newEmail}`)
    results.ok.push(newEmail)
  }

  console.log('\n--- Resumo ---')
  console.log(`Atualizados: ${results.ok.length}`)
  console.log(`Não encontrados: ${results.skipped.length}`)
  console.log(`Erros: ${results.errors.length}`)
  if (results.errors.length) {
    results.errors.forEach(e => console.log(`  - ${e.old}: ${e.error}`))
  }
}

run().catch(err => { console.error(err); process.exit(1) })
