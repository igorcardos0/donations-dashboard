# 02 — Ligando o novo painel ao backend real

**Para:** quem vai tirar o painel do modo simulado e apontar para o `webhooks-nest-back`.
**Pré-requisito:** as mudanças de autenticação do [doc 01](01-mudancas-auth.md) em produção (ou numa branch rodando localmente).

O front **não precisa de código novo** para trocar do mock para o real: os handlers do mock implementam os mesmos contratos. A troca é de configuração.

---

## 1. Rodar localmente contra o backend

```bash
# terminal 1 — backend NestJS em http://localhost:3000 (prefixo /api)
cd webhooks-nest-back && npm run start:dev

# terminal 2 — front sem mock, com proxy /api → localhost:3000
cd webhooks-angular-front && nvm use && npm run start:real
# abre http://localhost:4200
```

- A configuração `real` do `angular.json` troca `mock-bootstrap.ts` por `mock-bootstrap.noop.ts`: o MSW e o faker nem entram no bundle.
- `proxy.conf.json` encaminha `/api/*` para `http://localhost:3000/api/*`. O navegador vê tudo na mesma origem, então **não precisa de CORS em desenvolvimento**.
- Se o backend estiver em outra porta ou host, edite o `target` do `proxy.conf.json`.

## 2. `public/config.json` (lido em runtime)

O mesmo build serve para qualquer ambiente: basta trocar este arquivo no deploy.

```json
{
  "apiBaseUrl": "/api",
  "webhookPublicBaseUrl": "https://api.example.org",
  "authMode": "bearer",
  "realtimeMs": 8000,
  "features": { "stats": true, "recordSort": true }
}
```

| Campo | O que é |
|---|---|
| `apiBaseUrl` | Base da API. `/api` = mesmo domínio (proxy). Ou uma URL absoluta, como `https://api.example.org/api` (exige CORS, ver doc 01 §3). |
| `webhookPublicBaseUrl` | Base exibida nas URLs de webhook que o painel mostra para copiar (substitui `BACKEND_PUBLIC_BASE_URL` do Next). |
| `authMode` | `bearer` (v1). `cookie` só se o backend implementar o doc 01 §6. |
| `realtimeMs` | Intervalo do tempo real. 8000 = igual ao painel antigo. |
| `features.stats` | `true` quando o backend tiver `POST /funnels/:slug/records/stats` ([doc 04](04-endpoint-stats.md)). Com `false`, a Visão geral esconde o gráfico de tendência e o ranking de campanhas. |
| `features.recordSort` | `true` quando `/records/query` aceitar `orderBy/orderDir` ([doc 06](06-melhorias-registros.md)). Usado pelo feed "Últimas doações" (ordem por `paidAt`). Sem suporte, o backend ignora o campo e o feed sai por data de criação. |

## 3. Build e deploy

```bash
npm run build          # produção, sem mock → dist/webhooks-angular-front/browser
npm run build:demo     # build estático COM mock (para apresentar sem backend)
```

O resultado é estático (HTML/JS/CSS). Duas topologias:

### Topologia A — mesmo domínio com reverse proxy (recomendada)

O painel e a API aparecem na mesma origem (`painel.x.org` e `painel.x.org/api`). Não precisa de CORS e o token nunca vai a outro domínio. É **obrigatória** se a API só é acessível por rede privada ou túnel.

**Vercel** (onde o Next roda hoje), `vercel.json`:

