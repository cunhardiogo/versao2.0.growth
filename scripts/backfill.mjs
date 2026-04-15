/**
 * Backfill standalone — sem n8n.
 *
 * O que faz:
 *   - 90 dias de Meta Ads (account insights + campaign insights) para todos os clientes
 *   - 30 dias de Instagram (profile insights + posts) para clientes com ig_user_id
 *
 * Uso:
 *   node scripts/backfill.mjs
 *
 * Variáveis de ambiente necessárias (lê do .env automaticamente):
 *   META_TOKEN           — token Meta (ou VITE_META_ACCESS_TOKEN)
 *   SUPABASE_URL         — URL do projeto Supabase
 *   SUPABASE_SERVICE_KEY — service role key (Settings > API)
 *
 * Flags opcionais:
 *   --ads-days=N         — dias de ads a buscar (padrão 90)
 *   --ig-days=N          — dias de Instagram a buscar (padrão 30)
 *   --client=slug        — rodar só para um cliente específico
 *   --dry-run            — busca dados mas não grava no Supabase
 */

import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __dirname = dirname(fileURLToPath(import.meta.url))

// ── env ─────────────────────────────────────────────────────────────────────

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

const META_TOKEN = process.env.META_TOKEN || process.env.VITE_META_ACCESS_TOKEN
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY

if (!META_TOKEN) { console.error('Erro: META_TOKEN não definido'); process.exit(1) }
if (!SUPABASE_URL) { console.error('Erro: SUPABASE_URL não definido'); process.exit(1) }
if (!SUPABASE_SERVICE_KEY) {
  console.error('Erro: SUPABASE_SERVICE_KEY não definido')
  console.error('Adicione no .env: SUPABASE_SERVICE_KEY=eyJ...')
  console.error('Encontre em: Supabase Dashboard > Settings > API > service_role key')
  process.exit(1)
}

// ── args ────────────────────────────────────────────────────────────────────

const args = process.argv.slice(2)
const ADS_DAYS = parseInt(args.find(a => a.startsWith('--ads-days='))?.split('=')[1] ?? '90')
const IG_DAYS  = parseInt(args.find(a => a.startsWith('--ig-days='))?.split('=')[1] ?? '30')
const ONLY_CLIENT = args.find(a => a.startsWith('--client='))?.split('=')[1]
const DRY_RUN = args.includes('--dry-run')

// ── helpers ─────────────────────────────────────────────────────────────────

function isoDate(d) { return d.toISOString().slice(0, 10) }

function dateRange(days) {
  const to = new Date()
  const from = new Date()
  from.setDate(from.getDate() - days)
  return { from: isoDate(from), to: isoDate(to) }
}

async function metaGet(path, params) {
  const url = new URL(`https://graph.facebook.com/v19.0/${path}`)
  url.searchParams.set('access_token', META_TOKEN)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  const res = await fetch(url.toString())
  const json = await res.json()
  if (json.error) throw new Error(`Meta API [${path}]: ${json.error.message}`)
  return json
}

