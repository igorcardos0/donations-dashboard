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
  "features": { "stats": false, "recordSort": false, "modules": false, "recordById": false, "tokenUsage": false }
}
```

Os `features` descrevem o que **o backend real já tem**; o arquivo versionado vem com tudo desligado (situação de hoje). No build com mock (`npm start`, `build:demo`) os três ficam ligados, porque o mock implementa tudo (`withMockFeatures`). O `index.html` já dispara a busca deste arquivo antes do JS do app.

| Campo | O que é |
|---|---|
| `apiBaseUrl` | Base da API. `/api` = mesmo domínio (proxy). Ou uma URL absoluta, como `https://api.example.org/api` (exige CORS, ver doc 01 §3). |
| `webhookPublicBaseUrl` | Base exibida nas URLs de webhook que o painel mostra para copiar (substitui `BACKEND_PUBLIC_BASE_URL` do Next). |
| `authMode` | `bearer` (v1). `cookie` só se o backend implementar o doc 01 §6. |
| `realtimeMs` | Intervalo do tempo real. 8000 = igual ao painel antigo. |
| `features.stats` | `true` quando o backend tiver `POST /funnels/:slug/records/stats` ([doc 04](04-endpoint-stats.md)). Com `false`, a Visão geral esconde o gráfico de tendência e o ranking de campanhas. |
| `features.recordSort` | `true` quando `/records/query` aceitar `orderBy/orderDir` ([doc 06](06-melhorias-registros.md)). Com `false`, o feed "Últimas doações" pede 40 pagos e ordena por `paidAt` no navegador. |
| `features.recordById` | `true` quando existir `GET /funnels/:slug/records/:leadId` (doc 06 §2). Com `false`, a gaveta aberta por link busca por texto. |
| `features.tokenUsage` | `true` quando existir `GET /utmify-tokens/:id/usage`. Com `false`, "Usado por" é calculado no navegador (sem domínio/página). |
| `features.modules` | `true` quando o projeto tiver o campo `modules` ([doc 03](03-modulos-por-projeto.md)). Com `false`, Configurações → Módulos fica só leitura (o PATCH só com `modules` hoje volta 400 "Nada para atualizar."). |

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

Os serviços ficam em `src/app/core/api-services/*.api.ts` e os tipos em `src/app/core/models/`. As permissões abaixo foram **conferidas no código do backend** (controllers e guards, set/2026); o mock aplica as mesmas.

