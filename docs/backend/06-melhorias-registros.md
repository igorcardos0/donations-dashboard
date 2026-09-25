# 06 — Melhorias opcionais em registros

**Para:** backend. **Prioridade:** baixa. O front funciona sem elas.

## 1. Ordenação em `/records/query`

Campos opcionais no corpo:

| Campo | Valores | Padrão |
|---|---|---|
| `orderBy` | `'data' \| 'paidAt' \| 'amount'` | `data` |
| `orderDir` | `'asc' \| 'desc'` | `desc` |

Uso atual: o feed **Últimas doações** da Visão geral pede `event='paid', orderBy='paidAt'` para mostrar quem pagou por último, mesmo que o checkout tenha sido criado antes. Sem suporte, o backend ignora os campos e o feed sai por data de criação. Com `features.recordSort=true` no `config.json`, a tabela de Doações também pode ordenar por coluna (futuro).

Whitelist obrigatória no backend: não interpolar `orderBy` direto no SQL.

## 2. Buscar um registro pelo ID

`GET /funnels/:slug/records/:leadId` → `{ ok, record }`

A gaveta de detalhes abre por link (`/p/:slug/doacoes?lead=<id>`). Quando o registro não está na página atual, o front usa `/records/query` com `search=<leadId>`, que funciona mas faz uma busca textual. Um GET direto é mais barato e exato.

## 3. `includeFacets:false` e facetas em paralelo

Já suportado pelo backend e usado pelo novo painel: a lista pede `includeFacets:false` e as facetas vêm por `/records/facets` em paralelo, **fora** do polling de 8 s. Nada a fazer; fica registrado para não ser removido.