```json
{
  "rewrites": [
    { "source": "/api/:path*", "destination": "https://API-REAL/api/:path*" },
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

**nginx**:

```nginx
server {
  server_name painel.example.org;
  root /var/www/painel/browser;
  location /api/ { proxy_pass http://127.0.0.1:3000/api/; proxy_set_header Host $host; }
  location / { try_files $uri $uri/ /index.html; }
}
```

### Topologia B — API em outro domínio

`apiBaseUrl: "https://api.example.org/api"`, e o backend libera o domínio do painel no CORS (doc 01 §3). A CSP do painel precisa de `connect-src https://api.example.org`.

> Em qualquer caso: **SPA fallback** para `index.html` (as rotas `/p/...` são do Angular) e `Cache-Control: no-store` no `config.json`.

---

## 4. Mapa serviço → endpoint → permissão

Os serviços ficam em `src/app/core/api-services/*.api.ts` e os tipos em `src/app/core/models/`. As permissões marcadas com * são **suposições** do mock que precisam ser confirmadas no backend (ver [doc 05](05-permissoes-e-escopo.md)).

| Serviço (front) | Método | Endpoint | Permissão | Situação |
|---|---|---|---|---|
| `SessionService.login` | POST | `/auth/login` | pública | **alterado** (doc 01) |
| `SessionService.logout` | POST | `/auth/logout` | pública | **novo** (doc 01) |
| `SessionService.init` | GET | `/users/me` | logado | igual |
| `FunnelsApi.list` | GET | `/funnels` | `abrigos.view` **ou `registros.view`** | **ampliar** (doc 05) |
| `FunnelsApi.listForMetrics` | GET | `/metrics/funnels` | `metricas.view` | igual |
| `FunnelsApi.get` | GET | `/funnels/:slug` | `abrigos.view`* | igual |
| `FunnelsApi.secret` | GET | `/funnels/:id/secret` | `abrigos.edit`* | igual |
| `FunnelsApi.create/update/remove` | POST/PATCH/DELETE | `/funnels[/:id]` | `abrigos.create/edit/delete` | igual + campo `modules` (doc 03) |
| `FunnelsApi.domainConfigs/saveDomainConfigs` | GET/PUT | `/funnels/:slug/domain-configs` | `abrigos.view/edit`* | igual |
| `FunnelsApi.pageDomains/pageSlugs` | GET | `/funnels/:slug/page-domains`, `/page-slugs?domain=` | `abrigos.view`* | igual |
| `FunnelsApi.slugConfigs/saveSlugConfigs` | GET/PUT | `/funnels/:slug/slug-configs` | `abrigos.view/edit`* | igual |
| `FunnelsApi.campaignDomains` | GET | `/funnels/:slug/campaign-domains` | `abrigos.view`* | igual |
| `RecordsApi.query` | POST | `/funnels/:slug/records/query` | `abrigos.view` ou `registros.view`* | igual + `orderBy/orderDir` opcionais (doc 06) |
| `RecordsApi.facets` | POST | `/funnels/:slug/records/facets` | idem* | igual |
| `RecordsApi.stats` | POST | `/funnels/:slug/records/stats` | idem* | **novo, opcional** (doc 04) |
| `RecordsApi.all` | GET | `/funnels/:slug/records?limit=5000` | idem* | igual |
| `RecordsApi.markPayment` | POST | `/funnels/:slug/records/mark-payment` | idem* | igual |
| `RecordsApi.updateFields` | POST | `/funnels/:slug/records/update-fields` | idem* | igual |
| `RecordsApi.dispatch` | POST | `/funnels/:slug/records/dispatch` | idem* | igual |
| `RecordsApi.remove` | POST | `/funnels/:slug/records/delete` | idem* (ver doc 05) | igual |
| `ModulesApi.manual*` | GET/POST/PATCH/DELETE | `/funnels/:slug/manual-records[...]` | `manual.*` | igual |
| `ModulesApi.appRedirects` | GET | `/funnels/:slug/app-redirects` | `app.view` | igual |
| (F6) Análise | GET/POST | `/metrics/funnels`, `/funnels/:slug/metrics/user-agent` | `metricas.view` | igual |
| (F5) Pixels | GET/POST/PATCH/DELETE | `/fb-pixel-routes[...]` | `pixels.*` | igual |
| (F5) Tokens Utmify | GET/POST/PATCH/DELETE | `/utmify-tokens[...]` | `tokens.*` | igual |
| (F5) Equipe | … | `/users[...]`, `/users/permissions-catalog` | `usuarios.*` / admin | igual |
| (F5) Notas | GET/POST/PATCH/DELETE | `/panel-notes[/:key]` | **`notas.view/edit`** | **trocar o e-mail fixo** (doc 05) |

Os endpoints legados `/ic_ish_luna` e `/ic_cdm_mili` (sem autenticação) **não** são usados pelo novo painel e podem ser desligados depois da migração.

### Envelope e erros

Todas as respostas seguem `{ ok: true, ... }`. Erros no padrão do NestJS: `{ ok:false, statusCode, message, error }`, com `message` string ou array (ValidationPipe). O `ApiClient` trata `ok:false` como erro mesmo com status 200 e junta arrays com `; `.

| Status | O que o front faz |
|---|---|
| 401 (fora do login) | Apaga a sessão e volta para `/entrar?redirect=<tela atual>` com o aviso "Sua sessão expirou". |
| 403 | Mostra "Sem acesso" na tela ou no bloco afetado. |
| 0 (rede) / timeout (30 s; 120 s em `/metrics`) | "Não foi possível conectar ao servidor", com "Tentar novamente". Com dados na tela, mantém os dados e mostra uma faixa de aviso. |
| 5xx no boot (`/users/me`) | Tenta 3 vezes antes de desistir, sem apagar o token. |

---

## 5. Teste de contrato contra o backend real

Os testes do mock (`src/mocks/engine/*.spec.ts`) cobrem a semântica de filtros e agregados. Antes de desligar o mock, confira manualmente com o mesmo token:

```bash
TOKEN=...   # do doc 01
curl -s -X POST http://localhost:3000/api/funnels/SEU-SLUG/records/query \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"page":1,"pageSize":2,"includeFunnel":true,"includeFacets":false,"dataFrom":"2026-09-23","dataTo":"2026-09-23"}' | jq 'keys'
# esperado: ["funnelDropoff","ok","paidBreakdown","records","summary","total"]
```

Compare com a mesma chamada no mock: com `npm start`, abra o DevTools → aba Rede. As requisições do mock aparecem normalmente, então dá para copiar o corpo.

---

## 6. Problemas comuns

| Sintoma | Causa provável |
|---|---|
| Volta para o login logo depois de entrar | O backend não aceitou o token: `AUTH_SECRET` diferente entre quem assina e o `SessionGuard`, ou relógio do servidor adiantado/atrasado (`exp`). |
| `CORS error` / preflight `OPTIONS` 404 | Topologia B sem `enableCors`, ou origem fora do `CORS_ORIGINS`. |
| Tudo 404 em `/api/...` | `apiBaseUrl` sem o prefixo `/api`, ou proxy sem ele. |
| `Mixed content` | Painel em HTTPS chamando API em HTTP. Use HTTPS ou a topologia A. |
| Tela de Doações vazia só para alguns usuários | Escopo `funnelIds` do usuário (Equipe → Projetos) ou falta de `registros.view`/`abrigos.view`. |
| "Onde o Pix parou" sempre vazio | O projeto não envia a jornada (`funnelEvents`) ou o backend ignorou `includeFunnel`. |
| Gráfico de tendência não aparece | `features.stats=false` ou endpoint do doc 04 ainda não existe. |

## 7. Checklist de virada

- [ ] Doc 01 em produção (login devolve token; CORS se topologia B).
- [ ] `config.json` do ambiente com `apiBaseUrl` e `webhookPublicBaseUrl` corretos.
- [ ] `features.stats` e `features.recordSort` refletindo o que o backend suporta.
- [ ] Deploy com SPA fallback e sem cache no `config.json`.
- [ ] Login com um admin e com um usuário restrito (ver doc 05).
- [ ] Conferir contra o painel antigo: KPIs de hoje (checkouts, pagos, arrecadado, conversão) iguais aos cards do Next.
- [ ] Marcar pagamento e enviar num projeto com conferência manual.
- [ ] Exportar CSV e abrir no Excel pt-BR.
- [ ] Desligar o Next quando todas as telas (F4–F6) estiverem prontas.
