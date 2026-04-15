# n8n Workflows — Mindor Growth Portal

## Credenciais necessárias (configurar no n8n antes de importar)

| Nome no n8n | Tipo | Valor |
|---|---|---|
| `Supabase Postgres` | PostgreSQL | Host: `db.<project-ref>.supabase.co`, Port: `5432`, DB: `postgres`, User: `postgres`, Password: senha do projeto |
| `Meta Token` | HTTP Header Auth | Header: `Authorization`, Value: `Bearer <token>` |
| `Telegram Bot` | Telegram API | Bot token do BotFather |

> **Telegram Chat ID:** para descobrir o chat_id, envie uma mensagem pro bot e acesse `https://api.telegram.org/bot<TOKEN>/getUpdates`.

---

## Ordem de importação e execução

### 1. Importar os workflows
No n8n: **Workflows → Import from File** — importar na ordem:
1. `workflow-1-meta-ads-daily.json`
2. `workflow-2-instagram-daily.json`
3. `workflow-3-token-monitor.json`
4. `workflow-4-backfill.json`

### 2. Configurar credenciais em cada workflow
Cada workflow tem nós que referenciam as credenciais pelo nome. Certifique-se de que os nomes batem exatamente.

### 3. Rodar o backfill (uma vez)
Abrir `04 - Backfill Manual`, clicar em **Execute Workflow**. Isso popula os 90 dias de histórico de Ads e 30 dias de posts.

### 4. Ativar os workflows diários
Ativar `01 - Meta Ads Daily Sync` e `02 - Instagram Daily Sync`. Eles rodam automaticamente às 06h e 07h BRT.

### 5. Ativar o monitor de token
Ativar `03 - Meta Token Monitor` — alerta via Telegram se o token tiver < 14 dias.

---

## Notas de rate limit

- Workflows diários: batches de 5 clientes
- Backfill: batches de 3 clientes (mais pesado, range de 90 dias)
- Meta API: ~200 requisições por hora por token (padrão)
- 38 clientes × 2 endpoints = ~76 requisições por execução diária — dentro do limite

---

## Migração para System User Token

Quando criar o System User Token permanente no Business Manager:
1. Atualizar a credencial `Meta Token` no n8n com o novo token
2. Desativar o workflow `03 - Meta Token Monitor` (token não expira)
3. Remover `VITE_META_ACCESS_TOKEN` do `.env` do frontend