| Serviço (front) | Método | Endpoint | Permissão no backend | Situação |
|---|---|---|---|---|
| `SessionService.login` | POST | `/auth/login` | pública | **alterar** (doc 01): hoje devolve só `{user:{email}}`, sem token |
| `SessionService.logout` | POST | `/auth/logout` | pública | **novo** (doc 01); o 404 atual é ignorado |
| `SessionService.init` | GET | `/users/me` | logado | igual |
| `FunnelsApi.list` | GET | `/funnels` | `abrigos.view` | **ampliar para `registros.view`** (doc 05 §1) |
| `FunnelsApi.listForMetrics` | GET | `/metrics/funnels` | `metricas.view` ou `metricas.campanhas` | igual |
| `FunnelsApi.get` | GET | `/funnels/:slug` | `abrigos.view` | igual |
| `FunnelsApi.secret` | GET | `/funnels/:id/secret` | **`abrigos.secret`** | igual (o botão "Revelar" segue essa permissão) |
| `FunnelsApi.create/update/remove` | POST/PATCH/DELETE | `/funnels[/:id]` | `abrigos.create/edit/delete` | igual; o POST já aceita `webhookProvider`. Campo `modules` pendente (doc 03) |
| `FunnelsApi.domainConfigs/pageDomains/pageSlugs/slugConfigs/campaignDomains` | GET | `/funnels/:slug/...` | **`abrigos.edit`** (até para ler) | igual; sem a permissão, as seções explicam em vez de chamar |
| `FunnelsApi.saveDomainConfigs/saveSlugConfigs` | PUT | idem | `abrigos.edit` | igual. `page-domains` devolve o **subdomínio** ("doar"), não o host |
| `RecordsApi.query/facets/all` | POST/GET | `/funnels/:slug/records[...]` | **`registros.view`** | igual; sem `includeFacets:false` o backend calcula as 7 facetas; `pageSize` ≤ 200; listas com máximo (ver `QUERY_LIST_LIMITS`) |
| `RecordsApi.stats` | POST | `/funnels/:slug/records/stats` | `registros.view` | no ar desde `401eaff` (doc 04); `features.stats: true` |
| `RecordsApi.get` | GET | `/funnels/:slug/records/:leadId` | `registros.view` | no ar desde `401eaff` (doc 06 §2); `features.recordById: true` |
| `IntegrationsApi.tokenUsage` | GET | `/utmify-tokens/:id/usage` | `tokens.view` (escopo do usuário) | no ar desde `401eaff` (doc 07 §3); `features.tokenUsage: true` |
| `RecordsApi.markPayment/updateFields/dispatch` | POST | `/funnels/:slug/records/...` | **`registros.edit`** | igual; `dispatch` exige configuração do domínio (422 `NO_DOMAIN`, `NO_DOMAIN_CONFIG`, `NOTHING_TO_SEND`) |
| `RecordsApi.remove` | POST | `/funnels/:slug/records/delete` | **`registros.delete`** | igual (doc 05 §4 respondido) |
| `ModulesApi.manual*` | GET/POST/PATCH/DELETE | `/funnels/:slug/manual-records[...]` | `manual.*` | igual; só "daniel" até o doc 03 |
| `ModulesApi.appRedirects/deleteAppRedirects` | GET/POST | `/funnels/:slug/app-redirects[/delete]` | `app.view` / `app.delete` | igual; só "daniel" até o doc 03 |
| `MetricsApi.userAgent` | POST | `/funnels/:slug/metrics/user-agent` | `metricas.view` | **removido em produção** no commit `6a95b47` (Clarity); volta com a branch `fix/restaura-analise-ua` (`b5e8abb`). Enquanto isso, Análise → Conversão mostra "Análise indisponível no servidor" |
| `ClarityApi.config` | GET | `/clarity/:slug/config` | `clarity.view` | no ar. Nunca devolve o token: só `tokenHint` (4 últimos) |
| `ClarityApi.summary` | GET | `/clarity/:slug/summary?days=1&date=` | `clarity.view` | no ar. `date` = coleta mais recente **até** o dia; KPIs vêm do recorte por dispositivo |
| `ClarityApi.pages` | GET | `/clarity/:slug/pages?days=1&date=&sort=&minSessions=&limit=` | `clarity.view` | no ar. `sort` = `rage` · `dead` · `quickback` · `errors` · `sessions`; URL já normalizada (sem query string) |
| `ClarityApi.saveConfig` | PUT | `/clarity/:slug/config` | `clarity.edit` | no ar. Token obrigatório só no 1º cadastro (422 `TOKEN_REQUIRED`); vai cifrado para o banco |
| `ClarityApi.sync` | POST | `/clarity/:slug/sync` `{days:1}` | `clarity.sync` | no ar. **Gasta cota**: 3 das 10 chamadas/dia do Clarity (dia UTC = renova às 21h de SP) |
| `ClarityApi.projects` | GET | `/clarity/projects` | `clarity.view` | no ar. Lista de projetos para quem só tem `clarity.view` |
| `SentinelApi.status` | GET | `/sentinel/status` | `alertas.view` | **branch `feat/sentinela` do backend** → `features.sentinel`. Farol por projeto (`level` ok/warning/critical), `enabled` = `SENTINEL_ENABLED` |
| `SentinelApi.alerts` | GET | `/sentinel/alerts?slug=&status=open\|resolved\|all&launchId=&limit=` | `alertas.view` | idem. Datas em ISO de **instante real** (usar `formatInstantSp`) |
| `SentinelApi.ack/silence` | POST | `/sentinel/alerts/:id/ack`, `/sentinel/alerts/:id/silence` `{hours: 1\|6\|24}` | `alertas.edit` | idem |
| `SentinelApi.launches/launch` | GET | `/sentinel/launches?slug=&status=`, `/sentinel/launches/:id` (com as últimas 30 checagens e os alertas da página) | `alertas.view` | idem |
| `SentinelApi.startLaunch/closeLaunch` | POST | `/sentinel/launches` `{slug, url}`, `/sentinel/launches/:id/close` | `alertas.edit` | idem. URL precisa ser https de um domínio já visto nos checkouts do projeto (400 `INVALID_URL` / `UNKNOWN_DOMAIN`). Encerrar a observação encerra também os alertas abertos da página (`closedReason: launch_closed`) |
| `SentinelApi.settings` | GET | `/sentinel/settings` | `alertas.view` | Interruptor + **`watch`** ("O que vigiar": catálogo com o recomendado, regra de campanha, horário silencioso, canal da API só para admin e, por projeto ativo, `enabled`, `onlyActiveCampaign`, `channels`, `campaign`). `watch` ausente = backend sem a branch `fix/sentinela-ruido` (a tela só liga/desliga) |
| `SentinelApi.updateProject/updateGlobal` | PUT | `/sentinel/settings/:slug` `{enabled?, onlyActiveCampaign?, channels?}` · `/sentinel/settings/*` `{enabled?, quietHours?, apiErrors?}` | `alertas.edit` (+ escopo; `*` só admin) | Só os campos enviados mudam; `channels: null` volta ao recomendado. Desligar projeto ou tipo encerra os abertos disso. Responde como o GET |
| `IntegrationsApi` (tokens) | GET/POST/PATCH/DELETE | `/utmify-tokens[/:id]` | `tokens.*` (a listagem **não** aceita `abrigos.view`) | igual (cascata incompleta, doc 07) |
| `IntegrationsApi` (pixels) | GET/POST/PATCH/DELETE | `/fb-pixel-routes`, `/batch`, `/:id/conditions` (`pixels.create`), `/:id/token` (`pixels.edit`) | `pixels.*`, com escopo de projeto | igual — **bug do PATCH no doc 07** |
| `UsersApi` | GET/POST/PATCH/DELETE/PUT | `/users[...]`, `/users/permissions-catalog` | `usuarios.*`; permissões e projetos só admin; catálogo para qualquer logado | igual |
| `NotesApi` | GET/POST/PATCH/DELETE | `/panel-notes[/:key]` | e-mail fixo (`LembretesGuard`) | **trocar por `notas.view/edit`** (doc 05 §2) |

