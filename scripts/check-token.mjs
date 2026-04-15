/**
 * Verifica o token Meta atual e guia a criação do System User Token.
 *
 * Uso:
 *   node scripts/check-token.mjs
 *
 * Variáveis de ambiente (lê do .env automaticamente):
 *   META_TOKEN ou VITE_META_ACCESS_TOKEN
 */

import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __dirname = dirname(fileURLToPath(import.meta.url))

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

const TOKEN = process.env.META_TOKEN || process.env.VITE_META_ACCESS_TOKEN

if (!TOKEN) {
  console.error('Erro: META_TOKEN ou VITE_META_ACCESS_TOKEN não definido')
  process.exit(1)
}

const REQUIRED_PERMISSIONS = [
  'ads_read',
  'instagram_basic',
  'instagram_manage_insights',
  'pages_show_list',
  'pages_read_engagement',
]

async function main() {
  console.log('\nVerificando token Meta...\n')

  // debug_token
  const url = new URL('https://graph.facebook.com/v19.0/debug_token')
  url.searchParams.set('input_token', TOKEN)
  url.searchParams.set('access_token', TOKEN)

  const res = await fetch(url.toString())
  const json = await res.json()

  if (json.error) {
    console.error('Token inválido:', json.error.message)
    process.exit(1)
  }

  const data = json.data

  // Tipo e validade
  const isExpired = data.is_expired ?? !data.is_valid
  const expiresAt = data.expires_at ? new Date(data.expires_at * 1000) : null
  const now = new Date()
  const daysLeft = expiresAt ? Math.ceil((expiresAt - now) / 86400000) : null

  console.log('Token Info')
  console.log('─'.repeat(50))
  console.log(`  Tipo:      ${data.type}`)
  console.log(`  App ID:    ${data.app_id}`)
  console.log(`  User ID:   ${data.user_id}`)
  console.log(`  Válido:    ${data.is_valid ? 'SIM' : 'NÃO'}`)

  if (expiresAt) {
    const expiryStr = expiresAt.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
    const status = isExpired ? 'EXPIRADO' : daysLeft <= 7 ? `CRÍTICO (${daysLeft}d)` : daysLeft <= 30 ? `ATENÇÃO (${daysLeft}d)` : `OK (${daysLeft} dias)`
    console.log(`  Expira em: ${expiryStr} — ${status}`)
  } else {
    console.log(`  Expira em: Nunca (token permanente)`)
  }

  // Permissões
  const granted = (data.scopes ?? [])
  console.log('\nPermissões')
  console.log('─'.repeat(50))

  let allOk = true
  for (const perm of REQUIRED_PERMISSIONS) {
    const ok = granted.includes(perm)
    if (!ok) allOk = false
    console.log(`  ${ok ? '✓' : '✗'} ${perm}`)
  }

  const extra = granted.filter(p => !REQUIRED_PERMISSIONS.includes(p))
  if (extra.length) console.log(`\n  Outras: ${extra.join(', ')}`)

  if (!allOk) {
    console.log('\n  AVISO: algumas permissões obrigatórias estão faltando.')
  }

  // Guia System User Token
  const needsSystemToken = data.type !== 'SYSTEM_USER' || daysLeft !== null
  if (needsSystemToken) {
    console.log('\n')
    console.log('═'.repeat(60))
    console.log('  COMO CRIAR UM SYSTEM USER TOKEN (permanente)')
    console.log('═'.repeat(60))
    console.log(`
  Este token é pessoal e expira. Para produção, crie um token
  de System User que não expira:

  PASSO 1 — Criar System User
    1. Acesse business.facebook.com
    2. Menu > Users > System Users
    3. Clique "Add" → nome: "Mindor Growth Portal" → role: Admin

  PASSO 2 — Atribuir ativos
    1. Clique no System User criado > "Add Assets"
    2. Ad Accounts: selecionar todas as 38 contas → permissão "Analyze"
    3. Pages: selecionar todas as pages dos clientes → "Analyze"

  PASSO 3 — Gerar token
    1. Clique "Generate New Token"
    2. App: selecione o app da Mindor
    3. Permissões obrigatórias:
       ${REQUIRED_PERMISSIONS.map(p => `- ${p}`).join('\n       ')}
    4. Copie o token gerado (não expira)

  PASSO 4 — Atualizar .env
    Substitua VITE_META_ACCESS_TOKEN no .env pelo novo token.
    Atualize também no n8n Credentials Manager.

  PASSO 5 — Verificar
    node scripts/check-token.mjs
`)
  } else {
    console.log('\n  Token é System User e permanente. Nenhuma acao necessária.')
  }
}

main().catch(err => {
  console.error('Erro:', err.message)
  process.exit(1)
})
