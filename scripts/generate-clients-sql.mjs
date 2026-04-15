/**
 * Gera SQL de INSERT para a tabela clients a partir da Meta API.
 * Cole o SQL gerado no Supabase SQL Editor e execute.
 *
 * Uso: node scripts/generate-clients-sql.mjs > scripts/seed-clients.sql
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
      if (key && rest.length && !process.env[key.trim()]) {
        process.env[key.trim()] = rest.join('=').trim()
      }
    }
  } catch {}
}

loadEnv()

const META_TOKEN = process.env.META_TOKEN || process.env.VITE_META_ACCESS_TOKEN

function slugify(name) {
  return name
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60)
}

function escape(str) {
  return str.replace(/'/g, "''")
}

async function main() {
  const url = new URL('https://graph.facebook.com/v19.0/me/adaccounts')
  url.searchParams.set('fields', 'id,name,account_status,currency')
  url.searchParams.set('limit', '200')
  url.searchParams.set('access_token', META_TOKEN)

  const res = await fetch(url.toString())
  const json = await res.json()
  if (json.error) throw new Error(json.error.message)

  const accounts = json.data ?? []
  const STATUS_MAP = { 1: 1, 2: 2, 3: 3, 7: 3 }

  const lines = [
    '-- Seed: clients from Meta API',
    `-- Gerado em: ${new Date().toISOString()}`,
    `-- Total: ${accounts.length} contas`,
    '',
    'INSERT INTO clients (act_id, name, slug, status)',
    'VALUES',
  ]

  const values = accounts.map((acc, i) => {
    const actId = acc.id.startsWith('act_') ? acc.id : `act_${acc.id}`
    const name = escape(acc.name)
    const slug = escape(slugify(acc.name) + '-' + actId.slice(-6))
    const status = STATUS_MAP[acc.account_status] ?? 3
    const comma = i < accounts.length - 1 ? ',' : ''
    return `  ('${actId}', '${name}', '${slug}', ${status})${comma}`
  })

  lines.push(...values)
  lines.push('ON CONFLICT (act_id) DO UPDATE SET')
  lines.push('  name = EXCLUDED.name,')
  lines.push('  status = EXCLUDED.status;')
  lines.push('')
  lines.push(`SELECT count(*) AS total_clients FROM clients;`)

  console.log(lines.join('\n'))
}

main().catch(err => {
  process.stderr.write('Erro: ' + err.message + '\n')
  process.exit(1)
})