Os endpoints legados `/ic_ish_luna` e `/ic_cdm_mili` (sem autenticação) **não** são usados pelo novo painel e podem ser desligados depois da migração.

### Envelope e erros

Todas as respostas seguem `{ ok: true, ... }`. Os erros chegam em três formatos (nenhum traz `statusCode` no corpo):

- exceções próprias: `{ ok:false, error:"CODIGO", message }`;
- ValidationPipe do Nest: `{ message: string[] }` (o front junta com `; `);
- validação zod (422): `{ ok:false, error:"VALIDATION", issues:[{ path, message }] }`, **sem `message`** — o front usa `issues[0].message`.

O `ApiClient` trata `ok:false` como erro mesmo com status 200 (`core/api/api-error.ts → bodyMessage`, com testes).

| Status | O que o front faz |
|---|---|
| 401 (fora do login) | Apaga a sessão e volta para `/entrar?redirect=<tela atual>` com o aviso "Sua sessão expirou". |
| 403 | Mostra "Sem acesso" na tela ou no bloco afetado. |
| 0 (rede) / timeout (30 s; 120 s em `/metrics`) | "Não foi possível conectar ao servidor", com "Tentar novamente". Com dados na tela, mantém os dados e mostra uma faixa de aviso. |
| 5xx no boot (`/users/me`) | Tenta 3 vezes antes de desistir, sem apagar o token. |

---

## 5. Teste de contrato contra o backend real

`npm run contract` confere o backend real contra o que o painel espera — **só leitura** (GETs e as consultas POST de registros; nada é criado, alterado ou apagado):

```bash
API_URL=http://localhost:3000/api TOKEN=... SLUG=patas-do-sol npm run contract
npm run contract -- --metrics     # inclui a Análise (varre a tabela inteira)
```

O Clarity entra no mesmo script (só leituras do banco — não chama a API do Clarity nem gasta cota). Se o projeto do `SLUG` não tiver Clarity, use `CLARITY_SLUG=caio-protetor-us` (ou outro projeto configurado).

Saída: `✓` ok · `✗` quebra o painel (sai com código 1) · `!` campo que o painel lê e não veio · `-` pulado (sem permissão, ou recurso pendente como `records/stats`). Rode com um admin e com um usuário restrito.

Os testes do mock (`src/mocks/engine/*.spec.ts`) cobrem a semântica de filtros, agregados e da Análise; o script cobre o formato das respostas.

---

## 6. Problemas comuns