async function supabaseUpsert(table, rows, conflict) {
  if (DRY_RUN || rows.length === 0) return
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?on_conflict=${conflict}`, {
    method: 'POST',
    headers: {
      'apikey': SUPABASE_SERVICE_KEY,
      'Authorization': `Bearer ${SUPABASE_SERVICE_KEY}`,
      'Content-Type': 'application/json',
      'Prefer': 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify(rows),
  })
  if (!res.ok) {
    const err = await res.text()
    throw new Error(`Supabase upsert [${table}]: ${err}`)
  }
}

async function supabaseGet(path) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: {
      'apikey': SUPABASE_SERVICE_KEY,
      'Authorization': `Bearer ${SUPABASE_SERVICE_KEY}`,
    },
  })
  if (!res.ok) throw new Error(`Supabase GET [${path}]: ${await res.text()}`)
  return res.json()
}

function extractLeads(actions = []) {
  const types = ['lead', 'leadgen_dot_com_lead', 'onsite_lead', 'omni_lead']
  return actions.filter(a => types.includes(a.action_type)).reduce((s, a) => s + Number(a.value), 0)
}

function extractRevenue(actionValues = [], roas = null, spend = 0) {
  const purchase = actionValues.find(a => a.action_type === 'purchase')
  if (purchase) return Number(purchase.value)
  if (roas && spend) return Number(roas) * spend
  return 0
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)) }

// ── Meta Ads backfill ────────────────────────────────────────────────────────

async function backfillAds(client) {
  const { from, to } = dateRange(ADS_DAYS)
  const timeRange = JSON.stringify({ since: from, until: to })

  // Account-level insights (1 row per day)
  const insights = await metaGet(`${client.act_id}/insights`, {
    fields: 'date_start,spend,impressions,reach,clicks,actions,action_values,purchase_roas',
    time_increment: '1',
    time_range: timeRange,
    level: 'account',
    limit: '100',
  })

  const adRows = (insights.data ?? []).map(d => {
    const spend = Number(d.spend ?? 0)
    const roas = d.purchase_roas?.[0]?.value ? Number(d.purchase_roas[0].value) : null
    const leads = extractLeads(d.actions)
    const revenue = extractRevenue(d.action_values, roas, spend)
    const impressions = Number(d.impressions ?? 0)
    const clicks = Number(d.clicks ?? 0)
    return {
      client_id: client.id,
      date: d.date_start,
      spend,
      impressions,
      reach: Number(d.reach ?? 0),
      clicks,
      leads,
      roas,
      revenue: revenue || null,
      cpl: leads > 0 ? spend / leads : null,
      ctr: impressions > 0 ? (clicks / impressions) * 100 : null,
    }
  })

  await supabaseUpsert('ad_insights', adRows, 'client_id,date')

  // Campaign-level insights
  const campaigns = await metaGet(`${client.act_id}/campaigns`, {
    fields: 'id,name,status',
    limit: '100',
  })

  const campRows = []
  for (const camp of campaigns.data ?? []) {
    const ci = await metaGet(`${camp.id}/insights`, {
      fields: 'date_start,spend,impressions,clicks,actions,purchase_roas',
      time_increment: '1',
      time_range: timeRange,
      limit: '100',
    })
    for (const d of ci.data ?? []) {
      const spend = Number(d.spend ?? 0)
      const leads = extractLeads(d.actions)
      const roas = d.purchase_roas?.[0]?.value ? Number(d.purchase_roas[0].value) : null
      campRows.push({
        client_id: client.id,
        campaign_id: camp.id,
        campaign_name: camp.name,
        date: d.date_start,
        spend,
        impressions: Number(d.impressions ?? 0),
        clicks: Number(d.clicks ?? 0),
        leads,
        roas,
        status: camp.status,
        cpl: leads > 0 ? spend / leads : null,
      })
    }
    await sleep(200) // evita rate limit por campanha
  }

  await supabaseUpsert('campaign_insights', campRows, 'client_id,campaign_id,date')

  return { adDays: adRows.length, campaigns: (campaigns.data ?? []).length, campRows: campRows.length }
}

// ── Instagram backfill ───────────────────────────────────────────────────────

async function backfillInstagram(client) {
  const { from, to } = dateRange(IG_DAYS)

  const sinceTs = Math.floor(new Date(from).getTime() / 1000)
  const untilTs = Math.floor(new Date(to).getTime() / 1000) // sem +1d — IG limita a 30 dias

  // Métricas diárias (period=day): reach e follower_count
  const igReach = await metaGet(`${client.ig_user_id}/insights`, {
    metric: 'reach,follower_count',
    period: 'day',
    since: sinceTs,
    until: untilTs,
  })

  // Métricas de totais (metric_type=total_value): profile_views, total_interactions, accounts_engaged
  let totalsData = {}
  try {
    const igTotals = await metaGet(`${client.ig_user_id}/insights`, {
      metric: 'profile_views,total_interactions,accounts_engaged',
      period: 'day',
      metric_type: 'total_value',
      since: sinceTs,
      until: untilTs,
    })
    for (const m of igTotals.data ?? []) {
      totalsData[m.name] = m.total_value?.value ?? 0
    }
  } catch {}

  const igProfile = await metaGet(client.ig_user_id, { fields: 'followers_count' })
  const currentFollowers = igProfile.followers_count ?? 0

  // Montar mapa por data com métricas diárias
  const dateMap = {}
  for (const metric of igReach.data ?? []) {
    for (const val of metric.values ?? []) {
      const date = isoDate(new Date(val.end_time))
      if (!dateMap[date]) dateMap[date] = {}
      dateMap[date][metric.name] = val.value
    }
  }

  // Distribuir totais do período por dia (aproximação)
  const days = Object.keys(dateMap).length || 1
  const profileViewsPerDay = Math.round((totalsData.profile_views ?? 0) / days)
  const interactionsPerDay = Math.round((totalsData.total_interactions ?? 0) / days)
  const engagedPerDay = totalsData.accounts_engaged ?? 0

  const igRows = Object.entries(dateMap).map(([date, vals]) => {
    const followers = vals.follower_count ?? currentFollowers
    return {
      client_id: client.id,
      date,
      followers,
      followers_delta: vals.follower_count ?? 0,
      impressions: interactionsPerDay,
      reach: vals.reach ?? 0,
      profile_views: profileViewsPerDay,
      engagement_rate: followers > 0 ? Math.min(parseFloat(((engagedPerDay / followers) * 100).toFixed(4)), 99.9999) : null,
    }
  })

  await supabaseUpsert('instagram_insights', igRows, 'client_id,date')

  // Posts recentes (últimos 50)
  const posts = await metaGet(`${client.ig_user_id}/media`, {
    fields: 'id,caption,media_type,permalink,thumbnail_url,timestamp',
    limit: '50',
  })

  const postRows = []
  for (const post of posts.data ?? []) {
    try {
      const pi = await metaGet(`${post.id}/insights`, {
        metric: 'impressions,reach,likes,comments,saved,shares',
      })
      const m = {}
      for (const metric of pi.data ?? []) m[metric.name] = metric.values?.[0]?.value ?? 0
      const impressions = m.impressions ?? 0
      const likes = m.likes ?? 0
      const comments = m.comments ?? 0
      const saves = m.saved ?? 0
      const shares = m.shares ?? 0
      const reach = m.reach ?? 0
      postRows.push({
        client_id: client.id,
        post_id: post.id,
        caption: post.caption ?? null,
        media_type: post.media_type ?? null,
        permalink: post.permalink ?? null,
        thumbnail_url: post.thumbnail_url ?? null,
        published_at: post.timestamp ?? null,
        impressions,
        reach,
        likes,
        comments,
        saves,
        shares,
        engagement_rate: reach > 0 ? Math.min(parseFloat((((likes + comments + saves + shares) / reach) * 100).toFixed(4)), 99.9999) : null,
      })
      await sleep(150)
    } catch (e) {
      // post pode não ter insights (ex: video em processamento)
      process.stdout.write(` [post ${post.id} sem insights]`)
    }
  }

  await supabaseUpsert('instagram_posts', postRows, 'post_id')

  return { igDays: igRows.length, posts: postRows.length }
}

// ── main ────────────────────────────────────────────────────────────────────

async function main() {
  console.log('\nBackfill Growth Portal')
  console.log(`Ads: ${ADS_DAYS} dias | Instagram: ${IG_DAYS} dias${DRY_RUN ? ' | DRY RUN' : ''}`)
  console.log('─'.repeat(60))

  // Buscar clientes do Supabase
  const filter = ONLY_CLIENT ? `&slug=eq.${ONLY_CLIENT}` : '&status=in.(1,3)'
  const clients = await supabaseGet(`clients?select=id,name,slug,act_id,ig_user_id${filter}&order=name`)
  console.log(`${clients.length} clientes encontrados\n`)

  let adsOk = 0, adsFail = 0, igOk = 0, igSkip = 0, igFail = 0

  for (let i = 0; i < clients.length; i++) {
    const client = clients[i]
    process.stdout.write(`[${i + 1}/${clients.length}] ${client.name}`)

    // Meta Ads
    if (client.act_id) {
      try {
        const r = await backfillAds(client)
        process.stdout.write(` | ads: ${r.adDays}d, ${r.campaigns} camps (${r.campRows} rows)`)
        adsOk++
      } catch (e) {
        process.stdout.write(` | ads ERROR: ${e.message}`)
        adsFail++
      }
    } else {
      process.stdout.write(' | sem act_id')
    }

    // Instagram — ig_user_id válido tem 15+ dígitos
    const igId = client.ig_user_id
    const igIdValid = igId && /^\d{15,}$/.test(igId)
    if (igIdValid) {
      try {
        const r = await backfillInstagram(client)
        process.stdout.write(` | ig: ${r.igDays}d, ${r.posts} posts`)
        igOk++
      } catch (e) {
        process.stdout.write(` | ig ERROR: ${e.message}`)
        igFail++
      }
    } else {
      process.stdout.write(igId ? ` | ig_user_id inválido (${igId})` : ' | sem ig_user_id')
      igSkip++
    }

    console.log()
    await sleep(1000) // respeita rate limit entre clientes
  }

  console.log('─'.repeat(60))
  console.log(`\nResumo:`)
  console.log(`  Ads:       ${adsOk} ok | ${adsFail} erros`)
  console.log(`  Instagram: ${igOk} ok | ${igSkip} sem ig_user_id | ${igFail} erros`)
  if (DRY_RUN) console.log('\n  [DRY RUN] Nenhum dado foi gravado no Supabase.')
  console.log()
}

main().catch(err => {
  console.error('\nErro fatal:', err.message)
  process.exit(1)
})
