/**
 * Script de seed: cria 38 usuários no Supabase Auth e vincula ao client_id.
 *
 * Uso:
 *   node scripts/seed-users.mjs
 *
 * Requer variáveis de ambiente:
 *   SUPABASE_URL      — URL do projeto Supabase
 *   SUPABASE_SERVICE_KEY — Service role key (dashboard > Settings > API)
 *
 * Formato do CSV esperado em scripts/clients.csv:
 *   client_id,name,email,password
 *   uuid-aqui,Bela Forma Studio,belaforma@email.com,senha123
 *   ...
 *
 * Se o arquivo CSV não existir, o script imprime um template e sai.
 */

import { createClient } from '@supabase/supabase-js'
import { readFileSync, existsSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const CSV_PATH = join(__dirname, 'clients.csv')

const SUPABASE_URL = process.env.SUPABASE_URL
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY

if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  console.error('Erro: defina SUPABASE_URL e SUPABASE_SERVICE_KEY como variáveis de ambiente.')
  console.error('Exemplo: SUPABASE_URL=https://xxx.supabase.co SUPABASE_SERVICE_KEY=eyJ... node scripts/seed-users.mjs')
  process.exit(1)
}

if (!existsSync(CSV_PATH)) {
  console.log('Arquivo scripts/clients.csv não encontrado. Crie-o com o formato:\n')
  console.log('client_id,name,email,password')
  console.log('<uuid-do-supabase>,Nome do Cliente,email@cliente.com,senhaForte123')
  console.log('\nOs client_id devem ser os IDs da tabela clients já existente no Supabase.')
  process.exit(1)
}

// Usa service role para criar usuários (bypassa RLS)
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
})

function parseCSV(content) {
  const lines = content.trim().split('\n')
  const headers = lines[0].split(',').map(h => h.trim())
  return lines.slice(1).map(line => {
    const values = line.split(',').map(v => v.trim())
    return Object.fromEntries(headers.map((h, i) => [h, values[i]]))
  }).filter(row => row.client_id && row.email)
}

async function createUser(row) {
  const { client_id, name, email, password } = row

  // 1. Criar usuário no Auth
  const { data: authData, error: authError } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { client_id, full_name: name }
  })

  if (authError) {
    if (authError.message.includes('already been registered')) {
      console.log(`  ↳ ${email} — já existe, pulando`)
      return { skipped: true }
    }
    throw new Error(`Auth error para ${email}: ${authError.message}`)
  }

  const userId = authData.user.id

  // 2. O trigger on_auth_user_created cria o profile automaticamente.
  // Se não tiver trigger, criar manualmente:
  const { error: profileError } = await supabase
    .from('profiles')
    .upsert({
      id: userId,
      client_id,
      full_name: name,
      role: 'client'
    }, { onConflict: 'id' })

  if (profileError) {
    console.warn(`  ↳ Aviso ao criar profile para ${email}: ${profileError.message}`)
  }

  return { created: true, userId }
}

async function main() {
  const content = readFileSync(CSV_PATH, 'utf-8')
  const rows = parseCSV(content)

  console.log(`\nSeed de usuários — ${rows.length} registros encontrados\n`)
  console.log('─'.repeat(60))

  let created = 0, skipped = 0, failed = 0

  for (const row of rows) {
    process.stdout.write(`${row.name} (${row.email})... `)
    try {
      const result = await createUser(row)
      if (result.skipped) {
        console.log('ignorado')
        skipped++
      } else {
        console.log(`criado (${result.userId})`)
        created++
      }
    } catch (err) {
      console.log(`ERRO: ${err.message}`)
      failed++
    }

    // Delay para evitar rate limit do Supabase Auth
    await new Promise(r => setTimeout(r, 300))
  }

  console.log('─'.repeat(60))
  console.log(`\nResumo: ${created} criados | ${skipped} ignorados | ${failed} erros\n`)
}

main().catch(err => {
  console.error('Erro fatal:', err.message)
  process.exit(1)
})