| Sintoma | Causa provável |
|---|---|
| Volta para o login logo depois de entrar | O backend não aceitou o token: `AUTH_SECRET` diferente entre quem assina e o `SessionGuard`, ou relógio do servidor adiantado/atrasado (`exp`). |
| `CORS error` / preflight `OPTIONS` 404 | Topologia B sem `enableCors`, ou origem fora do `CORS_ORIGINS`. |
| Tudo 404 em `/api/...` | `apiBaseUrl` sem o prefixo `/api`, ou proxy sem ele. |
| `Mixed content` | Painel em HTTPS chamando API em HTTP. Use HTTPS ou a topologia A. |
| Tela de Doações vazia só para alguns usuários | Escopo `funnelIds` do usuário (Equipe → Projetos) ou falta de `registros.view` (o backend exige essa, não `abrigos.view`). |
| Mensagem genérica "Dados inválidos." | 422 do zod sem `issues` legível; ver `issues` na aba Rede. |
| "Onde o Pix parou" sempre vazio | O projeto não envia a jornada (`funnelEvents`) ou o backend ignorou `includeFunnel`. |
| Gráfico de tendência não aparece | `features.stats=false` ou endpoint do doc 04 ainda não existe. |

## 7. Checklist de virada

- [ ] Doc 01 em produção (login devolve token; CORS se topologia B).
- [ ] `config.json` do ambiente com `apiBaseUrl` e `webhookPublicBaseUrl` corretos.
- [ ] `features.stats`, `features.recordSort` e `features.modules` refletindo o que o backend suporta.
- [ ] `npm run contract` sem `✗` com um admin e com um usuário restrito.
- [ ] Deploy com SPA fallback e sem cache no `config.json`.
- [ ] Login com um admin e com um usuário restrito (ver doc 05).
- [ ] Conferir contra o painel antigo: KPIs de hoje (checkouts, pagos, arrecadado, conversão) iguais aos cards do Next.
- [ ] Marcar pagamento e enviar num projeto com conferência manual.
- [ ] Exportar CSV e abrir no Excel pt-BR.
- [ ] Desligar o Next quando todas as telas (F4–F6) estiverem prontas.

---

## 8. Microsoft Clarity (Análise → Comportamento na página)

- **O que o painel mostra:** indicadores do dia (sessões, tempo ativo, rolagem, erros de JavaScript, cliques de raiva, cliques mortos, voltas rápidas, rolagem excessiva) com variação contra a coleta anterior, páginas com mais atrito, recortes por dispositivo e por origem. Tudo vem de `clarity_snapshots` (uma coleta por dia e recorte), nunca direto do Clarity.
- **Mapa de calor e gravações não saem pela API do Clarity** (a Data Export API só entrega números agregados; o mapa de calor só é baixado à mão no site, em PNG ou CSV). O painel abre `https://clarity.microsoft.com/projects/view/{projectId}/heatmaps` em nova aba e copia o endereço da página para colar no filtro.
- **Coleta automática:** o cron `clarity-sync` (06:10 de SP) só roda com `CLARITY_SYNC_ENABLED=1` no `.env` do servidor — **hoje está desligado em produção**, então só existem as coletas feitas à mão ("Coletar agora"). Para ter histórico diário (e a IA ter o que comparar), ligar a variável e reiniciar o pm2.
- **Cota:** 10 chamadas/dia/projeto no Clarity; cada coleta usa 3 (URL, dispositivo, origem/mídia/campanha). O teto por projeto (`dailyCallBudget`) fica em Configurações → Clarity.
- **Para a IA:** "Baixar dados para IA (JSON)" gera um resumo da coleta e da anterior, sem dado pessoal (`domain/clarity.ts → clarityDigest`). O plano de monitoramento automático está em `docs/futuro`.

---

## 9. Sentinela (vigia de pagamentos e modo lançamento)

Backend na branch `feat/sentinela` (módulo `src/sentinel`, migrations `20260926120000_add_sentinel` e `20260926180000_add_sentinel_settings`, as duas só `CREATE TABLE`). Plano completo em `docs/futuro/03`.

**Interruptor e "O que vigiar" no painel.** Quem liga, desliga e escolhe o que a Sentinela vigia é o painel, em **Alertas → O que vigiar**: uma **chave mestra** (só admin, com horário silencioso do Telegram e o canal dos erros da API) e, **por projeto** (`alertas.edit` + escopo), vigiar ou não, "só com campanha no ar" e o canal de cada tipo de alerta (Desligado / Painel / Telegram). O estado fica na tabela `sentinel_settings` (coluna `config`, migration `20260928120000_add_sentinel_watch`, só `ADD COLUMN`), e o backend relê a cada 30 s, no boot e logo depois de cada gravação.

| `SENTINEL_ENABLED` no `.env` | O que vale |
|---|---|
| ausente | Padrão desligado; o painel liga quando quiser. |
| `1` | Padrão ligado enquanto ninguém mexeu no painel; depois o painel manda. |
| `0` | **Trancada desligada.** O painel não liga (`409 SENTINEL_LOCKED_OFF`) e a tela explica que é preciso liberar no `.env`. É o kill switch do servidor, fora do alcance de uma conta do painel invadida. |

Projeto **sem linha** na tabela entra vigiado, com o recomendado, quando a chave mestra está ligada — um projeto novo não passa a ser ignorado em silêncio. O recomendado (`src/sentinel/watch.ts`): Telegram para pagamento parado, meio de pagamento parado, conversão caiu, webhook com erro, envio Utmify/Meta falhando e página fora; só no painel para o resto e para os lançamentos; "só com campanha no ar" ligado.

- **Projeto desligado** sai da varredura de 5 min, tem os lançamentos parados e cala também o `ic-alerts` antigo; os alertas abertos dele são **encerrados** (`closedReason: project_off`, mostrado como "Encerrado", não "Resolvido").
- **Tipo desligado** não é consultado; os abertos dele são encerrados (`signal_off`). **Painel**: o alerta abre e fecha na Central, sem mensagem — e sem o "✅ normalizou" de algo que nunca foi avisado.
- **Sem campanha no ar** (menos de 3 checkouts com `utm_campaign` nas últimas 3 h, `rules.campanha`): a varredura pula o projeto e encerra os abertos da varredura (`no_campaign`). Lançamentos continuam.
- **Horário silencioso**: só crítico vai para o Telegram; o resto fica no painel.

- **Desligada por padrão.** Depois do deploy nada muda até ligar (no painel ou no `.env`):
  - `SENTINEL_ENABLED=1`: padrão ligado para a varredura (5 min) e o modo lançamento (1 min). Com a Sentinela ligada, o `ic-alerts` antigo fica calado (a Sentinela cobre o mesmo sinal). Ele também fica calado em projeto tirado da vigilância ou com "Conversão caiu" fora do Telegram.
  - `SENTINEL_DRY_RUN=1`: **ensaio** — roda tudo e só escreve no log (`pm2 logs track-lusa-nest | grep ensaio`) o que acharia, sem gravar alerta nem mandar mensagem. Recomendado nas primeiras horas.
  - `SENTINEL_LAUNCH_AUTO=0`: não abrir observação sozinha para página nova em nenhum projeto (padrão: abre onde "Lançamentos" não está desligado). Checkout vindo de localhost, IP ou http nunca abre observação.
  - `SENTINEL_WATCH_URLS="slug|https://…,slug|https://…"`: páginas vigiadas sempre pelo monitor sintético.
  - `PANEL_URL=https://…`: link do painel nas mensagens (`/alertas?projeto=` e `/alertas/lancamentos?projeto=&id=`).
  - Avisos saem pelo Telegram já configurado (`TELEGRAM_BOT_TOKEN`/`TELEGRAM_CHAT_ID`).
- **No painel:** **Alertas** (`/alertas`, com as abas Alertas, Lançamentos e O que vigiar; `alertas.view`, editar com `alertas.edit`), atrás de `features.sentinel` no `config.json` — ligar depois do deploy do backend.
- **A Central não precisa de nada novo:** usa `GET /sentinel/status` (farol, a cada 60 s), `GET /sentinel/alerts?slug=&status=&limit=`, `POST /sentinel/alerts/:id/ack` e `POST /sentinel/alerts/:id/silence`. O filtro por tipo de problema é feito no navegador — a rota não recebe `signal`.
- **Rotas do interruptor e do O que vigiar:** `GET /sentinel/settings` (`alertas.view`; devolve a chave mestra, os projetos com escolha gravada, `lockedOff`, `canEditGlobal` e `watch`) e `PUT /sentinel/settings/:slug` (`alertas.edit`; `*` é a chave mestra e exige admin, um slug exige escopo). Corpo parcial: projeto `{ "enabled"?, "onlyActiveCampaign"?, "channels"?: { "valor_fora": "off", … } | null }`; chave mestra `{ "enabled"?, "quietHours"?: { "from": "23:00", "to": "07:00" } | null, "apiErrors"?: "off"|"panel"|"telegram" }`. Campo desconhecido = 400 `VALIDATION`.

### Regras e calibragem da Sentinela

Todos os números que decidem um alarme ficam em **`webhooks-nest-back/src/sentinel/rules.ts`**, comentados. Depois de mudar um número:
- rodar `npx jest src/sentinel`;
- reprocessar o passado (só leitura), no servidor: `node dist/sentinel/backtest.js --days 30 --step 15 > /tmp/backtest.csv`. O resumo por projeto e sinal ("N alertas/semana") sai no terminal, e cada alerta que teria saído fica no CSV.
