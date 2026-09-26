# 01 — O que falta no backend para o painel novo

**Para:** Igor (painel) e Mateus (backend `webhooks-nest-back`).
**Base:** backend em `401eaff` (= `origin/main`, em produção) e front em `5c39239` (`main`, publicado na Vercel). Código lido em 25/09/2026, sem acesso ao servidor nem ao banco.

Este documento lista o que falta no backend para o painel novo funcionar por inteiro e com segurança. Entram rotas que faltam ou quebraram, permissões que o painel usa e o backend não aplica, falhas de segurança, bugs que aparecem nas telas e o que falta na operação para publicar sem susto. Ele junta as cinco auditorias de 25/09 (88 lacunas mais 20 achados dos verificadores). Lacunas repetidas viraram um item só, com as evidências somadas, e onde o verificador corrigiu a auditoria vale a versão corrigida. A seção do Clarity foi escrita a partir do código. Os itens B-79 a B-81 entraram na revisão deste documento. Não entram aqui as tarefas que são só do front nem o monitoramento com IA, a não ser quando dependem do backend.

**Como ler**

- **Caminhos:** `src/...` é o front (este repositório) e `webhooks-nest-back/...` é o backend (pasta dentro deste repositório). `webhooks-next-front/...` é o painel antigo, que é um repositório irmão, fora deste: fica em `../webhooks-next-front` (HEAD `02a5280`). Os documentos do front sobre o backend aparecem sempre pelo caminho (`docs/backend/NN-*.md`), nunca como "doc NN".
- **Termos:** seguem `docs/ux/02-glossario.md`. "Análise → Conversão" é a aba de conversão por navegador e dispositivo (rótulo "Conversão" em `src/app/features/analysis/analysis.shell.ts:39`). Não confundir com a "Conversão do checkout" do glossário, que é o KPI do B-47. Nomes técnicos como `IC`, `CAPI`, `funnelKey` e `*PixelKey` só aparecem entre crases.
- **Severidade:**
  - **bloqueia:** uma tela não funciona, ou não é seguro dar uma permissão a um não-admin (lista logo abaixo do índice).
  - **degrada:** a tela funciona, mas com erro, número errado ou risco real. Também fica aqui um perfil que nenhum dos dois painéis atende hoje, como o que só tem `registros.view` (B-01).
  - **cosmético:** endurecimento, mensagem ou otimização que não muda o que a tela entrega.
  - Quando as auditorias discordaram, valeu a severidade corrigida pelo verificador. Sem correção, valeu a maior. A definição acima fica acima das duas: B-04, B-10 e B-17 subiram para `bloqueia` porque impedem dar `usuarios.*`, `tokens.edit` e `registros.delete` a um não-admin.
- **Tipo:**
  - **permissão:** o backend não aplica ou não oferece uma permissão que o painel usa;
  - **segurança:** brecha que dá acesso indevido, vaza dado ou permite forjar uma chamada;
  - **bug:** comportamento errado hoje;
  - **faltando:** rota ou recurso que o painel precisa e o backend não tem;
  - **operação:** deploy, monitoramento, capacidade, desempenho e rastreio de mudanças;
  - **dívida:** funciona, mas atrapalha a manutenção ou abre margem para erro.
- **Esforço:** P = horas a 1 dia, M = alguns dias, G = mais de uma semana.
- **"Não reconfirmado":** fato de produção (log, pm2, disco, nginx) que a auditoria levantou por SSH em 25/09. Não dá para conferir pelo código.
- **Incidente na auditoria:** em 25/09, durante essa leitura por SSH, a auditoria de operação gravou um arquivo temporário em `/dev/shm/.x` no servidor de produção (um trecho do log de acesso do nginx, para contar linhas) e o apagou no mesmo comando. Isso fere a regra de só ler. Foi a única escrita: não houve restart nem outra alteração, e dali em diante a leitura usou só pipes.
- **Mudança de contrato:** todo item que muda o contrato precisa da parte do front: tipo em `src/app/core/models`, serviço em `src/app/core/api-services`, handler no mock (`src/mocks`) e linha em `docs/backend/02-ligacao-ao-backend.md`.

---

## Estado em 25/09/2026

**Em produção (`401eaff`).** O deploy é feito pela GitHub Action a cada push na `main`: `git pull`, `npm ci`, `prisma migrate deploy`, build e `pm2 restart track-lusa-nest`. Estão no ar:

- coluna `funnel_configs.modules` e o campo `modules` (migration `20260925120000_add_funnel_modules`);
- `POST /funnels/:slug/records/stats`, `orderBy`/`orderDir` em `/records/query`, `GET /funnels/:slug/records/:leadId` e `GET /utmify-tokens/:id/usage`;
- login devolvendo `token` e `expiresAt` ("Permanecer conectado" = 30 dias), e `POST /auth/logout`;
- Clarity (commit `6a95b47`, migration `20260924120000_add_clarity`): `GET /clarity/:slug/config|summary|pages`, `PUT /clarity/:slug/config`, `POST /clarity/:slug/sync` e `GET /clarity/projects`.

**Quebrado em produção.** O `6a95b47` (Mateus, 24/09) removeu `POST /funnels/:slug/metrics/user-agent`. Por isso Análise → Conversão responde 404 (B-23).

**Pronto, mas fora de produção.** A branch `fix/restaura-analise-ua` (`b5e8abb`, 25/09 10:02) restaura `metrics.controller.ts`, `metrics.service.ts` e `ua-dimensions.ts` (+1156 linhas, só em `src/metrics`). Ela não mexe no rótulo de `metricas.view` (B-59).

**Front.** O repositório `igorcardos0/angular-webhooks-lusa` (`main` em `5c39239`) está publicado na Vercel. O `/api` é reescrito para `https://api.example.com/api`, e o `public/config.json` liga `stats`, `recordSort`, `modules`, `recordById` e `tokenUsage`. O painel acabou de ganhar Análise → Comportamento na página e Configurações → Clarity, que usam as rotas do Clarity já publicadas.

**Servidor.** `CLARITY_SYNC_ENABLED` não está definido, então a coleta automática do Clarity está desligada (B-56).

**Testes do backend na `main`.** Há falhas que já existiam antes deste trabalho (B-62):

- 3 falhas em `dynamic-funnels.service.spec`;
- 2 falhas em `auth/read-only-surface.spec`, porque `POST /wh/iugu` ficou fora da lista de rotas públicas permitidas;
- 1 falha intermitente em `session-token.spec`.

---

## Pontos não verificados

- **`recordById` com barra no `lead_id`:** a flag está ligada em produção, mas ninguém conferiu se o rewrite da Vercel preserva `%2F` em `GET /funnels/:slug/records/:leadId`. Os `lead_id` do Daniel são texto de mensagem e podem ter `/`. Conferir abrindo um registro desses pelo painel publicado.
- **Quem é admin:** não se sabe se `mateus@lscodesector.com` é admin. Isso muda o risco do B-03.
- **IP do cliente pela Vercel:** não se sabe quais cabeçalhos o rewrite repassa. Isso define a chave por IP do limitador do B-11.
- **Borda (nginx/aaPanel):** a configuração não está no repositório e não foi lida. Ficam em aberto o limite por IP e o 429 (B-11), o bloqueio ou não do GET das rotas legadas (B-17) e o formato do log (B-15).
- **Servidor:** `deploy.sh`, crontab, `pm2-logrotate` e `.env` não foram lidos (B-65, B-66, B-69). A cópia externa do backup não foi confirmada (B-70), nem se `CLARITY_TOKEN_ENC_KEY` está definida em produção (B-80).
- **Terceiros:** se o 429 do lusapayments vem antes de criar a cobrança (B-73) e se a cota do Clarity vira à meia-noite UTC (B-60).

---

## Índice

| ID | Título | Severidade | Tipo | Esforço | Área |
|---|---|---|---|---|---|
| B-01 | `GET /funnels` exige `abrigos.view`: quem só tem `registros.view` fica sem projetos | degrada | permissão | P | Permissões |
| B-02 | Rotas `/funnels/:id` (segredo, editar, excluir com DROP) ignoram o escopo | bloqueia | segurança | P | Permissões |
| B-03 | Notas presas ao e-mail do Mateus; `notas.*` fora do catálogo | bloqueia | permissão | P | Permissões |
| B-04 | Equipe: não-admin com `usuarios.*` mexe em admins e assume contas trocando e-mail | bloqueia | segurança | P | Permissões |
| B-05 | `usuarios.password` fora do catálogo; chave órfã trava a matriz de permissões | degrada | permissão | P | Permissões |
| B-06 | Quem cria o projeto não entra no escopo dele | degrada | permissão | P | Permissões |
| B-07 | Seletores de token e grupo vazios para quem edita ou cria projeto | degrada | permissão | P | Permissões |
| B-08 | Não-admin aponta o projeto para o grupo de pixels de outro e ganha as rotas e o token Meta | bloqueia | segurança | P | Permissões |
| B-09 | Escopo de pixels do não-admin considera só 3 grupos de pixels do projeto | degrada | permissão | P | Permissões |
| B-10 | Não-admin troca token Utmify usado por projetos fora do seu escopo | bloqueia | permissão | P | Permissões |
| B-11 | Login sem limite de tentativas, com diferença de tempo e 429 sem mensagem | degrada | segurança | M | Segurança |
| B-12 | Sessões não podem ser revogadas (Sair, troca de senha, e-mail reaproveitado) | degrada | segurança | M | Segurança |
| B-13 | `AUTH_SECRET` sem rotação, `.env` sem validação no boot, cabeçalhos expostos | degrada | segurança | M | Segurança |
| B-14 | Webhook aceita qualquer chamada quando o projeto não tem segredo | degrada | segurança | P | Segurança |
| B-15 | Segredos de webhook em `?key=` ficam no log do nginx | degrada | segurança | M | Segurança |
| B-16 | Captura temporária da Woovi ainda pública, log com CPF no git, corpo de 15 MB em tudo | degrada | segurança | P | Segurança |
| B-17 | `GET /ic_cdm_mili` e `/ic_ish_luna` públicos com dados pessoais; exclusão sem escopo | bloqueia | segurança | P | Segurança |
| B-18 | `GET /api/ic/:slug` (público) devolve o cadastro inteiro do projeto | cosmético | segurança | M | Segurança |
| B-19 | Troca da própria senha não pede a senha atual | cosmético | segurança | P | Segurança |
| B-20 | Proteção do último admin sujeita a corrida | cosmético | bug | P | Segurança |
| B-21 | CORS só libera GET, POST e OPTIONS | cosmético | operação | P | Segurança |
| B-22 | Modo cookie httpOnly não existe (opcional) | cosmético | faltando | G | Segurança |
| B-23 | Análise → Conversão dá 404: rota removida em `6a95b47` | bloqueia | bug | P | Contrato |
| B-24 | Login devolve `user` só com e-mail; `expiresAt` fora do `exp`; 200 sem token | degrada | bug | P | Contrato |
| B-25 | Projeto inativo para de receber webhooks e cobranças (a tela diz o contrário) | degrada | bug | M | Contrato |
| B-26 | Formulário GiveWP repetido vira 500; chave Pix Woovi repetida trava o roteamento | degrada | bug | P | Contrato |
| B-27 | Marcador do TXID pode colidir entre projetos | degrada | bug | P | Contrato |
| B-28 | `PUT domain-configs` e `slug-configs` gravam pela metade em caso de erro | degrada | bug | P | Contrato |
| B-29 | Excluir projeto deixa configurações e mandatos recorrentes órfãos | degrada | dívida | P | Contrato |
| B-30 | Validação e mensagens de domínio, página e termômetro (inglês, limites) | cosmético | dívida | P | Contrato |
| B-31 | Não há como remover uma configuração por domínio | cosmético | faltando | P | Contrato |
| B-32 | Módulos: esquema rígido e sem indicação de "não salvo" | cosmético | dívida | P | Contrato |
| B-33 | Troca e exclusão de token Utmify não chegam a 5 dos 9 lugares que o usam | bloqueia | bug | P | Integrações |
| B-34 | `PATCH /fb-pixel-routes/:id` apaga a palavra-chave quando `matchValue` não vem | degrada | bug | P | Integrações |
| B-35 | Utmify sem token envia para a conta padrão do `.env`, sem aviso no painel | degrada | bug | P | Integrações |
| B-36 | "Identificar também pelo nome" é ignorado no envio | degrada | bug | P | Integrações |
| B-37 | Editar ou excluir um pixel = uma chamada por condição, sem atomicidade | degrada | faltando | P | Integrações |
| B-38 | Grupo de pixels sem "Usado por" no servidor e sem proteção ao esvaziar | cosmético | faltando | M | Integrações |
| B-39 | Grupo de pixels normalizado de um jeito na gravação e de outro no envio | cosmético | dívida | P | Integrações |
| B-40 | "Usado por" dos tokens faz uma chamada por token | cosmético | operação | P | Integrações |
| B-41 | Sem trilha de auditoria das mudanças de configuração | cosmético | operação | M | Integrações |
| B-42 | "Enviar pendentes" só funciona com configuração por domínio e não confere se está pago | degrada | faltando | M | Registros |
| B-43 | `amount_cents` estoura (erro 1264): checkout iniciado (rota pública) e painel sem teto de valor | degrada | bug | P | Registros |
| B-44 | Conferência manual: módulo não aplicado no servidor e sem guarda sobre pago/enviado | cosmético | permissão | P | Registros |
| B-45 | "Como identificamos o pagamento": valores fora do contrato e muitos NULL | degrada | bug | P | Registros |
| B-46 | Composição dos pagos: Pix direto Woovi e mensal GiveWP fora das fatias | cosmético | bug | P | Registros |
| B-47 | Conversão do checkout inflada por pagos sintéticos `givewp_` e `infopago_` | degrada | bug | P | Registros |
| B-48 | Busca de Doações não procura e-mail, nome completo nem telefone formatado | degrada | bug | P | Registros |
| B-49 | Registros manuais e Atribuição do app cortados em 1.000, sem total nem período | degrada | faltando | M | Registros |
| B-50 | Atribuição do app presa ao `daniel`; `/paid` ignora a ONG | cosmético | faltando | M | Registros |
| B-51 | Visão geral pede o funil de abandono a cada 8 s | degrada | operação | P | Registros |
| B-52 | `/records/query` recalcula todos os agregados em toda chamada, sem cache | degrada | operação | M | Registros |
| B-53 | Cotação USD-BRL presa em 429, consultada dentro da requisição | degrada | bug | P | Registros |
| B-54 | Perfil só com `metricas.view`: Análise → Conversão sem filtro de campanha e sem inativos | cosmético | faltando | P | Registros |
| B-55 | Envio Utmify/Meta que falha nunca é refeito | cosmético | faltando | M | Registros |
| B-56 | Coleta automática do Clarity desligada em produção | degrada | operação | P | Clarity |
| B-57 | Resultado da coleta do Clarity só no log | cosmético | faltando | P | Clarity |
| B-58 | Sem série histórica do Clarity (tendência e base para IA) | cosmético | faltando | M | Clarity |
| B-59 | Rótulo de `metricas.view` diz "Clarity", mas a permissão é de Análise → Conversão | cosmético | permissão | P | Clarity |
| B-60 | Cota do Clarity contada por dia UTC; coleta noturna come a cota da automática | cosmético | dívida | P | Clarity |
| B-61 | (Opcional) Guardar mapas de calor enviados (PNG/CSV) para análise por IA | cosmético | faltando | M | Clarity |
| B-79 | Dois projetos com o mesmo projeto do Clarity somam a cota e misturam os dados | degrada | bug | P | Clarity |
| B-80 | Sem `CLARITY_TOKEN_ENC_KEY`, Configurações → Clarity e a coleta dão 500 genérico | degrada | bug | P | Clarity |
| B-62 | Jest vermelho: 5 falhas fixas e 1 intermitente | degrada | bug | P | Operação |
| B-63 | Nenhum teste protege as rotas que o painel usa | degrada | operação | P | Operação |
| B-64 | Sem CI: push na `main` vai direto para produção | degrada | operação | M | Operação |
| B-65 | Deploy sem checagem de saúde nem rollback, com 1–3 s de 502 | degrada | operação | M | Operação |
| B-66 | pm2 roda o `npm`: limite de memória sem efeito e 1,6 s para desligar | degrada | operação | P | Operação |
| B-67 | Sem health check que consulte o banco nem monitor externo | degrada | operação | P | Operação |
| B-68 | Sem log por requisição, sem alerta de 5xx ou queda, payload da Meta (API de Conversões) com IP no log | degrada | operação | M | Operação |
| B-69 | Disco de produção em 88%, logs do nginx sem rotação | degrada | operação | P | Operação |
| B-70 | Backup só diário e no mesmo disco, sem binlog nem teste de restauração | degrada | operação | M | Operação |
| B-71 | Um pool só para leituras pesadas e webhooks, sem limite de tempo por consulta | degrada | operação | M | Operação |
| B-72 | Crons no processo web com trava em memória | degrada | operação | M | Operação |
| B-73 | Pix Automático: 429 do lusapayments gasta tentativa e pode abandonar o ciclo | degrada | bug | P | Operação |
| B-74 | `ensureIcTable` roda 22 DDL por tabela a cada processo novo | degrada | dívida | M | Operação |
| B-75 | Servidor compartilhado sem monitor de capacidade nem slow query log | degrada | operação | P | Operação |
| B-76 | Versão do Node não declarada | cosmético | dívida | P | Operação |
| B-77 | Byte NUL literal em `capi.service.ts` faz o git tratá-lo como binário | cosmético | dívida | P | Operação |
| B-78 | Documentação de operação ausente ou desatualizada | cosmético | dívida | P | Operação |
| B-81 | `ic-alerts` com alarme falso e mudo com o site fora; Telegram sem nova tentativa | degrada | operação | M | Operação |

**Total:** 81 itens: 8 bloqueia, 48 degrada e 25 cosmético.

**Antes de dar permissão a não-admin.** Não conceder a permissão indicada a quem não é admin antes de o item estar em produção:

- B-02: `abrigos.secret`, `abrigos.edit` e `abrigos.delete`;
- B-04 (com a parte do B-12 que vai no Lote 2): `usuarios.edit`, `usuarios.delete` e `usuarios.password`;
- B-08: `abrigos.edit` junto com qualquer `pixels.*`;
- B-10: `tokens.edit`;
- B-17: `registros.delete`, enquanto existirem as tabelas legadas `ic_cdm_mili` e `ic_ish_luna`.

B-05 e B-09 dependem de B-04 e B-08 e só entram depois deles.

---

## 1. Permissões e escopo

### B-01 · `GET /funnels` exige `abrigos.view`: quem só tem `registros.view` fica sem projetos
`degrada` · permissão · P

- **O que é:** o seletor de projeto e a página de entrada dependem de `GET /funnels`. O front chama essa rota para quem tem `abrigos.view` **ou** `registros.view`. O backend exige `abrigos.view`, e todas as permissões listadas são obrigatórias.
- **Evidência:**
  - backend: `webhooks-nest-back/src/funnels/funnels.controller.ts:27-37` (`@RequirePermissions("abrigos.view")` na linha 28) e `webhooks-nest-back/src/auth/permissions.guard.ts:28-29` (o decorator `RequireAnyPermissions`, "qualquer uma das permissões", já existe);
  - front: `src/app/core/project/projects.store.ts:78-79`, `src/app/core/auth/landing.ts:13-25` e `src/app/app.routes.ts:28,35` (Visão geral e Doações só pedem `registros.view`); o mock aceita as duas permissões (`src/mocks/handlers/funnels.ts:13`);
  - painel antigo: `webhooks-next-front/src/app/painel/page.tsx:18-31`, que também fica com a lista vazia no 403.
- **Hoje:** esse perfil recebe 403, o `ProjectsStore` fica em erro e a entrada manda para `/conta`. Não é regressão, porque o painel antigo também não atende esse perfil.
- **Proposta:**
  ```ts
  @Get()
  @RequireAnyPermissions("abrigos.view", "registros.view")
  async list(@Req() req: AuthedRequest) {
    const user = req.user!;
    const all = await this.funnels.list();
    const scoped = user.isAdmin ? all : all.filter((f) => user.allowedFunnelSlugs.includes(f.slug));
    const full = user.isAdmin || user.permissions.includes("abrigos.view");
    return { ok: true, funnels: full ? scoped : scoped.map(toFunnelOption) };
  }
  ```
  - `toFunnelOption` devolve `id`, `slug`, `name`, `isActive`, `donationRegionUs`, `utmifyDashboardTimezone`, `kind`, `modules`, `webhookProvider` e `wooviDirectDonationEnabled`.
  - A projeção também precisa de `funnelKey`, `leadMatchPixelKey` e das demais `*PixelKey`, ou então de uma marca `partial: true` tratada no `ProjectsStore`. Sem isso, a tela Pixels lança `TypeError` para quem tem `registros.view` + `pixels.view`: `src/app/features/integrations/pixels.page.ts:235` chama `pixelGroupUsage`, que em `src/app/domain/pixel-routing.ts:149` passa `f.funnelKey` (undefined na projeção) para `normalizePixelKey` (`src/app/domain/project-settings.ts:44-45`), e o `.trim()` quebra.
  - `GET /funnels/:slug` continua exigindo `abrigos.view`.
  - O mock passa a devolver a mesma projeção.
- **Risco:** baixo. Quem tem `abrigos.view` continua recebendo o formato de hoje. O usuário de API da régua (`registros.view` + `metricas.campanhas`) passa a receber a projeção. O argumento de que a projeção esconde segredos pesa pouco, porque `GET /api/ic/:slug` já expõe tudo sem login (B-18).
- **Teste:**
  - com só `registros.view` e escopo [A,B]: `GET /api/funnels` responde 200 com 2 itens, sem `webhookSecretPreview` nem `*TokenPreview`;
  - com `abrigos.view`: resposta idêntica à de hoje (snapshot);
  - sem nenhuma das duas: 403;
  - com `registros.view` + `pixels.view`: `/integracoes/pixels` abre sem erro;
  - `npm run contract` com esse usuário passa.

### B-02 · Rotas `/funnels/:id` (segredo, editar, excluir com DROP) ignoram o escopo
`bloqueia` · segurança · P

- **O que é:** `GET /funnels/:id/secret`, `PATCH /funnels/:id` e `DELETE /funnels/:id` só conferem a permissão. O `FunnelAccessGuard` só olha `:slug`. Um não-admin com escopo [A] lê o segredo, edita ou exclui qualquer projeto trocando o id, que é sequencial. A exclusão faz DROP das tabelas `ic_`/`wh_`.
- **Evidência:**
  - backend: `webhooks-nest-back/src/funnels/funnels.controller.ts:48-53`, `:61-71` e `:73-80`; `webhooks-nest-back/src/auth/funnel-access.guard.ts:28-29` ("sem slug, passa"); `webhooks-nest-back/src/funnels/funnels.service.ts:1354-1389` (DROP nas linhas 1371 e 1378);
  - mock: aplica escopo por id (`src/mocks/http.ts:112-119`, `src/mocks/handlers/funnels.ts:18,37,55`);
  - front: chama essas rotas em `payments.section.ts` (segredo), `settings.store.ts` (salvar) e `advanced.section.ts` (excluir).
- **Hoje:** `DELETE /api/funnels/<id de B>` com `abrigos.delete` e escopo [A] responde 200 e apaga `ic_b` e `wh_b` sem volta. Com o segredo de B dá para forjar webhook de pagamento.
- **Proposta:** criar um `FunnelIdAccessGuard` que resolve o slug pelo id. Como o `FunnelsController` não injeta Prisma, o lookup fica em `FunnelsService.slugById(id)` ou num guard com Prisma nos providers de `funnels.module.ts:12`. Os guards rodam antes do `ParseIntPipe`, então o guard converte o id por conta própria.
  ```ts
  const id = Number(req.params.id);
  if (user.isAdmin || !Number.isInteger(id)) return true;
  const slug = await this.funnels.slugById(id);            // null = não existe
  if (slug && user.allowedFunnelSlugs.includes(slug)) return true;
  throw new ForbiddenException({ ok: false, error: "FUNNEL_FORBIDDEN", message: "Você não tem acesso a este projeto." });
  ```
  O `FunnelAccessGuard` de hoje ainda diz "abrigo" (`webhooks-nest-back/src/auth/funnel-access.guard.ts:36`); alinhar os dois com o mock, que já diz "projeto" (`src/mocks/http.ts:118`). Falta decidir o que devolver ao não-admin quando o id não existe: 403 (acima, não revela se o projeto existe) ou 404. Hoje o mock responde 404 antes de checar o escopo; alinhar com a decisão.
- **Risco:** nenhum para admins. Antes do deploy, cruzar quem tem `abrigos.edit`, `abrigos.delete` ou `abrigos.secret` sem ser admin com `user_funnels`.
- **Teste:**
  - jest do controller: fora do escopo, as três rotas respondem 403 e `service.remove` não é chamado; no escopo, 200; admin, 200;
  - em homologação: DELETE fora do escopo responde 403 e `SHOW TABLES LIKE 'ic_b'` ainda lista a tabela.

### B-03 · Notas presas ao e-mail do Mateus; `notas.*` fora do catálogo
`bloqueia` · permissão · P

- **O que é:** o front libera Notas por `notas.view` e `notas.edit`. O backend libera `/panel-notes` só para `mateus@lscodesector.com` e não declara essas permissões. Por isso ninguém consegue receber o acesso.
- **Evidência:**
  - backend: `webhooks-nest-back/src/panel-notes/lembretes.guard.ts:14` e `:22-28` ("Área restrita."); `webhooks-nest-back/src/panel-notes/panel-notes.controller.ts:19-20`, sem `@RequirePermissions`; `webhooks-nest-back/src/panel-notes/panel-notes.module.ts:7-10`, sem `PermissionsGuard`; `webhooks-nest-back/src/auth/permissions.ts:21-42`, sem grupo `notas`; `webhooks-nest-back/src/users/users.service.ts:218-225` ("Permissão desconhecida"); `webhooks-nest-back/src/auth/read-only-surface.spec.ts:27,235,349`, que conta com o `LembretesGuard`;
  - front: `src/app/layout/nav.ts:46`, `src/app/app.routes.ts:127-130`, `src/app/core/auth/landing.ts:22` e `src/app/features/notes/notes.page.ts:138`;
  - mock: `src/mocks/handlers/misc.ts:316-343`.
- **Hoje:** todo admin que não é o Mateus vê "Notas" no menu e recebe 403. Marcar `notas.*` na Equipe devolve 400.
- **Proposta:**
  1. Trocar o `LembretesGuard` por `PermissionsGuard`: GET com `notas.view` e POST/PATCH/DELETE com `notas.edit`. As chaves entram sozinhas no catálogo.
  2. Em `permissions.ts`: `GROUP_LABELS.notas = "Notas"`, `"notas"` em `GROUP_ORDER` e os rótulos "Ver notas" e "Criar, editar e excluir notas".
  3. Migration só de dados, idempotente. `user_permissions` tem `@@unique([userId, permission])` em `prisma/schema.prisma:559`.
     ```sql
     INSERT IGNORE INTO `user_permissions` (`user_id`, `permission`)
     SELECT u.`id`, p.`permission` FROM `users` u
     JOIN (SELECT 'notas.view' AS `permission` UNION ALL SELECT 'notas.edit') p
     WHERE u.`email` = 'mateus@lscodesector.com';
     ```
  4. Tirar o `LembretesGuard` do `read-only-surface.spec` e apagar o arquivo do guard.
- **Risco:** o `PermissionsGuard` deixa qualquer admin passar, então todos os admins passam a ler as notas, que hoje são área pessoal do Mateus. Revisar o conteúdo de `panel_notes` com ele antes. O painel antigo continua funcionando para o Mateus: o front antigo mantém o filtro por e-mail, e o backend aceita porque a migration dá as permissões a ele. Não verificado: se `mateus@lscodesector.com` é admin. Se for, a migration não muda nada para ele, e o efeito da mudança é só abrir as notas aos outros admins.
- **Teste:**
  - o catálogo traz o grupo `notas`;
  - com `notas.view`: GET 200 e POST 403;
  - com `notas.edit`: criar, editar e excluir respondem 200;
  - sem nenhuma das duas: 403;
  - `read-only-surface.spec` verde.

### B-04 · Equipe: não-admin com `usuarios.*` mexe em admins e assume contas trocando e-mail
`bloqueia` · segurança · P

- **O que é:** o `PATCH /users/:id` só impede o não-admin de mudar `isAdmin`. No DELETE e na troca de senha só vale a regra do "último admin". Como o token carrega apenas o e-mail e o `SessionGuard` resolve o usuário por ele, trocar e-mails permite assumir outra conta.
- **Evidência:**
  - backend: `webhooks-nest-back/src/users/users.controller.ts:92-109` (só `isAdmin`, linha 101), `:112-120` e `:152-171` (`usuarios.password` vale para qualquer alvo); `webhooks-nest-back/src/users/users.service.ts:143-154` (a troca de e-mail só checa colisão); `webhooks-nest-back/src/auth/session.guard.ts:56-62`; `webhooks-nest-back/src/common/session-token.ts:7-11` (o payload é `{email, iat, exp}`);
  - front: `src/app/features/team/team.page.ts:127-146`; `src/app/features/team/user-dialogs.ts:66-67,90-94` (o e-mail é editável e vai no PATCH mesmo para não-admin);
  - mock: `src/mocks/handlers/users.ts:48-90` tem a mesma brecha.
- **Hoje:** um não-admin N com `usuarios.edit` guarda o próprio token T, troca o próprio e-mail para `n2@` e depois troca o e-mail de um admin para `n@`. A partir daí, T autentica a conta do admin. Com a mesma permissão ele desativa ou edita admins; com `usuarios.delete`, exclui; com `usuarios.password`, redefine a senha de um admin.
- **Proposta:**
  1. Regra "alvo admin só por admin" em `update`, `remove` e `changePassword`, passando ao service quem está agindo:
     ```ts
     if (!acting.isAdmin && target.isAdmin && target.id !== acting.id)
       throw new ForbiddenException({ ok: false, error: "ADMIN_PROTECTED", message: "Só administradores alteram ou excluem um administrador." });
     ```
  2. Não-admin não altera e-mail: 403 `EMAIL_ADMIN_ONLY`.
  3. Correção de fundo: `uid` no token e revogação quando o e-mail muda (B-12, passos 1 a 3 e 4c). Vai no mesmo lote do B-04: o bloqueio do passo 2 fecha a troca feita por não-admin, mas um e-mail trocado ou reaproveitado por um admin continua herdando os tokens antigos até o `uid` entrar.
  4. Front e mock: esconder Editar/Excluir/Redefinir senha em linhas de admin e deixar o e-mail só leitura para não-admin.
- **Risco:** baixo e sem migration. Antes do deploy, levantar quem já tem `usuarios.*` sem ser admin:
  ```sql
  SELECT u.email, p.permission FROM user_permissions p JOIN users u ON u.id = p.user_id
  WHERE p.permission LIKE 'usuarios.%' AND u.is_admin = 0;
  ```
- **Teste:**
  - não-admin com `usuarios.edit`: `PATCH /users/<admin> {isActive:false}` → 403; `{email}` em qualquer usuário → 403; `{name}` em não-admin → 200;
  - `usuarios.delete` sobre admin → 403; `usuarios.password` sobre admin → 403 e sobre não-admin → 200;
  - troca da própria senha → 200.

### B-05 · `usuarios.password` fora do catálogo; chave órfã trava a matriz de permissões
`degrada` · permissão · P

- **O que é:** a troca de senha confere `usuarios.password` à mão, sem decorator, e o catálogo só enxerga decorators. Além disso, o `PUT /users/:id/permissions` recusa a lista inteira quando ela tem **qualquer** chave fora do catálogo. Isso inclui chaves dadas por script e chaves de rotas que foram removidas.
- **Evidência:**
  - backend: `webhooks-nest-back/src/users/users.controller.ts:152-171`; `webhooks-nest-back/src/auth/permissions.registry.ts:19-47`; `webhooks-nest-back/src/users/users.service.ts:213-225`; `webhooks-nest-back/scripts/user-utils.ts:240-245` (o script grava qualquer chave que case com o formato); `webhooks-nest-back/src/auth/permissions.ts:52` (o rótulo "Resetar senha de outros" existe, mas não é usado);
  - front: `src/app/features/team/team.page.ts:141,167`; `src/app/features/team/user-dialogs.ts:241,266` (a matriz reenvia a lista inteira).
- **Hoje:** o admin não encontra "Redefinir senha" para conceder. Um usuário com chave órfã faz todo "Salvar" das permissões dele voltar 400.
- **Proposta:**
  ```ts
  // permissions.guard.ts: só declara no catálogo; quem confere é o handler
  export const DECLARED_PERMISSIONS_KEY = "declared_permissions";
  export const DeclarePermissions = (...p: string[]) => SetMetadata(DECLARED_PERMISSIONS_KEY, p);
  // permissions.registry.ts: coletar também DECLARED_PERMISSIONS_KEY
  // users.controller.ts, changePassword: @DeclarePermissions("usuarios.password")
  ```
  - Não usar `@RequireAnyPermissions`, porque barraria quem troca a própria senha.
  - O `setPermissions` passa a tolerar as chaves que o usuário **já tem**: `unknown = permissions.filter((k) => !registry.has(k) && !current.has(k))`.
  - Rótulo: "Redefinir senha de outros usuários (não administradores)".
  - Depende do B-04.
- **Risco:** sem o B-04, conceder essa permissão abre escalada para admin. O `read-only-surface.spec` não enxerga a chave declarada, e a troca de senha continua tratada como rota da própria conta.
- **Teste:**
  - o catálogo lista `usuarios.password`;
  - usuário com a chave órfã `x.y` no banco: PUT com `['x.y','registros.view']` → 200; PUT com `['z.w']` → 400;
  - troca da própria senha sem permissões → 200.

### B-06 · Quem cria o projeto não entra no escopo dele
`degrada` · permissão · P

- **O que é:** o `POST /funnels` não grava `user_funnels` para quem criou. O escopo é uma lista fechada e só muda por `PUT /users/:id/funnels`, que é exclusivo de admin.
- **Evidência:**
  - backend: `webhooks-nest-back/src/funnels/funnels.controller.ts:55-59` (não recebe `req.user`); `webhooks-nest-back/src/funnels/funnels.service.ts:751-933` (sem transação; o `CREATE TABLE` em `:925-931` faz commit implícito no MariaDB); `webhooks-nest-back/src/auth/session.guard.ts:56-80` (o escopo é relido a cada requisição);
  - front: `src/app/features/projects/new-project.page.ts:505-509`, `src/app/features/settings/settings.store.ts:50` e `src/app/app.routes.ts:97`;
  - mock: `src/mocks/handlers/funnels.ts:21-36` também não inclui quem criou.
- **Hoje:** o não-admin termina o assistente e cai em "Você não tem acesso a este abrigo." (mensagem atual do `FunnelAccessGuard`; ver B-02). Depois de recarregar, o projeto some da lista dele.
- **Proposta:** em `FunnelsService.create(input, actor)`, depois de `ensureIcTable`/`ensureWebhookTable` e fora de transação, gravar o vínculo. Se isso falhar, registrar no log e devolver `warnings: ["SCOPE_NOT_GRANTED"]` sem desfazer o projeto. No mock: `user.funnelIds.push(id)`.
  ```ts
  if (!actor.isAdmin) {
    await this.prisma.userFunnel.createMany({ data: [{ userId: actor.id, funnelId: row.id }], skipDuplicates: true });
  }
  ```
- **Risco:** baixo e aditivo. Quando um admin cria o projeto, nenhuma linha é gravada.
- **Teste:**
  - não-admin cria → `GET /funnels` já traz o projeto, `GET /funnels/<novo>` → 200 e a linha existe em `user_funnels`;
  - admin cria → nenhuma linha nova;
  - E2E: o assistente termina em Pagamentos sem erro.

### B-07 · Seletores de token e grupo vazios para quem edita ou cria projeto
`degrada` · permissão · P

- **O que é:** as Configurações e o assistente preenchem os seletores com `GET /utmify-tokens` e `GET /fb-pixel-routes`, que exigem `tokens.view` e `pixels.view`. É a decisão pendente de `docs/backend/05-permissoes-e-escopo.md` §6.
- **Evidência:**
  - backend: `webhooks-nest-back/src/utmify-tokens/utmify-tokens.controller.ts:31-35`; `webhooks-nest-back/src/fb-pixel-routes/fb-pixel-routes.controller.ts:35-43` (já filtra pelo escopo para não-admin); `webhooks-nest-back/src/utmify-tokens/utmify-tokens.service.ts:79-84` (a lista já vem mascarada);
  - front: `src/app/features/settings/settings.store.ts:61-68` (o `allSettled` engole o 403) e `src/app/features/projects/new-project.page.ts:362-365`;
  - painel antigo: `webhooks-next-front/src/app/painel/abrigos/page.tsx:28-34` tem o mesmo comportamento.
- **Hoje:** quem tem `abrigos.edit` sem `tokens.view` vê só "token #id". No assistente não há token nem grupo para escolher.
- **Proposta:**
  - `@RequireAnyPermissions("tokens.view", "abrigos.edit", "abrigos.create")` no `GET /utmify-tokens`;
  - `@RequireAnyPermissions("pixels.view", "abrigos.edit", "abrigos.create")` no `GET /fb-pixel-routes`, que continua filtrado pelo escopo;
  - o front não muda;
  - alternativa sem código: conceder `tokens.view`/`pixels.view` a quem configura projetos.
- **Risco:** quem edita projetos passa a ver o apelido e os 6 últimos caracteres dos tokens. As rotas de escrita não mudam. Ampliar a leitura de pixels antes do B-08 aumenta a superfície daquele problema.
- **Teste:**
  - com só `abrigos.edit`: `GET /utmify-tokens` → 200 sem o campo `token`; `POST /utmify-tokens` → 403; `GET /fb-pixel-routes` → 200 só com os grupos do escopo;
  - sem nenhuma das permissões → 403.

### B-08 · Não-admin aponta o projeto para o grupo de pixels de outro e ganha as rotas e o token Meta
`bloqueia` · segurança · P

- **O que é:** o escopo de pixels do não-admin é calculado a partir dos grupos de pixels **gravados** no projeto dele. O `PATCH /funnels` aceita qualquer grupo e não confere escopo.
- **Evidência:**
  - backend: `webhooks-nest-back/src/fb-pixel-routes/fb-pixel-routes.service.ts:95-120` e `:130-152`; `webhooks-nest-back/src/fb-pixel-routes/fb-pixel-routes.controller.ts:89-100` (`GET :id/token` devolve o token em texto puro a quem passa no escopo); `webhooks-nest-back/src/funnels/funnels.schema.ts:313-320` (só normaliza a chave); `webhooks-nest-back/src/funnels/funnels.controller.ts:61-71`;
  - front: o seletor oferece só os grupos do escopo (`src/app/features/settings/settings.store.ts:61-68`), mas a API aceita qualquer valor.
- **Hoje:** um não-admin com escopo {A}, `abrigos.edit` e `pixels.edit` faz `PATCH /funnels/<A> {"leadMatchPixelKey":"<grupo de B>"}` e recebe 200. Na requisição seguinte ele lista, edita e apaga as rotas de B e lê o token da Meta de B. As conversões do Checkout de A passam a cair no pixel de B.
- **Proposta:**
  - Criar `FbPixelRoutesService.assertPixelKeysAssignable(keys, slugs)`, exportado pelo módulo.
  - Para cada chave nova e diferente da atual, aceitar se ela já estava em `allowedFunnelKeys` **antes** da gravação, ou se o grupo não tem rotas (`fbPixelRoute.count({ where: { funnel: k } }) === 0`, ou seja, grupo novo).
  - Caso contrário, responder 403 `PIXEL_FUNNEL_FORBIDDEN` com "Você não pode apontar o projeto para um grupo de pixels de outro projeto."
  - Chamar a função em `create` e `update` de `/funnels` para não-admin, nas 6 colunas `*PixelKey` (`leadMatch`, `firstNameFallback`, `directDonationCard`, `directDonation`, `wooviDirectDonation` e `recurring`; `webhooks-nest-back/prisma/schema.prisma:64,78,123,129,148,165`), e em `saveDomainConfigs`/`saveSlugConfigs` quando o B-09 entrar. O `funnelKey` fica de fora: não é editável, é derivado do slug (`webhooks-nest-back/src/funnels/funnels.schema.ts:546`).
  - Conferência antes do deploy (repetir para as demais colunas `*_pixel_key`):
    ```sql
    SELECT a.slug, a.lead_match_pixel_key, b.slug AS dono FROM funnel_configs a
    JOIN funnel_configs b ON a.id <> b.id AND a.lead_match_pixel_key = b.funnel_key;
    ```
- **Risco:** grupos compartilhados que já existem continuam valendo, porque a checagem só roda quando a chave muda. Apontar para o grupo de outro projeto passa a exigir um admin.
- **Teste:**
  - `PATCH A {leadMatchPixelKey: B.funnelKey}` → 403 e a coluna não muda;
  - grupo novo sem rotas → 200;
  - repetir o valor atual → 200;
  - admin → 200;
  - depois da tentativa bloqueada, `GET /fb-pixel-routes/<id de B>/token` continua respondendo 403.

### B-09 · Escopo de pixels do não-admin considera só 3 grupos de pixels do projeto
`degrada` · permissão · P

- **O que é:** para não-admin, as rotas `/fb-pixel-routes` só aceitam os grupos de `funnelKey`, `leadMatchPixelKey` e `firstNameFallbackPixelKey`. O envio à Meta usa também os grupos do Pix direto, Cartão, Woovi, Recorrente, por domínio e por página.
- **Evidência:**
  - backend: `webhooks-nest-back/src/fb-pixel-routes/fb-pixel-routes.service.ts:88-121` (o comentário "as mesmas três chaves que o front oferece" já não vale);
  - backend, onde o envio usa as outras chaves: `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.service.ts:2474` (domínio), `:4193` (cartão), `:4499` (Pix direto), `:4529` (Woovi), `:4573` (recorrente) e `:2154` (página);
  - front: `src/app/domain/pixel-routing.ts:120-127` (6 cenários) e `src/app/features/settings/tracking-fields.ts:48` ("sem pixels cadastrados");
  - mock: `src/mocks/handlers/misc.ts:215-217` não aplica escopo.
- **Hoje:** um não-admin com escopo {A}, sendo `A.directDonationPixelKey='PIX_A'`: `GET /fb-pixel-routes` omite as rotas de PIX_A, `POST /fb-pixel-routes/batch {funnel:'PIX_A'}` responde 403 e o seletor mostra "PIX_A (sem pixels cadastrados)".
- **Proposta:** `allowedFunnelKeys` passa a juntar o `funnelKey` e as 6 colunas `*PixelKey`, `funnel_domain_configs.pixel_key` e `parsePixelKeys(funnel_slug_configs.pixel_keys)` dos projetos do escopo, em consultas sequenciais. **Só depois do B-08**, porque sem ele a ampliação aumenta a escalada. O mock passa a aplicar o mesmo escopo no GET.
- **Risco:** o não-admin passa a editar rotas de grupos que também servem projetos fora do escopo dele. Isso já acontece hoje com `funnelKey` e `leadMatchPixelKey` compartilhados.
- **Teste:**
  - as rotas de PIX_A aparecem e podem ser editadas;
  - os grupos usados por domínio e por página de A aparecem;
  - um grupo que A não usa → 403;
  - admin vê a mesma lista de hoje;
  - jest de `allowedFunnelKeys` cobrindo as 3 fontes.

### B-10 · Não-admin troca token Utmify usado por projetos fora do seu escopo
`bloqueia` · permissão · P

- **O que é:** a biblioteca de tokens é global. PATCH e DELETE não olham o escopo, mas o "Usado por" (`/usage`) é filtrado por ele. O não-admin vê "Nenhum projeto usa este token" e troca um valor que muda o envio de outros projetos.
- **Evidência:**
  - backend: `webhooks-nest-back/src/utmify-tokens/utmify-tokens.controller.ts:53-64`; `webhooks-nest-back/src/utmify-tokens/utmify-tokens.service.ts:58-77` (usage filtrado pelo escopo), `:170-192` (a propagação do novo valor grava em todos os projetos) e `:156-163` (a exclusão mantém o último texto copiado);
  - front: `src/app/features/integrations/tokens.page.ts:171-178`;
  - mock: `src/mocks/handlers/misc.ts:160-212`.
- **Hoje:** um não-admin com `tokens.edit` e escopo {A} troca o valor de um token usado por B, e B passa a enviar para outra conta sem ninguém de B saber. A exclusão desvincula B, mas B continua enviando com o último texto, então não derruba o envio.
- **Proposta:**
  - `/usage` devolve também `outOfScopeCount` (aditivo).
  - Para não-admin, PATCH com o campo `token` quando há vínculo fora do escopo → 403 `TOKEN_OUT_OF_SCOPE`: "Este token também é usado por projetos fora do seu acesso. Peça a um administrador."
  - No DELETE, bloquear da mesma forma ou só avisar (decisão).
  - Trocar só o apelido ou o ativo/inativo continua liberado.
  - Front: mostrar "e mais N projetos fora do seu acesso". Mock com a mesma regra.
- **Risco:** não-admins que administram tokens compartilhados perdem a troca do valor.
- **Teste:**
  - `PATCH {token}` → 403; `{label}` → 200;
  - token usado só por A → 200;
  - `/usage` do token de B → `usage: []` e `outOfScopeCount: 1`;
  - admin → 200.

---

## 2. Segurança

### B-11 · Login sem limite de tentativas, com diferença de tempo e 429 sem mensagem
`degrada` · segurança · M

- **O que é:** não há limite de tentativas por conta. O `scrypt` síncrono trava o processo a cada tentativa. Um e-mail inexistente responde mais rápido, porque o hash não roda. O único freio é o do nginx, por IP, e pela Vercel o nginx só vê os IPs da própria Vercel.
- **Evidência:**
  - backend: `webhooks-nest-back/src/auth/auth.controller.ts:19-37`; `webhooks-nest-back/package.json` (sem `@nestjs/throttler`); `webhooks-nest-back/src/auth/auth.service.ts:26` (`scryptSync`) e `:53-55` (sem usuário, pula o hash); `webhooks-nest-back/src/common/request-meta.ts:21-33` (`extractClientIp` confia em `CF-Connecting-IP` e no 1º `X-Forwarded-For`, que o cliente pode forjar);
  - front: `vercel.json:8`; `src/app/core/api/api-error.ts:27-36` (429 vira `unknown`) e `:56-66`; `src/app/features/auth/login.page.ts:154-162`;
  - produção (não reconfirmado): o nginx vê faixas de IP da AWS (a Vercel) e a borda devolveu 429 em HTML no login em 24/09 às 21:49 e em 12 respostas a `GET /` em 25/09, entre 08:04 e 08:05. A configuração do limite (aaPanel/nginx) não foi lida.
- **Hoje:** tentativas ilimitadas para quem chama `api.example.com` direto. Pela Vercel, o limite por IP da borda pune todos os usuários ao mesmo tempo e pode devolver 429 a todo o painel no ciclo de 8 s da Visão geral. A tela mostra "Algo deu errado."
- **Proposta:**
  1. Limitador em memória no `AuthController`, sem dependência nova, com duas chaves:
     - **por e-mail:** 10 falhas em 15 min viram atraso progressivo (1, 2, 4… até 30 s) e depois 429. Um bloqueio curto não deixa o atacante trancar a conta da vítima.
     - **por IP real:** só de fonte confiável, com `app.set("trust proxy", "loopback")` + `req.ip`, e `X-Forwarded-For` só quando o salto anterior for a Vercel. Nunca usar `extractClientIp` para segurança. Sem IP confiável, nada de chave global por IP, ou então teto alto (ex.: 300 em 15 min).
  2. 429 em JSON com `Retry-After`: `{ ok:false, error:"TOO_MANY_ATTEMPTS", message:"Muitas tentativas. Aguarde alguns minutos e tente de novo.", retryAfterSec }`, igual para e-mail inexistente.
  3. `crypto.scrypt` assíncrono e hash fictício quando o usuário não existe, para o tempo de resposta não revelar se o e-mail existe.
  4. Borda (Lote 0, sem código): revisar o limite por IP do aaPanel/nginx para `/api`. Liberar as faixas de IP da Vercel ou tirar `/api` da defesa contra excesso de requisições, deixando o limite por conta no Nest (passo 1). Quem fizer a revisão anota a regra atual antes de mudar.
  5. nginx: `limit_req_status 429` e `error_page 429` devolvendo o mesmo JSON.
  6. Mock: 429 depois de 5 falhas.
- **Risco:** o limitador em memória vale por processo, o que é aceitável com uma instância. Uma chave errada, só com o IP da Vercel, bloquearia todo mundo junto, então testar pela Vercel antes e confirmar como ela repassa o IP do cliente. Tirar `/api` da defesa da borda antes do passo 1 deixa o login sem nenhum limite para quem chama o servidor direto: fazer as duas coisas perto uma da outra, ou liberar só as faixas da Vercel.
- **Teste:**
  - 3 abas do painel abertas pela Vercel por 10 min: nenhum 429 no log do nginx;
  - a 11ª falha para o mesmo e-mail é atrasada ou recebe 429 com a mensagem em pt-BR;
  - 20 tentativas trocando `CF-Connecting-IP` continuam contando no e-mail;
  - outro e-mail entra normalmente;
  - diferença de tempo médio entre e-mail inexistente e senha errada abaixo de 20 ms em 100 amostras.

### B-12 · Sessões não podem ser revogadas (Sair, troca de senha, e-mail reaproveitado)
`degrada` · segurança · M

- **O que é:** o token não tem estado no servidor. Dura 12 h e fica no `sessionStorage`, ou dura 30 dias e fica no `localStorage` quando a pessoa marca "Permanecer conectado" (`webhooks-nest-back/src/auth/auth.controller.ts:7-8`). "Sair" só descarta o token no navegador. A troca de senha não derruba nada. O token se prende ao e-mail, não ao id do usuário.
- **Evidência:**
  - backend: `webhooks-nest-back/src/auth/auth.controller.ts:39-45`; `webhooks-nest-back/src/auth/session.guard.ts:47-70` (não olha o `iat`); `webhooks-nest-back/src/common/session-token.ts:7-11`; `webhooks-nest-back/prisma/schema.prisma:512-528` (`User` sem coluna de revogação); `webhooks-nest-back/src/users/users.service.ts:194-210`;
  - front: `src/app/core/auth/session.service.ts:82-86`, `src/app/core/auth/token-store.ts:47-51` e `src/app/features/account/account.page.ts:82-88,133`;
  - mock: a revogação é global, pela DevToolbar (`src/mocks/http.ts:63-64`).
- **Hoje:** um token vazado vale até o fim da validade (12 h, ou 30 dias com "Permanecer conectado") mesmo depois de "Sair" e da troca de senha. Um e-mail reaproveitado herda tokens antigos (B-04). Só desativar o usuário corta tudo na hora (`session.guard.ts:64-70`).
- **Proposta:**
  1. Migration aditiva: `ALTER TABLE users ADD COLUMN sessions_revoked_at DATETIME(3) NULL;`.
  2. `SessionGuard`: `if (user.sessionsRevokedAt && payload.iat < Math.floor(user.sessionsRevokedAt.getTime() / 1000))` → 401 `SESSION_REVOKED`, "Sessão encerrada. Entre novamente."
  3. Tokens novos levam `uid`. Se `payload.uid` existir e for diferente de `user.id` → 401. Tokens do painel antigo, sem `uid`, continuam valendo pelo e-mail.
  4. Gravar a coluna com a hora do Node:
     - (a) em `POST /auth/logout-all` (rota nova, com `SessionGuard`);
     - (b) na troca de senha de outro usuário;
     - (c) na troca de e-mail;
     - (d) na troca da própria senha, que também devolve `{ ok, id, token, expiresAt }` novos.
  5. Não gravar ao desativar o usuário, porque isso já corta tudo.
  6. `POST /auth/logout-all` entra em `SELF_SERVICE` no `webhooks-nest-back/src/auth/read-only-surface.spec.ts:76`: é rota mutante sem permissão, e sem isso o spec volta a ficar vermelho (B-62, B-64). Se o "Sair" comum também revogar (decisão), ele ganha `SessionGuard` e passa de `PUBLIC_MUTATING` para `SELF_SERVICE`.
  7. Front: botão "Sair de todos os dispositivos" e troca do token depois de mudar a senha. Mock: revogação por usuário.
  - **Divisão por lote:** os passos 1 a 3 e o 4c vão no Lote 2, com o B-04; o resto fica no Lote 4.
- **Risco:** com a coluna vazia, nada muda. Trocar a senha do usuário da API da régua derruba os tokens de longa duração dele (`scripts/issue-api-token.ts`), e senha trocada derruba a sessão no painel antigo. Avisar antes.
- **Teste:**
  - com duas sessões, `logout-all` derruba as duas com 401 `SESSION_REVOKED`;
  - admin redefine a senha de X → os tokens de X dão 401;
  - X troca a própria senha → o token devolvido vale e o antigo dá 401;
  - excluir X e recriar com o mesmo e-mail → o token antigo com `uid` dá 401;
  - token do painel antigo continua aceito;
  - `read-only-surface.spec` verde com `POST /auth/logout-all` em `SELF_SERVICE`;
  - `prisma migrate deploy` roda sem erro numa cópia do banco.

### B-13 · `AUTH_SECRET` sem rotação, `.env` sem validação no boot, cabeçalhos expostos
`degrada` · segurança · M

- **O que é:** o mesmo segredo assina as sessões do painel e os tokens de API de longa duração, sem id de chave. Trocar o segredo derruba tudo. Uma variável faltando só aparece quando o código a usa.
- **Evidência:**
  - backend: `webhooks-nest-back/src/common/session-token.ts:19-50` (uma chave só, também usada por `scripts/issue-api-token.ts`); `webhooks-nest-back/src/app.module.ts:31` (`ConfigModule.forRoot` sem `validate`); `webhooks-nest-back/src/main.ts:7-58` (não desliga `x-powered-by`);
  - produção (não reconfirmado): `curl -I .../api/auth/health` mostra `x-powered-by: Express` e nenhum HSTS.
- **Hoje:** não dá para rotacionar o segredo sem deslogar todos e invalidar os tokens de API. Um `.env` incompleto sobe sem aviso.
- **Proposta:**
  1. `src/config/env.schema.ts` (zod) em `ConfigModule.forRoot({ isGlobal: true, validate })`. `AUTH_SECRET` (mínimo de 32 caracteres) e `DATABASE_URL` passam a ser obrigatórios. Segredos de webhook vazios em produção geram log de erro e aviso no Telegram no boot. `CLARITY_TOKEN_ENC_KEY` entra no esquema como aviso, não fatal: ausente ou fora de 32 bytes em base64, o boot avisa (B-80).
  2. `AUTH_SECRET_PREVIOUS`, aceito só na verificação, com `kid` opcional no payload. Rotação documentada no runbook (B-78).
  3. `app.disable("x-powered-by")` e HSTS no nginx.
- **Risco:** uma validação estrita pode impedir o boot. Começar com aviso e só tornar fatais `AUTH_SECRET` e `DATABASE_URL`.
- **Teste:**
  - boot sem `AUTH_SECRET` falha com mensagem clara;
  - token assinado com a chave anterior é aceito enquanto `PREVIOUS` existir e recusado depois;
  - `curl -I` sem `x-powered-by` e com HSTS.

### B-14 · Webhook aceita qualquer chamada quando o projeto não tem segredo
`degrada` · segurança · P

- **O que é:** sem `webhookSecret`, `POST /wh/infopago/direct/:slug` não confere nada. O assistente permite criar projeto brasileiro sem segredo, e a API permite apagar o segredo. Na Iugu, o `IUGU_WEBHOOK_SECRET` vazio também desliga a checagem do cabeçalho, mas a fatura é reconsultada na API da Iugu antes de marcar como pago (`webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.controller.ts:650`, `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.service.ts:3005-3023`). Lá o risco se limita a chamadas forjadas que geram reconsultas e ruído no log.
- **Evidência:**
  - backend: `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.controller.ts:1476-1492` (`:1486-1487`: sem segredo, retorna), chamada em `:744`; `:702-704` (Iugu); `webhooks-nest-back/src/funnels/funnels.schema.ts:69-76` (`null` ou `''` vira `null`) e `:422` (padrão `null`); `webhooks-nest-back/.env.example:57`;
  - front: `src/app/features/projects/new-project.page.ts:388` ("Segredo do webhook: não definido"); `src/app/features/settings/payments.section.ts:245-246`; `src/app/domain/project-settings.ts:154-158` (a URL exibida vem sem `?key=`).
- **Hoje:** num projeto BR sem segredo, um POST forjado responde 200, marca o registro como pago e envia à Utmify e à Meta.
- **Proposta:**
  1. No `create` (BR, `kind` `full`), **exigir** o segredo: 400 "Informe o segredo do webhook (mínimo de 16 caracteres)." Não gerar um sem avisar: o webhook passaria a exigir um `?key=` que ninguém copiou. Se a decisão for gerar, devolver o segredo uma única vez na resposta do POST.
  2. PATCH com `null` ou `''` → 400.
  3. `webhookSecretSet: boolean` no projeto devolvido pela API.
  4. Flag `REQUIRE_WEBHOOK_SECRET=1`, desligada por padrão, que recusa chamadas sem segredo. Ligar só depois de cadastrar o segredo em todos os projetos.
  5. Aviso no boot quando `IUGU_WEBHOOK_SECRET` estiver vazio (B-13).
  - Conferência:
    ```sql
    SELECT slug FROM funnel_configs WHERE is_active = 1 AND givebutter_enabled = 0 AND (webhook_secret IS NULL OR webhook_secret = '');
    ```
    O campo `donationRegionUs` é gravado na coluna `givebutter_enabled` (`webhooks-nest-back/prisma/schema.prisma:170`).
- **Risco:** ligar a flag antes de cadastrar o segredo na InfoPago derruba o recebimento.
- **Teste:**
  - POST BR sem segredo → 400;
  - `PATCH {webhookSecret:null}` → 400;
  - com a flag ligada, projeto sem segredo → 401;
  - com o `?key=` certo → 200.

### B-15 · Segredos de webhook em `?key=` ficam no log do nginx
`degrada` · segurança · M

- **O que é:** vários webhooks recebem o segredo na query. No InfoPago direto esse é o único caminho prático. O nginx grava a linha inteira da requisição.
- **Evidência:**
  - backend: `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.controller.ts:1478-1489` (InfoPago: "o `?key=` é o caminho prático") e `:1456-1467` (GiveWP); `webhooks-nest-back/.env.example:37-39` e `:47-48` (Woovi: "use este mesmo valor no `?key=`");
  - produção (não reconfirmado): log de acesso no formato `combined`, com 3,6 GB e sem rotação desde 29/05.
- **Hoje:** quem tiver o log, um backup ou uma cópia dele obtém os segredos e pode forjar confirmações de pagamento onde não há reconsulta ao gateway.
- **Proposta:**
  1. No nginx do site, logar a URI sem a query nas rotas de webhook: `map $request_uri $log_uri { "~^(?<p>[^?]*)\?" "$p?[redacted]"; default $request_uri; }` e um `log_format` próprio que inclua `$request_time`.
  2. Arquivar o log atual com acesso restrito e depois truncar (B-69).
  3. Rotacionar os segredos projeto a projeto, aceitando o anterior durante a troca: coluna aditiva `webhook_secret_prev`, e `verifyInfopagoDirectSecret` testa os dois. Na Woovi, `verifySecretAgainstMany` já aceita vários.
  4. Onde o gateway permitir, cabeçalho em vez de `?key=`.
- **Risco:** rotacionar sem aceitar o segredo anterior derruba as confirmações até a URL ser trocada no gateway.
- **Teste:**
  - depois do `nginx -s reload`, `grep -c 'key=' <log do dia>` = 0 e os webhooks continuam respondendo 200;
  - com `_prev` preenchido, os dois segredos passam; depois de limpar, o antigo recebe 401.

### B-16 · Captura temporária da Woovi ainda pública, log com CPF no git, corpo de 15 MB em tudo
`degrada` · segurança · P

- **O que é:**
  - O módulo `WhWooviCapture` se declara temporário, mas continua registrado. Ele aceita qualquer POST sem segredo e grava corpo e cabeçalhos inteiros em disco, sem remover dados sensíveis.
  - `woovi-capture.log` está versionado com payload real de pagamento.
  - Todas as rotas aceitam 15 MB de corpo.
- **Evidência:**
  - backend: `webhooks-nest-back/src/wh-woovi-capture/wh-woovi-capture.controller.ts:15-19` ("este módulo inteiro sai"), `:37`, `:45` (`headers: req.headers`) e `:59` (`appendFile` em `captures/woovi.jsonl`); `webhooks-nest-back/src/app.module.ts:48`; `webhooks-nest-back/src/auth/read-only-surface.spec.ts:54`; `webhooks-nest-back/src/main.ts:26-27`;
  - `git ls-files` inclui `woovi-capture.log`. Pela auditoria, ele tem 2 CPFs, 3 CNPJs e nomes completos (conteúdo não reproduzido aqui).
- **Hoje:** qualquer pessoa grava até 15 MB por requisição no disco de produção, que está em 88% (B-69). Dados pessoais de pagadores estão no histórico do git.
- **Proposta:**
  1. Confirmar no painel da Woovi que nenhum webhook aponta para `/api/wh/woovi/capture`. Depois, remover o módulo e a entrada da allowlist.
  2. `git rm --cached woovi-capture.log` e acrescentar `*.log` ao `webhooks-nest-back/.gitignore` (o `/captures` já está lá).
  3. Decidir se o histórico será reescrito (`git filter-repo` e force-push combinado com o `deploy.sh`) e registrar o caso para a LGPD.
  4. Corpo de até 256 kB por padrão. Os 15 MB ficam só para `/records/(query|facets|stats)` e `/public/*`. Manter o `verify` que preenche `req.rawBody`, porque a Woovi assina sobre os bytes crus (`main.ts:10-17`).
- **Risco:** um gatilho da Woovi que ainda aponte para a captura passa a receber 404. Ele só gravava, então nenhum pagamento se perde. Antes de baixar o limite de corpo, medir o maior payload de webhook já gravado em `wh_*`.
- **Teste:**
  - `POST /api/wh/woovi/capture` → 404;
  - `read-only-surface.spec` verde;
  - `git ls-files | grep -c '\.log$'` = 0;
  - `/wh/woovi` e `/wh/woovi/direct` continuam respondendo 200;
  - `POST /api/ic/:slug` com 1 MB → 413.

### B-17 · `GET /ic_cdm_mili` e `/ic_ish_luna` públicos com dados pessoais; exclusão sem escopo
`bloqueia` · segurança · P

- **O que é:** as listagens legadas não têm guard, e o backend não tem guard global. Elas devolvem até 5.000 doadores com nome, e-mail e telefone. O `POST .../delete` exige `registros.delete`, mas não confere o escopo.
- **Evidência:**
  - backend: `webhooks-nest-back/src/ic-ish-luna/ic-ish-luna.controller.ts:32-45` e `webhooks-nest-back/src/ic-cdm-mili/ic-cdm-mili.controller.ts:32-45` (GET sem `@UseGuards`); `:93-100` nos dois (delete sem escopo); não há `APP_GUARD` em `src`;
  - front: o painel novo não usa essas rotas, porque lê pela rota de registros com escopo;
  - painel antigo: `webhooks-next-front/src/lib/backend.ts:122,127` chama sem `Authorization`.
- **Hoje:** `curl https://api.example.com/api/ic_ish_luna?limit=5000` devolve os dados sem token, a não ser que o nginx bloqueie (a configuração dele não está no repositório). Não confirmado em produção.
- **Proposta:**
  0. Lote 0, sem código: conferir se `GET /api/ic_ish_luna?limit=1` sem token responde 200 ou 401 e anotar. Se vazar, aplicar já o paliativo no nginx (abaixo), conferindo antes o efeito no painel antigo.
  1. Primeiro, o painel antigo passa a enviar Bearer nessas chamadas, ou as páginas legadas saem dele (decisão 19).
  2. Depois, no backend: `SessionGuard` + `PermissionsGuard` + `registros.view` no GET, e `assertLegacyScope(user, "ish-luna" | "cdm-mili")` no GET e no delete. O POST de captura continua público.
  - O paliativo no nginx (`limit_except POST { deny all; }`) também corta as páginas legadas do painel antigo se elas passam pelo nginx. Conferir antes.
- **Risco:** subir o backend antes do painel antigo quebra `/painel/ish-luna` e `/painel/cdm-mili` com 401.
- **Teste:**
  - sem token → 401;
  - não-admin fora do escopo → 403;
  - POST de captura sem token → 200;
  - delete fora do escopo → 403;
  - as páginas do painel antigo carregam.

### B-18 · `GET /api/ic/:slug` (público) devolve o cadastro inteiro do projeto
`cosmético` · segurança · M

- **O que é:** a rota que os sites usam para contatos e para o termômetro de arrecadação devolve o projeto completo, sem login e até para projeto inativo. Isso inclui os previews dos tokens Utmify, `webhookSecretPreview`, os ids de token, a conta de anúncio Meta, a conta InfoPago, os nomes de tabela e os módulos.
- **Evidência:**
  - backend: `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.controller.ts:197-201`; `webhooks-nest-back/src/funnels/funnels.service.ts:455` (`toPublic`) e `:653-656` (não exige projeto ativo);
  - quem lê a rota (grep por `api/ic/` nos repositórios dos sites): `example.org/src/lib/site.ts`, `soshumanhelp.com/lib/termometro.ts`, `humanhelp.example.org/lib/termometro.ts`, `humanhelp.example.org/lib/contatos-pagina.tsx`, `doe.caioprotetor.org/src/lib/hooks/use-shelter-phone.ts` e páginas HTML antigas de `donate.kylerescuer.org`.
- **Proposta:** uma função `toPublicSite` que remove campos por lista de exclusão, mais segura para compatibilidade do que listar os campos permitidos. Ligar por env (`IC_PUBLIC_MINIMAL=1`), para poder voltar atrás sem build. Antes, registrar os campos que cada site lê (ver "Confirmações externas").
  ```ts
  const SITE_HIDDEN = [/TokenPreview$/, /UtmifyTokenId$/, /^webhookSecretPreview$/, /^metaAdAccount/, /^infopagoAccount$/, /TableName$/];
  export const toPublicSite = (f: PublicFunnel) =>
    Object.fromEntries(Object.entries(f).filter(([k]) => !SITE_HIDDEN.some((re) => re.test(k))));
  ```
- **Risco:** um site que leia um campo removido quebra sem avisar. Por isso a env.
- **Teste:**
  - `GET /api/ic/<slug>` sem nenhuma chave que case `/Preview$|TokenId$|metaAdAccount|infopagoAccount|TableName$/`;
  - snapshot das chaves no jest;
  - os sites mostram contatos e termômetro como antes.

### B-19 · Troca da própria senha não pede a senha atual
`cosmético` · segurança · P

- **Evidência:**
  - backend: `webhooks-nest-back/src/users/users.schema.ts:34-36` (só `password`) e `webhooks-nest-back/src/users/users.controller.ts:152-171`;
  - front: `src/app/features/account/account.page.ts:52-56,133`.
- **Hoje:** quem tem um token válido troca a senha e fica com a conta de vez.
- **Proposta:**
  - `currentPassword` opcional no schema, obrigatório quando `acting.id === id`;
  - senha errada → 400 `WRONG_PASSWORD` ("Senha atual incorreta."), contando no limitador do B-11;
  - a redefinição feita por admin não exige a senha atual;
  - ativar pela env `REQUIRE_CURRENT_PASSWORD=1` só depois de adaptar o painel antigo;
  - front e mock ganham o campo "Senha atual".
- **Risco:** o painel antigo troca a própria senha sem `currentPassword` e quebraria com a flag ligada. Por isso a flag só liga depois de adaptá-lo ou de desligá-lo.
- **Teste:**
  - com a flag: sem `currentPassword` → 400; errada → 400; certa → 200;
  - flag desligada → comportamento de hoje;
  - admin redefinindo a senha de outro → 200.

### B-20 · Proteção do último admin sujeita a corrida
`cosmético` · bug · P

- **Evidência:** `webhooks-nest-back/src/users/users.service.ts:125-133`, `:159-163`, `:186-190` e `:292-304`. A contagem acontece antes da escrita e fora de transação.
- **Hoje:** dois admins que se rebaixam ou se desativam ao mesmo tempo passam os dois pela checagem, e o sistema fica sem admin. A recuperação é só por SQL.
- **Proposta:** transação com lock:
  ```ts
  await this.prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM users WHERE is_admin = 1 AND is_active = 1 FOR UPDATE`;
    if ((await tx.user.count({ where: { isAdmin: true, isActive: true, id: { not: id } } })) === 0) throw lastAdmin();
    await tx.user.update(/* ou delete */);
  });
  ```
- **Risco:** muito baixo. O lock cobre só as linhas de admin e dura milissegundos. Sem migration.
- **Teste:** com 2 admins, duas desativações em paralelo: exatamente uma recebe 403 `LAST_ADMIN`.

### B-21 · CORS só libera GET, POST e OPTIONS
`cosmético` · operação · P

- **Evidência:**
  - backend: `webhooks-nest-back/src/main.ts:43-54` (`methods` na linha 45; origem padrão `*`);
  - front: `public/config.json` (`apiBaseUrl: "/api"`) e `vercel.json:8`.
- **Hoje:** não afeta, porque a Vercel reescreve `/api` para a mesma origem. Se a API for chamada de outra origem (topologia B de `docs/backend/02-ligacao-ao-backend.md` §3, preview com URL absoluta), todo PATCH, PUT e DELETE falha no preflight.
- **Proposta:** `methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]`. Na topologia B, preencher `ALLOWED_ORIGINS` explicitamente em vez de `*`.
- **Risco:** nenhum para os webhooks (servidor a servidor, sem CORS) nem para a topologia atual. Só amplia os métodos do preflight; o Bearer não usa cookie, então não abre CSRF. Não combinar origem `*` com `credentials` (B-22).
- **Teste:** `curl -si -X OPTIONS .../api/funnels/1 -H 'Origin: http://localhost:4200' -H 'Access-Control-Request-Method: PATCH'` → 204 com PATCH em `Access-Control-Allow-Methods`.

### B-22 · Modo cookie httpOnly não existe (opcional)
`cosmético` · faltando · G

- **Evidência:**
  - backend: `webhooks-nest-back/src/auth/session.guard.ts:41-45` (só Bearer); `webhooks-nest-back/src/auth/auth.controller.ts:19-45` (não grava cookie);
  - front: `src/app/core/api/interceptors.ts:19-24`; `src/app/core/auth/session.service.ts:43-48,68-71` (sem token guardado, a sessão é anônima).
- **Hoje:** `authMode: "cookie"` entra e volta ao login no reload.
- **Proposta:**
  - login com `X-Auth-Mode: cookie` grava o cookie `httpOnly`, `secure` e `SameSite`, e o corpo vem sem `token`;
  - o guard lê o Bearer ou o cookie;
  - CSRF: `X-Requested-With` obrigatório fora de GET;
  - o logout expira o cookie;
  - escolher nome e atributos (`docs/backend/01-mudancas-auth.md` §6 sugere `nova_session` com `SameSite=Lax; Path=/`) e atualizar esse documento;
  - nunca combinar com `ALLOWED_ORIGINS="*"` e `credentials`.
- **Risco:** só ativa com o cabeçalho, então Bearer e o painel antigo não mudam. Não é necessário para a v1.
- **Teste:**
  - login com `X-Auth-Mode: cookie` → `Set-Cookie` com `HttpOnly; Secure` e o `SameSite` escolhido, corpo sem `token`;
  - `GET /users/me` só com o cookie → 200;
  - escrita com o cookie e sem `X-Requested-With` → 403;
  - logout expira o cookie, e a chamada seguinte dá 401.

---

## 3. Contrato e bugs que o painel sente

### B-23 · Análise → Conversão dá 404: rota removida em `6a95b47`
`bloqueia` · bug · P

- **O que é:** o commit do Clarity removeu `POST /funnels/:slug/metrics/user-agent` com a justificativa de que "nada usava". O painel novo e o antigo usam essa rota.
- **Evidência:**
  - backend: `webhooks-nest-back/src/metrics/metrics.controller.ts:36` e `:58` (só `GET metrics/funnels` e `POST metrics/campaign-revenue`); `git show 6a95b47` (−39, −843 e −277 linhas); `b5e8abb` em `origin/fix/restaura-analise-ua`, fora da `main` (+1156 linhas nos mesmos 3 arquivos);
  - front: `src/app/core/api-services/metrics.api.ts:13`; `src/app/features/analysis/analysis.page.ts:60-69` (com 404 mostra "Análise indisponível no servidor", commit `ce01426`); `src/app/app.routes.ts:64-69`; `src/app/core/auth/landing.ts:20`;
  - painel antigo: `webhooks-next-front/src/lib/metrics.ts:171`;
  - produção (não reconfirmado): 404 dessa rota no nginx em 24 e 25/09.
- **Hoje:** a Conversão fica sem dados para todos. Quem só tem `metricas.view` entra direto nela.
- **Proposta:**
  - revisar `b5e8abb` e rodar `npx jest` na branch (a rota volta com `metricas.view` e não pode cair na allowlist pública);
  - fazer o merge na `main`;
  - é o mesmo código que rodou até 24/09: sem migration, com os mesmos guards (`SessionGuard`, `PermissionsGuard`, `FunnelAccessGuard`, `metricas.view`) e cache de 5 min;
  - no mesmo PR, o rótulo do B-59.
- **Risco:** a consulta varre a `ic_<slug>` do período, cerca de 5 s a frio no maior projeto, ocupando 2 conexões. O cache vale por processo. Publicar fora da varredura de cobrança (enquanto `ic-cycle-charges` roda; ver "Ordem sugerida") e medir a primeira chamada no maior projeto.
- **Teste:**
  - `npm run contract -- --metrics` sem ✗;
  - `curl` → 200 com `metrics.segments`; a segunda chamada vem com `cached: true` e `refresh: true` devolve `cached: false`;
  - sem a permissão → 403; fora do escopo → 403 `FUNNEL_FORBIDDEN`; `dataFrom` inválido → 422.

### B-24 · Login devolve `user` só com e-mail; `expiresAt` fora do `exp`; 200 sem token
`degrada` · bug · P

- **Evidência:**
  - backend: `webhooks-nest-back/src/auth/auth.service.ts:70` (`return { email: user.email }`); `webhooks-nest-back/src/auth/auth.controller.ts:28-36` (sem `AUTH_SECRET` responde 200 sem token; `expiresAt` na linha 35 usa outro `Date.now()`); `webhooks-nest-back/src/common/session-token.ts:39-50` (não devolve o `exp`);
  - front: `src/app/core/models/auth.ts:14-19` (`user: CurrentUser`); `src/app/core/auth/session.service.ts:68-79` (usa `res.user` se `/users/me` falhar) e `:98-106` (`u.permissions.includes` lança `TypeError`);
  - mock: `src/mocks/handlers/auth.ts:17`.
- **Hoje:**
  - se `/users/me` falhar logo depois do login, o painel entra com um usuário sem permissões, e o menu e as telas quebram;
  - sem `AUTH_SECRET`, o login "funciona" e o painel entra em laço de 401.
- **Proposta:**
  - o login devolve `{ id, email, name, isAdmin, permissions }`, com as permissões incluídas no `findUnique`;
  - `issueSessionToken` devolve o `exp`, e `expiresAt = new Date(exp * 1000)`;
  - sem `AUTH_SECRET`: 503 `AUTH_NOT_CONFIGURED`, "Login indisponível no momento.";
  - atualizar o `auth.controller.spec`.
- **Risco:** nenhum para o painel antigo, que só lê `user.email`.
- **Teste:**
  - `user` com as 5 chaves e `permissions` igual a `/users/me`;
  - `Date.parse(expiresAt) === exp * 1000`;
  - sem segredo → 503;
  - com `/users/me` forçado a 500 (DevToolbar), o login termina sem erro no console.

### B-25 · Projeto inativo para de receber webhooks e cobranças (a tela diz o contrário)
`degrada` · bug · M

- **O que é:** Configurações → Geral diz que o projeto inativo "continua recebendo webhooks". Na prática, todas as entradas de pagamento e de checkout exigem projeto ativo.
- **Evidência:**
  - backend, chamadas com `getBySlugOrThrow(slug, true)`: `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.controller.ts:744` (InfoPago direto) e, em `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.service.ts`, `:2539` (checkout iniciado), `:2703`, `:2868` (Woovi), `:3092` (Iugu), `:3362`, `:3819` (cobrança recorrente), `:4052` e `:4366` (GiveWP);
  - backend, roteamento só entre ativos: `:3496` (`resolveFunnelByTxid`) e `:3930` (`resolveWooviDirectFunnel`);
  - backend, recorrência: `webhooks-nest-back/src/recurring-charges/recurring-charges.service.ts:189-195` ("mandato ignorado");
  - front: `src/app/features/settings/general.section.ts:37`.
- **Hoje:** depois de desativar, o próximo webhook recebe 404. O Pix não é gravado nem enviado, e as cobranças mensais do Pix Automático param.
- **Proposta (decisão):**
  - **(A) recomendada, "arquivado":**
    - as entradas de pagamento gravam (`requireActive: false`);
    - o roteamento por marcador e por chave procura em todos os projetos, preferindo o ativo;
    - projeto inativo não envia para Utmify nem para a Meta (`sendUtmify: false, sendCapi: false`);
    - o cron continua cobrando os mandatos APROVADA.
  - **(B)** manter o backend e trocar o texto do front para "deixa de receber webhooks e checkouts e para as cobranças do Pix Automático", com confirmação ao desativar.
  - Conferência:
    ```sql
    SELECT f.slug, COUNT(*) FROM recurring_authorizations r JOIN funnel_configs f ON f.slug = r.funnel_slug
    WHERE f.is_active = 0 AND (r.status IN ('APROVADA','CRIADA') OR r.status IS NULL) GROUP BY f.slug;
    ```
- **Risco:** na opção (A), projetos de teste desativados voltam a gravar os pagamentos que chegarem (sem envio).
- **Teste (A):**
  - projeto inativo: webhook com segredo → 200, linha em `ic_<slug>` e Utmify/Meta como `skipped`;
  - mandato APROVADA gera a cobrança do ciclo;
  - projeto ativo sem mudança.

### B-26 · Formulário GiveWP repetido vira 500; chave Pix Woovi repetida trava o roteamento
`degrada` · bug · P

- **Evidência:**
  - backend: `webhooks-nest-back/prisma/schema.prisma:277-278` (`@@unique` nos dois ids de formulário); `webhooks-nest-back/src/funnels/funnels.service.ts:751-770` (conflito checado só por slug, `funnelKey` e tabela); o erro de duplicidade do Prisma (P2002) só é tratado em `recurring-charges.service.ts:345` e `clarity.service.ts:268`; `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.service.ts:3930-3951` (recusa a chave presente em mais de um projeto ativo);
  - front: `src/app/features/settings/payments.section.ts` e `src/app/features/projects/new-project.page.ts:469-471`.
- **Hoje:**
  - um `givewpFormId` já usado → 500 e toast genérico;
  - uma chave Woovi de outro projeto ativo é aceita, e os Pix nessa chave deixam de entrar nos dois projetos.
- **Proposta:**
  - antes de `create` e `update`, validar os valores já gravados somados aos novos;
  - formulários GiveWP, inclusive cruzando o avulso de um projeto com o mensal de outro → 409 `GIVEWP_FORM_CONFLICT`, com o nome do outro projeto;
  - chaves Woovi entre projetos ativos, inclusive ao reativar → 409 `WOOVI_PIX_KEY_CONFLICT`;
  - rede de segurança: P2002 → 409 em pt-BR;
  - conferir os conflitos que já existem antes do deploy; o front passa a tratar os dois 409.
- **Risco:** projetos que já estão em conflito passam a receber 409 ao salvar esses campos. Resolver os conflitos achados na conferência antes do deploy.
- **Teste:**
  - formulário repetido → 409, e não 500;
  - chave repetida entre ativos → 409;
  - num projeto inativo → 200; ao reativar → 409.

### B-27 · Marcador do TXID pode colidir entre projetos
`degrada` · bug · P

- **Evidência:**
  - backend: `webhooks-nest-back/src/funnels/funnels.schema.ts:28-33` (os 6 primeiros caracteres da chave sem `_`); `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.service.ts:3496-3515` (escolhe o primeiro projeto ativo, por nome, cujo marcador é prefixo); usado no webhook compartilhado e na aprovação do Pix Automático (`:3560`);
  - front: `src/app/features/projects/new-project.page.ts:350,380`.
- **Hoje:** `patas-do-sol` e `patas-do-mar` geram o mesmo marcador `PATASD`, e ambos são aceitos. Um slug curto como `ab` casa com qualquer marcador que comece com `AB`. Uma recorrência pode ser atribuída ao projeto errado.
- **Proposta:** no `create`, 409 `TXID_MARKER_CONFLICT` quando `m.startsWith(m2) || m2.startsWith(m)` contra todos os projetos, ativos ou não. Conferir as colisões que já existem com um script sobre `funnel_configs`.
- **Risco:** nenhum para os projetos existentes, porque só os novos são recusados. Se a conferência achar colisão entre ativos, tratar caso a caso, olhando primeiro quem usa Pix Automático.
- **Teste:**
  - `patas-do-mar` com `patas-do-sol` existente → 409;
  - `ab` com `abrigo-x` existente → 409;
  - slug sem colisão → 201.

### B-28 · `PUT domain-configs` e `slug-configs` gravam pela metade em caso de erro
`degrada` · bug · P

- **Evidência:**
  - backend: `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.service.ts:1890-1917` (grava linha a linha e resolve o token dentro do laço, `:1898`) e `:2083-2127` (o `deleteMany` roda antes do laço, `:2093`);
  - front: `src/app/features/settings/domains.section.ts:195-214` e `pages.section.ts:306-341`, que só mostram o toast de erro.
- **Hoje:** um token inválido no meio da lista deixa o salvamento pela metade, e o envio já passa a usar esse estado parcial.
- **Proposta:**
  - resolver todos os `utmifyTokenId` antes, com um `findMany` único;
  - se faltar algum → 404 `UTMIFY_TOKEN_NOT_FOUND` sem gravar nada, indicando qual domínio ou página;
  - só então gravar em `prisma.$transaction([deleteMany, ...upserts])`.
- **Risco:** baixo. A transação é curta e o contrato não muda.
- **Teste:**
  - com o 3º domínio apontando para um token inexistente → 404 e o GET devolve o estado anterior;
  - no `slug-configs`, a página removida continua existindo quando o PUT falha.

### B-29 · Excluir projeto deixa configurações e mandatos recorrentes órfãos
`degrada` · dívida · P

- **Evidência:**
  - backend: `webhooks-nest-back/src/funnels/funnels.service.ts:1354-1389` (só faz DROP das duas tabelas e apaga a configuração);
  - backend, tabelas ligadas pelo slug, sem chave estrangeira, em `webhooks-nest-back/prisma/schema.prisma`: `:289-343` (mandatos e cobranças recorrentes), `:354` e `:413` (configurações por domínio e por página), `:567-594` (campos e registros manuais), `:710-740` (Atribuição do app), `:750` (configuração do Clarity), `:768-781` (`clarity_snapshots`) e `:786-795` (`clarity_api_calls`); também `:457-465` (`givebutter_refs`, modelo `DonationRef`: e-mail do doador → projeto e `lead_id`) e `:489-508` (`alert_events`);
  - backend: `webhooks-nest-back/src/recurring-charges/recurring-charges.service.ts:189-195`;
  - front: `src/app/features/settings/advanced.section.ts:39-44`.
- **Hoje:**
  - recriar o mesmo slug herda os tokens, pixels e overrides antigos;
  - herda também o histórico do Clarity, a cota do dia, os alertas e as referências do GiveWP. Isso contamina a base histórica que a IA vai ler;
  - mandatos APROVADA do projeto excluído aparecem como "mandato ignorado" em toda varredura e voltariam a ser cobrados num slug recriado.
- **Proposta:**
  - `DELETE` → 409 `FUNNEL_HAS_ACTIVE_MANDATES` ("Este projeto tem N doações recorrentes ativas. Cancele-as antes de excluir.") quando houver mandatos APROVADA, CRIADA ou sem status;
  - no `remove`, apagar numa transação as configurações por domínio, por página e do Clarity;
  - `clarity_snapshots`, `clarity_api_calls`, `alert_events`, `givebutter_refs`, registros manuais (com os campos) e da Atribuição do app são dados: decidir se saem junto ou se bloqueiam a recriação do slug (decisão 12);
  - o `create` recusa slug que ainda tenha sobras: 409 `FUNNEL_SLUG_HAS_LEFTOVERS`;
  - conferência: `SELECT DISTINCT funnel_slug FROM recurring_authorizations WHERE funnel_slug NOT IN (SELECT slug FROM funnel_configs);`, e o mesmo para as tabelas de configuração e as de dados listadas acima.
- **Risco:** a limpeza é irreversível, mas só atinge sobras de projetos já excluídos; projetos ativos não são tocados.
- **Teste:**
  - excluir X não deixa linhas de configuração de X;
  - recriar X começa sem configurações;
  - com mandato ativo → 409.

### B-30 · Validação e mensagens de domínio, página e termômetro (inglês, limites)
`cosmético` · dívida · P

- **Evidência:**
  - backend: `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.controller.ts:142-155` e `:163-184` (limites maiores que os do projeto); `:840-847` e `:914-921` (o 422 traz só `issues`, sem `message`); `webhooks-nest-back/src/funnels/funnels.schema.ts:301-306` (máximo sem mensagem e sem conferir mínimo ≤ máximo);
  - front: `src/app/features/settings/domains.section.ts:32,200` (o PUT reenvia todas as linhas) e `pages.section.ts:33,290-296`.
- **Hoje:**
  - 11 grupos numa página → 422 "Too big: expected array to have <=10 items";
  - 200.000.000 no termômetro → mensagem em inglês;
  - token `-1` → 404, que engana.
- **Proposta:**
  - esquemas com os mesmos limites do projeto, truncando em vez de recusar, para não travar linhas antigas;
  - no domínio, só normalizar: minúsculas e sem esquema, caminho, porta e `www`, com a mesma saída do `extractPageHost`. Recusar só o que não casar `/^[a-z0-9.-]{1,253}$/`, porque uma linha descoberta fora do padrão bloquearia o salvamento de todas;
  - `.max(10, "Escolha até 10 grupos de pixels por página.")`;
  - `utmifyTokenId` com `.int().positive()`;
  - termômetro: "O máximo precisa ser maior ou igual ao mínimo." e "Máximo de 100.000.000 pessoas.";
  - `message: issues[0].message` nos 422.
- **Risco:** recusar o que hoje passa pode travar o salvamento de linhas antigas fora do padrão. Por isso truncar em vez de recusar e medir os tamanhos atuais antes.
- **Teste:**
  - 11 grupos → 422 em pt-BR;
  - `https://Doe.Site.org/x` é gravado como `doe.site.org`;
  - mínimo maior que máximo → 400 em pt-BR.

### B-31 · Não há como remover uma configuração por domínio
`cosmético` · faltando · P

- **Evidência:**
  - backend: `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.controller.ts:828-863` (só GET e PUT) e `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.service.ts:1890-1917` (só upsert);
  - front: `src/app/features/settings/domains.section.ts:175-185`.
- **Hoje:** um domínio digitado errado nunca mais sai da lista.
- **Proposta:**
  - `DELETE /funnels/:slug/domain-configs/:domain` com `abrigos.edit` e `FunnelAccessGuard`: `deleteMany` e resposta `{ ok, configs }`;
  - front: botão "Remover", mais o mock e `docs/backend/02-ligacao-ao-backend.md`.
- **Risco:** "Enviar pendentes" desse domínio passa a responder 422 `NO_DOMAIN_CONFIG`, que é o esperado.
- **Teste:**
  - DELETE de um domínio salvo → 200, e ele some do GET;
  - domínio inexistente → 200 (idempotente) ou 404, conforme a decisão;
  - sem `abrigos.edit` ou fora do escopo → 403.

### B-32 · Módulos: esquema rígido e sem indicação de "não salvo"
`cosmético` · dívida · P

- **Evidência:**
  - backend: `webhooks-nest-back/src/funnels/funnel-modules.ts:38-45` (estrito, com as 4 chaves obrigatórias), `:48-56` (qualquer divergência vira `null`) e `:70-74`; `webhooks-nest-back/src/funnels/funnels.service.ts:577` (o GET sempre devolve os módulos efetivos);
  - front: `src/app/features/settings/modules.section.ts:52-57`.
- **Hoje:**
  - o aviso "ainda não tem módulos salvos" nunca aparece com o backend real;
  - um 5º módulo no front antes do backend dá 400 em inglês;
  - um JSON com chave desconhecida faz o projeto voltar ao comportamento legado sem aviso.
- **Proposta:**
  - PATCH parcial mesclado com os módulos efetivos;
  - leitura tolerante, mesclando com o padrão;
  - mensagens em pt-BR;
  - `modulesSaved: boolean` na resposta.
- **Risco:** baixo. O front atual continua mandando o objeto completo.
- **Teste:**
  - `PATCH {modules:{manualRecords:true}}` preserva os outros 3;
  - chave extra é ignorada;
  - projeto sem módulos gravados → `modulesSaved: false`.

---

## 4. Integrações Utmify/Meta

### B-33 · Troca e exclusão de token Utmify não chegam a 5 dos 9 lugares que o usam
`bloqueia` · bug · P

- **O que é:** a troca e a exclusão cobrem só 3 colunas do projeto e a configuração por página. Ficam de fora Checkout, Cartão, Pix direto (Woovi), Recorrente e a configuração por domínio. A tela promete que "trocar o token aqui vale para todos que o usam".
- **Evidência:**
  - backend: `webhooks-nest-back/src/utmify-tokens/utmify-tokens.service.ts:170-192` (propagação do novo valor) e `:195-214` (limpeza na exclusão); `webhooks-nest-back/src/utmify-tokens/token-usage.ts:5-13` (as 7 colunas);
  - backend, onde o envio lê o texto: `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.service.ts:4470` (Checkout), `:4197` (Cartão), `:4533` (Woovi), `:4574` (Recorrente) e `:2475` (por domínio); `:1898` chama `webhooks-nest-back/src/funnels/funnels.service.ts:616-628`, que devolve 404 para id apagado;
  - front: `src/app/features/integrations/token-dialog.ts:24` e `tokens.page.ts:32,176`;
  - mock: `src/mocks/handlers/misc.ts:200-212` tem a mesma cascata parcial.
- **Hoje:**
  - rotacionar um token deixa esses 5 cenários enviando com o valor antigo (401 ou conta errada na Utmify), sem nenhum erro no painel;
  - excluir deixa ids pendurados, e o próximo "Salvar" em Por domínio dá 404 depois de gravar parte (B-28).
- **Proposta:**
  - uma lista única de pares (coluna de id → coluna de texto) e, numa `$transaction`:
    - na troca: `updateMany({ where: { [idCol]: id }, data: { [textCol]: token } })` nos 7 pares, mais domínio e página;
    - na exclusão: zerar só os **ids**, preservando o texto em todo lugar, como a tela promete. Zerar o texto do domínio jogaria o envio no fallback do `.env` (B-35).
  - `GET domain-configs` e `slug-configs` passam a devolver `utmifyTokenOrphanPreview`, para a tela mostrar "token excluído (••••abc123)".
  - O mock cobre os 9 lugares.
  - Correção de dados antes: rodar o SELECT equivalente, conferir e aplicar fora do pico.
    ```sql
    UPDATE funnel_configs f JOIN utmify_tokens t ON t.id = f.lead_match_utmify_token_id
    SET f.lead_match_utmify_token = t.token WHERE NOT (f.lead_match_utmify_token <=> t.token);
    -- idem cartão, woovi, recorrente e funnel_domain_configs
    UPDATE funnel_domain_configs SET utmify_token_id = NULL
    WHERE utmify_token_id IS NOT NULL AND utmify_token_id NOT IN (SELECT id FROM utmify_tokens);
    ```
- **Risco:** a correção de dados muda a conta de destino dos cenários que estavam divergentes para a conta que o painel mostra. Conferir a lista com a operação.
- **Teste:**
  - token 5 nas 7 colunas, num domínio e numa página: `PATCH {token}` deixa os 9 textos novos;
  - DELETE zera os ids e preserva os textos;
  - `PUT domain-configs` com o mesmo corpo → 200;
  - pagamento casado com `leadMatchUtmifyTokenId=5` chega com o token novo (stub HTTP).

### B-34 · `PATCH /fb-pixel-routes/:id` apaga a palavra-chave quando `matchValue` não vem
`degrada` · bug · P

- **Evidência:**
  - backend: `webhooks-nest-back/src/fb-pixel-routes/fb-pixel-routes.schema.ts:19-24` (campo ausente vira `null`) e `:73-81` (o refine por `Object.keys` nunca dispara); `webhooks-nest-back/src/fb-pixel-routes/fb-pixel-routes.service.ts:244`;
  - reproduzido pela auditoria com o zod 4.4.3 do projeto: `{isActive:false}` vira `{matchValue:null, isActive:false}`;
  - front: `src/app/core/api-services/integrations.api.ts:63-69` contorna mandando sempre o valor;
  - mock: `src/mocks/handlers/misc.ts:298` mantém o valor.
- **Hoje:** no painel antigo e em qualquer cliente que omite o campo, `PATCH {isActive:false}` transforma a condição em "sem palavra-chave", e ela passa a receber todo evento do grupo que não casou com outra condição.
- **Proposta:** create, batch e conditions continuam com o `matchSchema`.
  ```ts
  const matchUpdateSchema = z.union([z.string().trim().max(255), z.null()]).optional()
    .transform((v) => (v === undefined ? undefined : v && v.length ? v : null));
  // updateSchema: matchValue: matchUpdateSchema; refine: Object.values(d).some((v) => v !== undefined)
  ```
- **Risco:** nenhum para o painel novo, que sempre manda o valor. Para outros clientes, omitir o campo passa a significar "manter"; para limpar, é preciso mandar `''` ou `null`.
- **Teste:**
  - `{isActive:false}` mantém "LUNA";
  - `{matchValue:''}` → `null`;
  - `{}` → 400 "Nada para atualizar.".

### B-35 · Utmify sem token envia para a conta padrão do `.env`, sem aviso no painel
`degrada` · bug · P

- **Evidência:**
  - backend: `webhooks-nest-back/src/utmify/utmify.service.ts:16-24` (`UTMIFY_TOKEN_<CHAVE>` e depois `UTMIFY_API_TOKEN`) e `:73-84` (usa esse fallback quando o token vem vazio); `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.service.ts:4470` e `:2475` (o token pode ser `null`); `:5347-5352` (o próprio backend registra que o fallback "podia entregar o pedido na conta errada da Utmify — o mesmo mecanismo que sumiu com as vendas da Arielle em 27/07/2026"); `webhooks-nest-back/.env.example:30-33`;
  - front: `src/app/features/projects/new-project.page.ts:333-335` (Utmify ligada e sem token por padrão); `src/app/features/settings/tracking-fields.ts:19` ("nenhum token"). Para pixels o painel avisa o fallback do `.env` (`pixels.page.ts:41,80`); para a Utmify, não.
- **Hoje:** um projeto sem token manda cada Pix casado para a conta padrão do servidor.
- **Proposta:**
  1. Campo aditivo `utmifyEnvFallback: "funnel_env" | "global_env" | null` nos GET de projeto. O front avisa, atrás de uma flag.
  2. `UTMIFY_ENV_FALLBACK`, ligado por padrão. Desligado, os projetos dinâmicos sem token gravam `skipped`. Os legados continuam usando as envs.
  3. Opcional: `warnings: ["UTMIFY_NO_TOKEN"]` no POST e no PATCH.
  - Conferência:
    ```sql
    SELECT slug FROM funnel_configs WHERE is_active = 1 AND utmify_enabled = 1 AND utmify_token IS NULL AND lead_match_utmify_token IS NULL;
    ```
- **Risco:** desligar o fallback faz esses projetos pararem de enviar. Só desligar com a conferência vazia.
- **Teste:**
  - sem token e com `UTMIFY_API_TOKEN` definido → `global_env`;
  - com o fallback desligado, o stub não recebe POST e o registro fica `skipped`.

### B-36 · "Identificar também pelo nome" é ignorado no envio
`degrada` · bug · P

- **Evidência:**
  - backend: `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.service.ts:2738-2746`: casa pelo primeiro nome sempre que o Pix veio do nosso QR, sem ler o campo, e o comentário diz que ele "deixou de ter toggle próprio no painel";
  - backend: `:4489` (usa o mesmo cenário do lead_id); `webhooks-nest-back/src/funnels/funnels.schema.ts:337` (padrão `false` na criação); `webhooks-nest-back/src/utmify-tokens/token-usage.ts:8`; `webhooks-nest-back/src/fb-pixel-routes/fb-pixel-routes.service.ts:103,114`;
  - front: `src/app/features/settings/tracking.section.ts:47,107-115` e `src/app/features/projects/new-project.page.ts:341,481`.
- **Hoje:**
  - desligar o interruptor não desliga nada;
  - as colunas de token e pixel desse cenário não são lidas no envio, mas entram no "Usado por" e no escopo de pixels.
- **Proposta (decisão):**
  - **(A)** respeitar o campo com `&& funnel.firstNameFallbackEnabled`, fazendo **antes** o backfill `UPDATE funnel_configs SET first_name_fallback_enabled = 1;` e mudando o padrão de criação para `true`;
  - **(B)** manter sempre ligado: o front remove o interruptor e o backend ignora o campo;
  - nos dois casos, tirar a coluna de token desse cenário do "Usado por" e a de pixel do escopo, ou rotulá-las "sem uso".
- **Risco:** a opção (A) sem o backfill tira o casamento pelo nome da maioria dos projetos, que foram criados com `false`. Com o backfill, nada muda até alguém desligar. A opção (B) não mexe no envio.
- **Teste:**
  - (A) com o interruptor desligado, um Pix do nosso QR sem lead e com o primeiro nome igual ao de um registro recente não casa pelo nome; ligado, `matchSource = 'first_name'`; depois do backfill, todos os projetos com 1;
  - (B) o GET devolve sempre `firstNameFallbackEnabled: true`, e o PATCH com `false` não muda o envio.

### B-37 · Editar ou excluir um pixel = uma chamada por condição, sem atomicidade
`degrada` · faltando · P

- **Evidência:**
  - backend: `webhooks-nest-back/src/fb-pixel-routes/fb-pixel-routes.controller.ts:102-133` (só por id) e `webhooks-nest-back/src/fb-pixel-routes/fb-pixel-routes.service.ts:239-262`;
  - front: `src/app/features/integrations/pixel-dialogs.ts:228-243` e `pixels.page.ts:299-314`, que fazem um laço de chamadas.
- **Hoje:** num pixel com 5 condições, se a 3ª chamada falhar, o cartão passa a mostrar "token misto".
- **Proposta:**
  - `PATCH /fb-pixel-routes/pixel` (`pixels.edit`), corpo `{ funnel, pixelId, set: { funnel?, pixelId?, token?, isActive? } }`: `updateMany` numa transação, sem nunca mexer em `matchValue`;
  - `POST /fb-pixel-routes/pixel/delete` (`pixels.delete`) → `{ deleted }`;
  - declarar as duas antes de `@Patch(':id')`, senão o `ParseIntPipe` responde 400;
  - escopo conferido na origem e no destino;
  - front, mock e `docs/backend/02-ligacao-ao-backend.md` atrás de `features.pixelBatch`.
- **Risco:** aditivo. As rotas por id continuam funcionando.
- **Teste:**
  - `set.isActive: false` desativa as 3 condições e mantém as palavras-chave;
  - token inválido → 400 sem alterar nada.

### B-38 · Grupo de pixels sem "Usado por" no servidor e sem proteção ao esvaziar
`cosmético` · faltando · M

- **Evidência:**
  - backend: `webhooks-nest-back/src/capi/capi.service.ts:80-115` (sem rota ativa, usa `FB_PIXEL_ID_<GRUPO>` e depois `FB_PIXEL_ID`); `webhooks-nest-back/src/fb-pixel-routes/fb-pixel-routes.service.ts:239-262` (não confere quem usa o grupo);
  - front: `src/app/domain/pixel-routing.ts:145-152` (só colunas do projeto); a tela já avisa o fallback do `.env` (`pixels.page.ts:41,80,95-107`).
- **Hoje:**
  - mover, desativar ou excluir o último pixel de um grupo em uso não pede confirmação, e as compras vão para o pixel do `.env` ou deixam de ir para a Meta;
  - o grupo vazio some dos seletores das Configurações.
- **Proposta:**
  - `GET /fb-pixel-routes/usage?funnel=KEY` (`pixels.view`, com escopo) → `{ usage: [{ slug, name, places }] }`, cobrindo domínio e página;
  - 409 `PIXEL_GROUP_IN_USE` com `?force=1`, ligado só depois que o front tratar;
  - `CAPI_ENV_FALLBACK` opcional.
- **Risco:** o 409 muda o fluxo de edição. Publicar primeiro a rota de uso e ligar o 409 só depois de o front tratar a confirmação.
- **Teste:**
  - `GET /fb-pixel-routes/usage?funnel=PATAS` lista o projeto com os lugares, inclusive domínio e página;
  - DELETE da última condição de um grupo em uso → 409 `PIXEL_GROUP_IN_USE`; com `?force=1` → 200.

### B-39 · Grupo de pixels normalizado de um jeito na gravação e de outro no envio
`cosmético` · dívida · P

- **Evidência:**
  - backend, onde a normalização tira `_` das pontas: `webhooks-nest-back/src/fb-pixel-routes/fb-pixel-routes.schema.ts:6-8`;
  - backend, onde não tira: `fb-pixel-routes.service.ts:54-56`, `src/web-pixels/web-pixels.controller.ts:7-9` e `src/capi/capi.service.ts:7-9`;
  - backend, onde grava a chave sem normalizar: `dynamic-funnels.service.ts:1904` e `src/common/page-slug.ts:153-167`;
  - os grupos gravados no projeto já chegam normalizados (`funnels.schema.ts:313-320`), e o front também normaliza (`src/app/features/settings/domains.section.ts:54`).
- **Hoje:** só linhas antigas, ou gravadas direto pela API com símbolo nas pontas, deixam de achar as rotas.
- **Proposta:**
  - uma função única em `src/common/funnel-key.ts`, usada nas 3 funções de roteamento, no `saveDomainConfigs`, na gravação e na leitura de `pixelKeys`, e na deduplicação de `sendEventToKeys` (`capi.service.ts:255-257`);
  - **não** mexer em `utmify.service.ts:16-18` nem em `recurring-charges.service.ts:396-398`, que montam nomes de variáveis de ambiente;
  - conferência: `SELECT id, funnel FROM fb_pixel_routes WHERE funnel REGEXP '^_|_$';`, e o mesmo para os grupos por domínio e por página. Se voltar vazio, o impacto é zero.
- **Risco:** para grupos já normalizados, que são o caso comum, nada muda. Linhas com o nome "sujo" passam a achar as rotas e a enviar para a Meta onde hoje não enviam: conferir a lista do SELECT com a operação antes.
- **Teste:**
  - unitário: `-foo-` → `FOO`, `Patas do Sol` → `PATAS_DO_SOL`, 70 caracteres → 64;
  - `PUT domain-configs` com `' patas-sol '` faz o GET devolver `PATAS_SOL`;
  - o envio à Meta de um projeto com grupo `foo` continua achando as rotas de `FOO`.

### B-40 · "Usado por" dos tokens faz uma chamada por token
`cosmético` · operação · P

- **Evidência:**
  - backend: `webhooks-nest-back/src/utmify-tokens/utmify-tokens.controller.ts:39-44` e `utmify-tokens.service.ts:58-77` (4 consultas por token);
  - front: `src/app/features/integrations/tokens.page.ts:151-158` (`Promise.all`, uma chamada por token).
- **Hoje:** com 30 tokens, são 30 requisições e 120 consultas, em tabelas pequenas. O risco para o pool é baixo.
- **Proposta:** primeiro, no front, limitar a 3 chamadas por vez. Opcional: `GET /utmify-tokens/usage` → `{ usage: { [id]: TokenUsage[] } }` com 3 consultas no total.
- **Risco:** aditivo e só leitura.
- **Teste:** a resposta bate, token a token, com a de `/:id/usage`; não-admin só vê projetos do escopo; com 30 tokens, a tela abre com 1 requisição e o log do Prisma mostra 3 consultas.

### B-41 · Sem trilha de auditoria das mudanças de configuração
`cosmético` · operação · M

- **Evidência:**
  - backend: `webhooks-nest-back/prisma/schema.prisma` não tem tabela de auditoria; `webhooks-nest-back/src/funnels/funnels.controller.ts:55-80` não recebe o usuário; `utmify-tokens.service.ts:117-163` e `fb-pixel-routes.service.ts:239-262` não registram autor nem valor anterior.
- **Hoje:** quando "as vendas de X sumiram da Utmify desde ontem", não há como saber quem trocou o token ou o grupo, nem quando.
- **Proposta:**
  - tabela aditiva `config_audit` (`created_at`, `user_id`, `entity`, `entity_id`, `funnel_slug`, `action`, `changes`), indexada por projeto e data;
  - gravar em POST, PATCH e DELETE de `/funnels`, `/utmify-tokens` e `/fb-pixel-routes` e nos PUT de domínio e página, com a diferença campo a campo;
  - token e segredo aparecem só como "alterado";
  - a gravação fica num `try/catch` que nunca derruba a ação;
  - leitura: `GET /funnels/:slug/audit` (`abrigos.view` + escopo) e `GET /audit` (admin);
  - no front, "Histórico" nas Configurações. Também serve de base para a IA.
- **Risco:** aditivo. O cuidado é não gravar valor sensível: token e segredo só como "alterado".
- **Teste:**
  - `PATCH /funnels {name}` grava `action = 'update'`, o usuário e `{ name: [antigo, novo] }`;
  - `PATCH /utmify-tokens/:id {token}` grava `{ token: 'alterado' }`, sem o valor;
  - uma falha ao gravar a auditoria não impede o PATCH (200);
  - `GET /funnels/:slug/audit` fora do escopo → 403.

---

## 5. Registros, métricas e módulos

### B-42 · "Enviar pendentes" só funciona com configuração por domínio e não confere se está pago
`degrada` · faltando · M

- **O que é:** o envio avulso roteia só pela configuração do domínio da página. Esse é o desenho original, feito para a aba Campanha do Daniel. O painel novo, porém, mostra o botão em qualquer projeto.
- **Evidência:**
  - backend: `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.controller.ts:1101-1116`;
  - backend, em `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.service.ts:2424-2531`: `NO_DOMAIN` (`:2450`), `NO_DOMAIN_CONFIG` (`:2461`), forçar a Utmify e a Meta (`:2502-2518`, de propósito), `paymentMethod: "pix"` fixo (`:2498`) e nenhuma checagem de `event = 'paid'`;
  - backend: `replayMissingTracking` (`:5337`) já resolve pelo cenário do projeto, mas só é usado por scripts;
  - front: `src/app/features/records/record-drawer.ts:73-76` (o botão não olha o módulo) e `src/app/features/records/records.store.ts:183-185`;
  - painel antigo: `webhooks-next-front/src/app/painel/shelter-records.tsx:106-114`.
- **Hoje:**
  - sem configuração por domínio, o botão sempre falha;
  - registros sem página (Pix direto, Automáticos, GiveWP) recebem `NO_DOMAIN`;
  - a API aceita enviar Purchase de um checkout que não foi pago.
- **Proposta:**
  1. Já: guarda `NOT_PAID` (422, "Só registros pagos podem ser enviados.").
  2. Front: mostrar o botão só com o módulo `manualPaymentConfirmation`.
  3. Decisão sobre o fallback pelo cenário do projeto (`source: "project"`):
     - vale só para lead comum, `direct_`, `woovi_direct_` e ativação recorrente;
     - `rec_`, `givewp_inst_`, `*_installment`, GiveWP e projeto de armazenamento → 422 `NOT_DISPATCHABLE`;
     - sem forçar os interruptores e com `paymentMethod` `pix` para BRL (a Utmify recusa valores fora da lista).
  4. Resposta aditiva com `source` e `reasons`.
  - O caminho por domínio continua idêntico.
- **Risco:** registros que nunca saíam passam a ser enviados. A proteção é enviar só pagos, a idempotência por `*_sent_at` e o `orderId` estável. A Meta recusa eventos com mais de 7 dias. Testar primeiro com uma Utmify de teste.
- **Teste:**
  - sem configuração por domínio e pago → 200 `{source:'project', utmify:'sent'}`, e a segunda chamada → `already`;
  - checkout não pago → 422 `NOT_PAID`;
  - Daniel com domínio → a mesma resposta de hoje, com `source: 'domain'`.

### B-43 · `amount_cents` estoura (erro 1264): checkout iniciado (rota pública) e painel sem teto de valor
`degrada` · bug · P

- **Evidência:**
  - backend: `webhooks-nest-back/src/funnels/funnels.service.ts:1404-1405` (`amount` DECIMAL(12,2) e `amount_cents` INTEGER) e `:1411` (`event_time` INTEGER); `webhooks-nest-back/src/common/validators.ts:13-20,52-58` (sem faixa, no `POST /api/ic/:slug`, que é público); `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.service.ts:2542-2556` e `:2351`; `dynamic-funnels.controller.ts:57-70` (`positive()` sem máximo); não há filtro global de exceção;
  - produção (não reconfirmado): "Out of range value for column 'amount_cents'" em 24/09, às 18:13 e às 18:14, na gravação de checkout iniciado (`POST /api/ic/:slug`), com 500 no nginx.
- **Hoje:**
  - um checkout iniciado com valor absurdo é perdido com 500, e o webhook de pagamento depois não acha o lead;
  - no painel, colar um telefone no campo de valor dá "Internal server error".
- **Proposta:**
  - `src/common/money.ts` com `MAX_CENTS` (env `MAX_DONATION_CENTS`, padrão 100.000.000, ou seja, R$ 1 milhão);
  - no checkout iniciado (`POST /api/ic/:slug`), valor fora da faixa grava `NULL` e gera aviso no log, sem recusar o lead, porque ele é a âncora da atribuição;
  - `event_time` em milissegundos é dividido por 1000;
  - no painel: `.max(MAX_CENTS / 100, "Valor acima do limite — confira se não colou o telefone no campo de valor.")`, respondendo 422;
  - trava de segurança também em `upsertRow`;
  - não migrar para BIGINT, porque o ALTER reescreveria todas as `ic_*`;
  - front e mock com o mesmo teto.
- **Risco:** um valor legítimo acima do teto seria descartado, mas doação acima de R$ 1 milhão é irreal e o teto vem de env. Conferir antes o maior valor gravado em `ic_*` e `wh_*`. Front e mock precisam do mesmo teto para mostrar a mesma mensagem.
- **Teste:**
  - `POST /api/ic/:slug` com `amount_cents` 3e9 → 200, com a linha gravada e `amount_cents` NULL;
  - marcar pago com 987654321 → 422;
  - 50.5 → 5050 centavos.

### B-44 · Conferência manual: módulo não aplicado no servidor e sem guarda sobre pago/enviado
`cosmético` · permissão · P

- **Evidência:**
  - backend: `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.controller.ts:1046-1098` (só `registros.edit`); `effectiveModules` só é usado em `manual-records.service.ts:66-75` e `app-redirects.service.ts:34-43`; `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.service.ts:2332-2364` (UPDATE sem guarda e sem `match_source`); `ALREADY_SENT` existe só no `update-fields` (`:2384-2390`);
  - front: `src/app/features/records/records.store.ts:183-185`;
  - mock: `src/mocks/handlers/records.ts:103-111` diverge, porque mantém o telefone e grava a origem.
- **Hoje:** a tela esconde as ações, mas a API aceita marcar como pago em qualquer projeto e regravar o valor de um pagamento de webhook que já foi enviado. Não fica registrado quem confirmou.
- **Proposta:**
  - `MODULE_NOT_ENABLED` (403) em `mark-payment` e `update-fields`, mas não no envio (B-42);
  - no `mark-payment`, `ALREADY_SENT` (422) e `ALREADY_PAID` (409, mesma regra do `isConfirmedPaid` do front);
  - `match_source = COALESCE(match_source, 'manual')` (B-45);
  - registrar o id do usuário no log;
  - telefone `null` continua limpando o campo; quem muda é o mock.
- **Risco:** baixo. O painel antigo usa essas rotas só no Daniel, que tem os módulos legados pelo `effectiveModules`, e segue funcionando. Se outro projeto usar a conferência pelo painel antigo sem o módulo salvo, ligar o módulo nele antes do deploy.
- **Teste:**
  - módulo desligado → 403;
  - Daniel (legado) → 200;
  - registro já enviado → 422;
  - pago com valor → 409.

### B-45 · "Como identificamos o pagamento": valores fora do contrato e muitos NULL
`degrada` · bug · P

- **Evidência:**
  - backend, em `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.service.ts`: `:72` (o tipo não tem `recurring`), `:3839` e `:4130` (gravam `recurring`), `:1350-1355` (`unknown` = `IS NULL`, que inclui os pendentes);
  - backend, onde a origem não é gravada: GiveWP (`:4054-4061`, `:4260-4300`), Pix de armazenamento (`:3435`, `:3458-3470`) e `mark-payment` (`:2350-2358`);
  - backend: `dynamic-funnels.controller.ts:93-95` (o enum do filtro não aceita `recurring` e responde 422);
  - front: `src/app/domain/record-rules.ts:77-87` e `src/app/domain/records-filters.ts:49-55`.
- **Hoje:**
  - em projetos US, todas as doações GiveWP pagas aparecem como "Não registrado";
  - o filtro "Não registrado" traz também os pendentes;
  - as parcelas aparecem com o texto cru `recurring` e não dá para filtrá-las.
- **Proposta:**
  - `unknown` passa a ser `(match_source IS NULL AND event = 'paid')`;
  - tipo e enum aceitam `recurring`, `manual` e `email`;
  - GiveWP grava `lead_id` (ref do modal), `email` (casado pelo e-mail) ou `direct` (`givewp_<id>`);
  - Pix de armazenamento grava `direct`, e a conferência manual grava `manual`;
  - backfill opcional em lotes e fora do pico:
    ```sql
    UPDATE ic_<slug> SET match_source='direct' WHERE event='paid' AND match_source IS NULL
    AND (lead_id LIKE 'infopago\_%' OR (lead_id LIKE 'givewp\_%' AND lead_id NOT LIKE 'givewp\_inst\_%')) LIMIT 5000;
    ```
  - front: rótulos "Pix Automático", "Conferência manual" e "Pelo e-mail (estimado)";
  - `manual` continua contando como campanha na API de ROI.
- **Risco:** o painel antigo mostra célula vazia para os valores novos.
- **Teste:**
  - GiveWP com ref → `lead_id`; sem vínculo → `direct`;
  - `unknown` só devolve pagos;
  - `recurring` no filtro → 200;
  - valor desconhecido → 422.

### B-46 · Composição dos pagos: Pix direto Woovi e mensal GiveWP fora das fatias
`cosmético` · bug · P

- **Evidência:**
  - backend: `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.service.ts:1609-1610` (Pix direto = `lead_id LIKE 'direct_%'`, com o `_` sem escape) e `:1613-1614` (recorrente = só gateways InfoPago); `webhooks-nest-back/src/metrics/campaign-revenue.core.ts:49-61` (`RECURRING_SQL` e `DIRECT_SQL` completos, na API de ROI);
  - front: `src/app/domain/kpis.ts:42-53` e `src/app/domain/records-filters.ts:49-62`.
- **Hoje:** o Pix direto da Woovi e a doação mensal GiveWP caem em "Pelo checkout e outros". O card, as visões e a API de ROI usam regras diferentes.
- **Proposta:**
  - mover `DIRECT_SQL` e `RECURRING_SQL` para `src/common/record-buckets.ts` e usá-los em `paidBreakdown`;
  - parâmetro aditivo `paidKind: 'direct' | 'recurring' | 'checkout'` em `/records/query` e `/records/stats`, para as visões usarem o mesmo critério;
  - mock com a mesma regra.
- **Risco:** os números históricos do card mudam, para o valor certo. Avisar a equipe.
- **Teste:**
  - `woovi_direct_X` pago entra no Pix direto, e `directory1` (checkout comum) não entra;
  - `givewp_recurring` e `givewp_inst_1` entram em recorrente;
  - a soma das fatias é igual ao total pago;
  - no mesmo período, o Pix direto do card bate com o da API de ROI.

### B-47 · Conversão do checkout inflada por pagos sintéticos `givewp_` e `infopago_`
`degrada` · bug · P

- **Evidência:**
  - backend: `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.service.ts:776-777` (não inclui `givewp_` genérico nem `infopago_`), `:4061`, `:3435`; usado em `:1229` (stats) e `:1566` (resumo);
  - front: `src/app/domain/kpis.ts:7-20`.
- **Hoje:** cada doação direta GiveWP soma 1 no numerador e 1 no denominador. Um projeto de armazenamento fica perto de 100%.
- **Proposta:**
  - usar, em SQL cru como no B-45, `lead_id LIKE 'direct\_%' OR lead_id LIKE 'woovi\_direct\_%' OR lead_id LIKE 'rec\_%' OR lead_id LIKE 'givewp\_%' OR lead_id LIKE 'infopago\_%'`; `givewp\_%` já cobre `givewp_inst_`. Dentro de uma string TS a barra dobra (`'direct\\_%'`);
  - não incluir `manual`;
  - mock igual;
  - antes, confirmar que nenhum checkout real gera `lead_id` com esses prefixos.
- **Risco:** a conversão histórica cai para o valor certo. Avisar a equipe.
- **Teste:**
  - `givewp_123` pago soma 1 em `paidCount` e 0 em `paidFunnelCount`;
  - projeto de armazenamento → `paidFunnelCount = 0`.

### B-48 · Busca de Doações não procura e-mail, nome completo nem telefone formatado
`degrada` · bug · P

- **Evidência:**
  - backend: `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.service.ts:1310-1317`, que busca em `utm_campaign`, `first_name`, `last_name`, `lead_id` e `phone` crus, sem escapar `%` e `_`;
  - front: `src/app/features/records/records.page.ts:129` (o campo promete "nome, telefone, e-mail…");
  - mock: `src/mocks/engine/records.ts:86-99`.
- **Proposta:**
  - acrescentar `CONCAT_WS(' ', first_name, last_name) LIKE ?` e `email LIKE ?`;
  - com 4 ou mais dígitos, acrescentar `REGEXP_REPLACE(phone, '[^0-9]', '') LIKE ?`;
  - escapar o termo;
  - como o WHERE é compartilhado, lista, facetas e stats ficam coerentes.
- **Risco:** medir com EXPLAIN no período "Máximo" do maior projeto.
- **Teste:**
  - "ana@x" acha o registro;
  - "Maria Silva" acha nome e sobrenome separados;
  - "987654321" acha "(11) 98765-4321";
  - "50%" não vira curinga.

### B-49 · Registros manuais e Atribuição do app cortados em 1.000, sem total nem período
`degrada` · faltando · M

- **Evidência:**
  - backend: `webhooks-nest-back/src/manual-records/manual-records.controller.ts:36-43` e `manual-records.service.ts:86-99` (1.000 por padrão, máximo 5.000, sem filtro de data); `webhooks-nest-back/src/app-redirects/app-redirects.service.ts:132-141` (`total: rows.length`); os índices já existem (`prisma/schema.prisma:594` e `:739`);
  - front: `src/app/features/manual/manual.page.ts:215-224`, `src/app/features/overview/overview.page.ts:246-255,310-322` e `src/app/features/app-attribution/app-attribution.page.ts:184-195`.
- **Hoje:** acima de 1.000 registros, a tela, o CSV "Todos" e o total manual da Visão geral ficam menores que o real, sem aviso.
- **Proposta:**
  - já, só no front: pedir `?limit=5000`;
  - backend: `?dataFrom&dataTo` em dia de SP, mais `total` (COUNT) e `truncated`; nos manuais, também `totals` por campo numérico;
  - `manual_records.created_at` está em UTC real (`prisma.service.ts:13`), então o dia D de SP é o intervalo `[D 03:00, D+1 03:00)` em UTC;
  - `app_redirects.data` está em hora de parede de SP e compara direto.
- **Risco:** baixo e aditivo: sem os parâmetros, a resposta é a de hoje. O COUNT extra usa os índices que já existem.
- **Teste:**
  - com 1.500 manuais: `total` = 1500 e `truncated` = true;
  - o KPI "com registros manuais" bate com o SUM feito no banco.

### B-50 · Atribuição do app presa ao `daniel`; `/paid` ignora a ONG
`cosmético` · faltando · M

- **Evidência:**
  - backend: `webhooks-nest-back/src/app-redirects/app-redirects.service.ts:10`, `:31-33`, `:53` e `:94` (gravação e casamento fixos no `daniel`) e `:76-129` (ignora `ongId`); `webhooks-nest-back/src/app-redirects/app-redirects.schema.ts:18-25` (sem slug) e `:44-45`;
  - front: `src/app/features/settings/modules.section.ts:48` (dá para ligar o módulo em qualquer projeto).
- **Hoje:**
  - em outro projeto, a tela fica vazia para sempre, sem perda de dado, porque só existe o `/aplicativo` do example.org;
  - no Daniel, qualquer pagamento avisado pelo lusa-api casa com um redirect só pelo IP numa janela de 30 dias, sem olhar a ONG. IP de celular compartilhado favorece falso positivo, e o `ongId` nem é gravado.
- **Proposta:**
  - **fase 1:** coluna aditiva `app_redirects.ong_id` gravada no `/paid`. Com um mapeamento `funnel_configs.app_ong_id`, filtrar os candidatos pela ONG. Antes, confirmar no lusa-api para quais ONGs ele chama o `/paid` (ver "Confirmações externas").
  - **fase 2:** `slug` opcional no `POST /app-redirects` (projeto ativo com o módulo ligado, senão 422 `APP_TAB_NOT_ENABLED`; sem slug, vai para o `daniel`) e no `/paid`.
- **Risco:** um `ongId` mapeado errado casa pagamentos com o projeto errado. Sem mapeamento, o comportamento é o de hoje (Daniel). A migration só acrescenta uma coluna numa tabela pequena.
- **Teste:**
  - `/paid` com `ongId` mapeado casa só redirects daquele projeto; `ongId` desconhecido cai no Daniel, como hoje;
  - `POST /app-redirects {slug}` com o módulo ligado grava no projeto; desligado → 422 `APP_TAB_NOT_ENABLED`; sem slug → Daniel.

### B-51 · Visão geral pede o funil de abandono a cada 8 s
`degrada` · operação · P

- **Evidência:**
  - backend: `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.controller.ts:120-122` (o próprio código diz que é "cara demais para rodar no realtime de 8s"); `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.service.ts:1584-1586` (baixa o JSON de todos os não pagos, sem LIMIT); o cache de `:1059` só atende `listRecords`;
  - front: `src/app/features/overview/overview.page.ts:186-190` (`includeFunnel: true` no ciclo de 8 s, só com a aba visível).
- **Hoje:** no período "Máximo" do maior projeto, cada aba visível baixa dezenas de milhares de JSON a cada 8 s.
- **Proposta:**
  1. Primeiro no front, sem backend: pedir o funil numa consulta separada, a cada 5 min.
  2. No backend, com o mesmo contrato:
     - agregar no SQL (testar `JSON_SEARCH(funnel_events,'one','pix_generated',NULL,'$[*].event')` no MariaDB 10.11);
     - em janelas maiores que 31 dias, calcular só os últimos 31 e devolver `funnelWindow`;
     - sem cache próprio: o cache do B-52 já cobre o funil, porque `includeFunnel` entra na chave dos parâmetros, e usa a mesma invalidação. Assim não há dois caches com validades diferentes sobre o mesmo `/records/query`.
- **Risco:** a versão em SQL pode divergir da versão em JS. Manter um spec que roda as duas sobre as mesmas fixtures e testar a função JSON no MariaDB de produção.
- **Teste:**
  - as versões em JS e em SQL dão o mesmo resultado nas mesmas fixtures;
  - no "Máximo", a consulta leva menos de 1 s.

### B-52 · `/records/query` recalcula todos os agregados em toda chamada, sem cache
`degrada` · operação · M

- **Evidência:**
  - backend: `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.service.ts:1545-1622` (página, resumo, moeda e composição, sempre); `:1059-1075` (cache só em `listRecords`); `:1235-1251` (stats: 3 varreduras);
  - front: `src/app/features/overview/overview.page.ts:194-213` (o feed de 8 s usa só as linhas) e `src/app/features/records/records-actions.ts:131-139` (a exportação pede até 200 páginas).
- **Proposta:**
  - `includeSummary: false` (aditivo) devolve só a página, com `total: null` e `summaryIncluded: false`;
  - cache em memória com chave `${slug}|${sha1(params)}` e uma única consulta em andamento por chave. É o único cache do `/records/query`, e cobre também o funil do B-51;
  - validade de 5 s para janelas curtas com hoje, 60 s para janelas maiores e 300 s para "Máximo";
  - a limpeza reaproveita o `invalidateRecordsCache` (já chamado em marcar pago, editar, enviar e excluir);
  - o resultado não depende do usuário depois do guard, então o cache pode ser compartilhado;
  - o front manda a flag no feed e nas páginas 2 em diante da exportação, depois de aceitar `total: null` no tipo.
- **Risco:** em janelas longas, os números podem atrasar de 60 a 300 s.
- **Teste:**
  - com `includeSummary: false`, uma única consulta além de `getBySlug` e `ensureIcTable`;
  - sem a flag, resposta idêntica à de hoje (snapshot);
  - duas chamadas iguais dentro da validade: a segunda não chega ao banco; depois de marcar pago, a seguinte chega;
  - 5 chamadas iguais simultâneas: 1 consulta no MariaDB (`SHOW PROCESSLIST`).

### B-53 · Cotação USD-BRL presa em 429, consultada dentro da requisição
`degrada` · bug · P

- **Evidência:**
  - backend: `webhooks-nest-back/src/fx/fx.service.ts:12` (validade de 10 min), `:40-44` (no 429 devolve a anterior sem registrar a falha) e `:51` (só guarda em caso de sucesso); `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.service.ts:1647` (`await` dentro do `/records/query`);
  - produção (não reconfirmado): 2.683 linhas "cotação USD-BRL -> 429" em 24/09.
- **Hoje:** cada consulta de projeto em dólar bate na API externa, que por isso nunca sai do bloqueio. Depois de um restart, o "≈ R$" some.
- **Proposta:**
  - espera crescente a cada falha, até 60 min, respeitando o `Retry-After`;
  - atualização em segundo plano (`@Interval` de 10 min), com `getUsdBrl()` só lendo da memória;
  - última cotação guardada numa tabela aditiva `fx_rates`, lida no boot;
  - opcional: `brlRateAt` no resumo.
- **Risco:** baixo, porque a cotação só aparece na tela. Com os crons separados (B-72), o `@Interval` roda só no worker.
- **Teste:**
  - depois de um 429, chamadas dentro da espera não disparam o fetch;
  - restart com a API fora → `brlRate` vem de `fx_rates`.

### B-54 · Perfil só com `metricas.view`: Análise → Conversão sem filtro de campanha e sem inativos
`cosmético` · faltando · P

- **Evidência:**
  - backend: `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.controller.ts:1008-1012` (facetas exigem `registros.view`); `webhooks-nest-back/src/metrics/metrics.service.ts:22` (só projetos ativos);
  - front: `src/app/features/analysis/analysis.page.ts:183`, `src/app/core/project/projects.store.ts:78-80` e `src/app/core/auth/landing.ts:20`.
- **Proposta:**
  - `GET /funnels/:slug/metrics/campaigns?dataFrom&dataTo` (`metricas.view` + escopo) → `{ campaigns, campaignHasNull }`;
  - `GET /metrics/funnels?includeInactive=1`, só quando pedido, para não mudar a lista da régua;
  - front, mock e `docs/backend/02-ligacao-ao-backend.md`.
- **Risco:** só leitura e sem dado pessoal (só nomes de campanha). Conferir o EXPLAIN do DISTINCT no maior `ic_*`. Sem `includeInactive`, a lista da régua não muda.
- **Teste:**
  - só com `metricas.view`: `GET /funnels/A/metrics/campaigns` → 200; sem a permissão → 403; fora do escopo → 403 `FUNNEL_FORBIDDEN`;
  - `GET /metrics/funnels` igual a hoje e, com `?includeInactive=1`, com os inativos marcados como `isActive: false`.

### B-55 · Envio Utmify/Meta que falha nunca é refeito
`cosmético` · faltando · M

- **Evidência:**
  - backend: `utmify_sent_at IS NULL` não aparece em `src`, só em `scripts/replay-missing-utmify.ts`; `replayMissingTracking` (`dynamic-funnels.service.ts:5337`) só manda o canal que falta; a Utmify atualiza o mesmo pedido pelo `orderId` (`:645-650`); o `/records/query` não tem filtro de envio pendente (`dynamic-funnels.controller.ts:82-128`);
  - produção (não reconfirmado): cerca de 1 falha por dia.
- **Hoje:** um pagamento sem envio só é descoberto abrindo registro por registro.
- **Proposta:**
  - um job a cada 10 min, no processo de tarefas (B-72), que chama `replayMissingTracking` para pagos entre 10 min e 48 h atrás, com até 5 tentativas;
  - a janela é calculada em hora de parede de SP;
  - colunas aditivas `send_attempts` e `last_send_error`, criadas pelo `schema:sync` (B-74);
  - filtro `sendPending` e `lastSendError` no contrato;
  - um cenário desligado de propósito nunca aparece como pendente;
  - por depender do worker (B-72) e do `schema:sync` (B-74), vai no Lote 5, depois dos dois.
- **Risco:** envio duplicado se o envio saiu e a gravação do `*_sent_at` falhou. A Utmify já é idempotente por `orderId` e a Meta deduplica por `event_id`. Um cenário desligado de propósito não pode aparecer como pendente: usar a mesma decisão do envio.
- **Teste:**
  - com erro de rede simulado na Utmify, o registro fica pendente, o job reenvia e grava `utmify_sent_at`;
  - depois de 5 falhas, o job para e mostra `last_send_error`;
  - `sendPending=true` lista só esses registros.

---

## 6. Clarity

**O que está no ar**

- **Rotas:** `GET /clarity/:slug/config|summary|pages`, `PUT /clarity/:slug/config` e `POST /clarity/:slug/sync`, com `SessionGuard`, `PermissionsGuard` e `FunnelAccessGuard`, mais `GET /clarity/projects` (`webhooks-nest-back/src/clarity/clarity.controller.ts:26-97`).
- **Permissões:** `clarity.view`, `clarity.edit` e `clarity.sync`.
- **Token:** fica cifrado (`clarity.crypto.ts`) com a chave `CLARITY_TOKEN_ENC_KEY` e nunca volta nas respostas. Sem a chave, gravar e coletar falham com 500 genérico (B-80), e perder a chave inutiliza os tokens salvos.
- **Coleta:** faz 3 chamadas à API do Clarity (URL, Device e Source|Medium|Campaign, `clarity.service.ts:37-41`), com teto de 8 chamadas por dia por padrão (`:43`, `prisma/schema.prisma:757`). O teto é contado por projeto do painel, e não por projeto do Clarity (B-79). Cada coleta vira uma linha por métrica em `clarity_snapshots`, com a data do dia em SP (`:294`, `:127-151`).
- **No front:** a leitura fica em `src/app/features/analysis/behavior.page.ts` e o cadastro em `src/app/features/settings/clarity.section.ts`.

### B-56 · Coleta automática do Clarity desligada em produção
`degrada` · operação · P

- **Evidência:**
  - backend: `webhooks-nest-back/src/clarity/clarity.service.ts:389-398` (o cron `clarity-sync` roda às 06:10 de SP e só coleta com `CLARITY_SYNC_ENABLED` igual a `1` ou `true`); `webhooks-nest-back/.env.example:138-141` (vazio por padrão); `webhooks-nest-back/src/main.ts:2` (o `.env` é carregado no boot);
  - front: `src/app/features/analysis/behavior.page.ts:287-293` ("A coleta automática diária só roda se estiver ligada no servidor") e `docs/backend/02-ligacao-ao-backend.md:202`.
- **Hoje:** só existem as coletas manuais ("Coletar agora"). O seletor de dias mostra datas soltas, e a variação é calculada contra a coleta anterior, que pode ser de vários dias antes.
- **Proposta:**
  - antes, conferir que `CLARITY_TOKEN_ENC_KEY` está no `.env` de produção e tem cópia segura fora do servidor (B-80);
  - `CLARITY_SYNC_ENABLED=1` no `.env` de produção e reiniciar o pm2 (o `.env` só é relido no boot), fora da varredura de cobrança (ver "Ordem sugerida");
  - manter o teto de 8: a coleta automática gasta 3 e sobra 1 coleta manual completa por dia;
  - opcional: `CLARITY_SYNC_CRON` para outro horário.
- **Risco:** gasta 3 chamadas por projeto por dia. O cron roda no processo web com trava em memória (B-72), então com duas instâncias poderia coletar duas vezes.
- **Teste:**
  - no dia seguinte, o log do pm2 mostra `[Clarity] <slug> <data>: URL=ok, Device=ok, Source|Medium|Campaign=ok` (logger `Clarity`, `clarity.service.ts:74`, e mensagem de `:407-409`); para achar, `grep '<slug> <data>: URL='`;
  - `GET /api/clarity/<slug>/config` → `lastSnapshotDate` = hoje e `callsToday` ≥ 3.

### B-57 · Resultado da coleta do Clarity só no log
`cosmético` · faltando · P

- **Evidência:**
  - backend: `webhooks-nest-back/src/clarity/clarity.service.ts:397-416` (a coleta automática só escreve no log); `:182-199` (`GET config` devolve cota e última data, mas não o resultado da última coleta); `:355-362` (o erro já distingue 429, 401 e 403);
  - front: `src/app/features/settings/clarity.section.ts:66`.
- **Hoje:** com a coleta automática ligada, um token expirado (401) ou um 429 passa despercebido. O painel só mostra que a última coleta ficou para trás.
- **Proposta:**
  - colunas aditivas em `funnel_clarity_configs`: `last_sync_at DATETIME(3) NULL`, `last_sync_status VARCHAR(16) NULL` e `last_sync_error VARCHAR(255) NULL`, gravadas em `syncFunnel` (as mensagens de erro já não carregam o token, `:356`). A gravação envolve o `syncFunnel` inteiro, e não só o laço dos planos: a falha de decifrar o token (`:305`, B-80) acontece antes do laço e hoje só aparece no log de `syncAll` (`:374-376`);
  - `GET config` devolve `lastSync: { at, status, error }`;
  - aviso no Telegram quando a coleta automática receber 401 ou 403, no máximo 1 por dia por projeto.
- **Risco:** aditivo (colunas NULL numa tabela pequena). Sem o teto de 1 aviso por dia por projeto, o Telegram vira ruído.
- **Teste:** com um token inválido, o cron grava `status = error`, a tela de Configurações mostra o motivo e chega 1 aviso.

### B-58 · Sem série histórica do Clarity (tendência e base para IA)
`cosmético` · faltando · M

- **O que é:** hoje o painel lê uma coleta por vez e compara só com a anterior. Não há como mostrar tendência nem entregar à IA uma série de vários dias.
- **Evidência:**
  - backend: `webhooks-nest-back/src/clarity/clarity.service.ts:420-438` (`loadDay` lê um dia); `:169-178` (`availableDates` limitado a 30 datas); não há expurgo de `clarity_snapshots` (nenhum `deleteMany` em `src`);
  - front: `src/app/features/analysis/behavior.page.ts:294-299`, `:378-383` e `:430-440` (busca só a coleta anterior para calcular a variação).
- **Proposta:** `GET /clarity/:slug/series?from=YYYY-MM-DD&to=YYYY-MM-DD`, com `clarity.view` e escopo. Lê só o banco, sem gastar cota, e reaproveita `buildKpis`.
  ```ts
  async series(slug: string, q: { from: string; to: string }) {            // até 92 dias
    const rows = await this.prisma.claritySnapshot.findMany({
      where: { funnelSlug: slug, windowDays: 1, dimensions: "Device", snapshotDate: { gte: q.from, lte: q.to } },
      select: { snapshotDate: true, metricName: true, rawJson: true, fetchedAt: true },
      orderBy: { snapshotDate: "asc" },
    });
    const days = new Map<string, { metrics: MetricRows; fetchedAt: Date }>();
    for (const r of rows) {
      const d = days.get(r.snapshotDate) ?? { metrics: new Map(), fetchedAt: r.fetchedAt };
      d.metrics.set(r.metricName, (r.rawJson as { information?: InfoRow[] } | null)?.information ?? []);
      if (r.fetchedAt > d.fetchedAt) d.fetchedAt = r.fetchedAt;
      days.set(r.snapshotDate, d);
    }
    return { ok: true, points: [...days].map(([date, d]) => ({ date, fetchedAt: d.fetchedAt.toISOString(), kpis: buildKpis(d.metrics) })) };
  }
  ```
  - Dias sem coleta não aparecem, e o front mostra o buraco.
  - Cada ponto é uma janela móvel de 24 h que termina em `fetchedAt`. A coleta manual sobrescreve o dia (`force: true`, `clarity.controller.ts:66-70`) com outra janela, então o `fetchedAt` precisa ir na resposta.
  - Variante por página (`&dimension=URL&url=<origem+caminho>`), que filtra as linhas daquela URL: limitar a 31 dias, porque cada métrica guarda até 1.000 linhas.
  - Definir a retenção (ex.: 400 dias) com um expurgo diário.
  - Front: tipo, serviço, mock e `docs/backend/02-ligacao-ao-backend.md`.
- **Risco:** só leitura. O custo cresce com o intervalo, por isso os limites de 92 e 31 dias.
- **Teste:**
  - 3 coletas em 5 dias → 3 pontos, com `kpis` iguais aos do `summary` de cada data;
  - intervalo acima de 92 dias → 400;
  - projeto fora do escopo → 403.

### B-59 · Rótulo de `metricas.view` diz "Clarity", mas a permissão é de Análise → Conversão
`cosmético` · permissão · P

- **Evidência:**
  - backend: `webhooks-nest-back/src/auth/permissions.ts:67` ("Ver a tela de Métricas (Clarity)"), `:68-70` (os rótulos de `clarity.*`) e `:21-42` (o grupo `clarity` não tem rótulo nem ordem); `metricas.view` protege `GET /metrics/funnels` (`metrics.controller.ts:38`) e, depois do B-23, a Conversão; `b5e8abb` não mexe no rótulo;
  - front: `src/app/app.routes.ts:64-68` (a Conversão exige `metricas.view`) e `:70-74` (Comportamento exige `clarity.view`);
  - painel antigo: `webhooks-next-front/src/app/painel/panel-sidebar.tsx:27` e `src/lib/metrics.ts:171` (a tela Métricas também é a conversão por navegador).
- **Hoje:** na Equipe, o admin concede `metricas.view` achando que é o Clarity, e o Clarity já tem permissões próprias.
- **Proposta:**
  - `"metricas.view": "Ver Métricas / Análise (conversão por navegador e dispositivo)"`. O texto é neutro porque o catálogo aparece na Equipe dos dois painéis, e a mesma permissão abre a Análise → Conversão do painel novo e a tela Métricas do antigo;
  - `GROUP_LABELS.clarity = "Comportamento na página (Clarity)"`, com `clarity` em `GROUP_ORDER` logo depois de `metricas`;
  - no mesmo PR do B-23.
- **Risco:** nenhum. Muda só o texto do catálogo.
- **Teste:** `GET /api/users/permissions-catalog` mostra os rótulos novos.

### B-60 · Cota do Clarity contada por dia UTC; coleta noturna come a cota da automática
`cosmético` · dívida · P

- **Evidência:**
  - backend: `webhooks-nest-back/src/clarity/clarity.service.ts:186`, `:251-252` e `:276-277` (dia da cota em UTC, com `toISOString`); `:294` (data da coleta em SP); `webhooks-nest-back/prisma/schema.prisma:784-789` (o comentário "a API trabalha em UTC" é premissa do código, não conferida aqui na documentação do Clarity);
  - front: `src/app/features/analysis/behavior.page.ts:120-121` e `src/app/features/settings/clarity.section.ts:94` escrevem "renova às 21h de Brasília" fixo no código.
- **Hoje:**
  - entre 21h e 24h de SP, "cota de hoje" e "coleta de hoje" se referem a dias diferentes;
  - uma coleta manual à noite gasta cota do mesmo dia UTC da coleta automática das 06:10 seguinte. Com teto 8, duas coletas noturnas (6 chamadas) deixam a automática parcial, com status `budget`.
- **Proposta:**
  - `GET config` devolve `quota: { day, resetsAt }` (ISO), e o front deixa de fixar "21h";
  - a coleta automática confere se há folga para as 3 chamadas antes de começar e, se não houver, registra o motivo (B-57) em vez de coletar só parte.
- **Risco:** baixo: muda só a leitura da cota e a decisão de começar a coleta. Se a premissa do dia UTC estiver errada, o `resetsAt` mostra a hora errada; conferir na documentação do Clarity.
- **Teste:** `GET config` às 20:59 e às 21:01 de SP mostra `quota.day` mudando e `callsToday` voltando a 0.

### B-61 · (Opcional) Guardar mapas de calor enviados (PNG/CSV) para análise por IA
`cosmético` · faltando · M

- **O que é:** o mapa de calor não sai pela API do Clarity, só por download manual no site, em PNG ou CSV. Hoje o painel orienta a baixar e anexar à mão numa conversa com a IA.
- **Evidência:**
  - front: `src/app/features/analysis/behavior.page.ts:216-237`;
  - backend: nenhuma rota aceita upload hoje (não há `FileInterceptor` em `src`), e o body parser só aceita JSON e urlencoded (`webhooks-nest-back/src/main.ts:26-27`). O `multer` já vem com o `@nestjs/platform-express` (`webhooks-nest-back/node_modules/@nestjs/platform-express/package.json:23`, versão 2.1.1), então o upload não precisa de dependência nova; no máximo `@types/multer` como devDependency, para os tipos.
- **Proposta:**
  - tabela aditiva `clarity_heatmaps` (`funnel_slug`, `page_url`, `device`, período, tipo `png`/`csv`, bytes, `sha256`, `storage_key`, `uploaded_by`, `created_at`);
  - `POST /clarity/:slug/heatmaps` (multipart, `clarity.edit`, até 5 MB, só `image/png` e `text/csv`), mais listagem, download e exclusão;
  - arquivos guardados fora do disco de produção (DigitalOcean Spaces), com retenção definida (ex.: 180 dias);
  - para a IA, o PNG vai como bloco de imagem;
  - antes de guardar, conferir que a imagem não mostra dado pessoal.
- **Risco:** sem o armazenamento externo, os arquivos disputam o disco que já está em 88% (B-69).
- **Teste:**
  - PNG de 4 MB → 201 e aparece na listagem;
  - arquivo de 6 MB → 413; `image/jpeg` → 415;
  - sem `clarity.edit` ou fora do escopo → 403;
  - depois da retenção, o expurgo apaga o arquivo no Spaces e a linha.

### B-79 · Dois projetos com o mesmo projeto do Clarity somam a cota e misturam os dados
`degrada` · bug · P

- **O que é:** o limite oficial é de 10 chamadas por dia por projeto do Clarity. O backend conta a cota por projeto do painel (`funnel_slug`) e aceita o mesmo `projectId` em mais de um projeto.
- **Evidência:**
  - backend: `webhooks-nest-back/prisma/schema.prisma:753` (`projectId` sem `@unique`) e `:786-795` (`ClarityApiCall` contado por `funnelSlug`); `webhooks-nest-back/src/clarity/clarity.service.ts:201-241` (`saveConfig` não confere repetição) e `:251-253` (`reserveCall` por slug); `webhooks-nest-back/src/clarity/clarity.controller.ts:58` ("10 chamadas/dia/projeto").
- **Hoje:** dois projetos do painel com o mesmo `projectId` somam até 16 chamadas por dia ao mesmo projeto do Clarity, e da 11ª em diante recebem 429. Cada um grava e mostra os dados do projeto do Clarity inteiro, sem filtro pelas páginas do projeto do painel. Sites com vários projetos no mesmo domínio (ex.: humanhelp.example.org) tornam o caso plausível.
- **Proposta:**
  - `PUT /clarity/:slug/config` recusa um `projectId` já ligado a outro projeto: 409 `CLARITY_PROJECT_IN_USE`, "Este projeto do Clarity já está ligado ao projeto X.";
  - ou, se o compartilhamento for intencional: contar a cota por `project_id` e filtrar as linhas de URL pelos domínios do projeto do painel antes de gravar ou de mostrar;
  - conferência:
    ```sql
    SELECT project_id, COUNT(*) FROM funnel_clarity_configs GROUP BY project_id HAVING COUNT(*) > 1;
    ```
- **Risco:** o 409 recusa um cadastro que hoje passa: rodar a conferência antes e resolver os repetidos. Contar por `project_id` muda a chave de `clarity_api_calls` (migration aditiva).
- **Teste:**
  - PUT com o `projectId` de outro projeto → 409;
  - o mesmo projeto regravando o próprio `projectId` → 200;
  - a conferência volta vazia depois da correção.

### B-80 · Sem `CLARITY_TOKEN_ENC_KEY`, Configurações → Clarity e a coleta dão 500 genérico
`degrada` · bug · P

- **O que é:** o token do Clarity é cifrado com `CLARITY_TOKEN_ENC_KEY`. Se a chave falta ou é inválida, `encryptToken` e `decryptToken` lançam `ClarityCryptoError`, que é um `Error` comum. Como não há filtro global de exceção, a resposta é o 500 padrão do Nest, e a tela mostra "Internal server error".
- **Evidência:**
  - backend: `webhooks-nest-back/src/clarity/clarity.crypto.ts:27` (a classe), `:29-41` (chave ausente ou com tamanho errado lança) e `:51-54` (a chave ativa é obrigatória); `webhooks-nest-back/src/clarity/clarity.service.ts:218` (cifra no `PUT config`) e `:305` (decifra na coleta, antes do laço dos planos); `webhooks-nest-back/.env.example:125-131` ("NÃO perder a chave: sem ela os tokens salvos viram inúteis"); não há `APP_FILTER` nem `@Catch` em `webhooks-nest-back/src`;
  - front: `src/app/core/api/api-error.ts` usa o `message` do corpo ("Internal server error") no toast de `src/app/features/settings/clarity.section.ts:216`.
- **Hoje:** não se sabe se a chave está definida em produção. Se não estiver, salvar o Clarity e "Coletar agora" dão 500, e a coleta automática só registra a falha no log. O Lote 0 só liga `CLARITY_SYNC_ENABLED`, e nem o B-13 nem o B-70 falam dessa chave.
- **Proposta:**
  - Lote 0, sem código: conferir que `CLARITY_TOKEN_ENC_KEY` existe no `.env` de produção e tem cópia segura fora do servidor, junto dos outros segredos;
  - chave ausente ou inválida → 503 `CLARITY_KEY_MISSING`, "A integração com o Clarity não está configurada no servidor."; token que não decifra → 422 `CLARITY_TOKEN_UNREADABLE`, "Não foi possível ler o token salvo. Cadastre o token de novo.". Não reaproveitar `CLARITY_NOT_CONFIGURED`, que já é o 404 de projeto sem cadastro (`clarity.service.ts:298`);
  - B-13: a chave entra no esquema do boot como aviso, não fatal;
  - B-57: gravar também a falha de decifrar;
  - B-70 e runbook (B-78): a chave faz parte do backup dos segredos, porque sem ela o backup do banco devolve tokens inúteis; documentar a rotação com `CLARITY_TOKEN_ENC_KEY_PREVIOUS` e o que fazer se ela se perder (recadastrar os tokens).
- **Risco:** nenhum para quem já tem a chave. Muda só o código e a mensagem do erro.
- **Teste:**
  - sem a chave: `PUT /clarity/<slug>/config` com token → 503 com a mensagem em pt-BR, e não 500; `POST /clarity/<slug>/sync` → 503;
  - token cifrado com outra chave → 422 `CLARITY_TOKEN_UNREADABLE`;
  - com a chave certa → 200, como hoje.

---

## 7. Operação e qualidade

### B-62 · Jest vermelho: 5 falhas fixas e 1 intermitente
`degrada` · bug · P

- **Evidência:**
  - (a) `webhooks-nest-back/src/dynamic-funnels/dynamic-funnels.service.spec.ts:612-621`, `:659`, `:696` e `:796`: o mock lê a chave antiga `funnelSlug_pageSlug`, mas o service (`dynamic-funnels.service.ts:2176-2200`) usa `funnelSlug_pageDomain_pageSlug`, que é a chave de `prisma/schema.prisma:444` desde 15/09. O `catch` do service (`:2212-2216`) engole o `TypeError`, e por isso 2 testes que esperam `null` passam por acidente;
  - (b) `webhooks-nest-back/src/auth/read-only-surface.spec.ts:41-62`: a lista de rotas públicas não tem `POST /wh/iugu` (`dynamic-funnels.controller.ts:654`, de 22/09);
  - (c) `webhooks-nest-back/src/common/session-token.spec.ts:33-42` troca o último caractere da assinatura. Os 2 bits finais desse caractere são descartados na decodificação (`session-token.ts:13-17`), então uma assinatura que termina em "A" continua válida quando vira "B", o que acontece em cerca de 6% das execuções.
- **Hoje:** não dá para exigir CI verde (B-64). A escolha de conta Utmify e de pixel por página fica sem teste de verdade.
- **Proposta:**
  - (a) mock indexado por `${pageDomain}|${pageSlug}`, lendo a chave nova, com `expect(warn).not.toHaveBeenCalled()` nos cenários que devem dar certo;
  - (b) incluir `"POST /wh/iugu"` na lista, com um comentário sobre o segredo e a reconsulta da fatura;
  - (c) alterar um caractere do meio da assinatura e, no `verifySessionToken`, aceitar só a forma canônica (`expected.toString("base64url")`).
- **Risco:** (a) e (b) mexem só em testes. (c) passa a recusar só tokens não canônicos, que o sistema não emite.
- **Teste:** `npx jest` verde e o `session-token.spec` rodado 200 vezes sem falha.

### B-63 · Nenhum teste protege as rotas que o painel usa
`degrada` · operação · P

- **Evidência:**
  - backend: `webhooks-nest-back/src/auth/read-only-surface.spec.ts` já varre as rotas pelos metadados do Nest, sem banco, mas nenhum spec lista as rotas do painel; foi assim que a Análise → Conversão sumiu (B-23);
  - front: `scripts/contract-check.mjs` só testa a Análise com `--metrics`.
- **Proposta:**
  - extrair o `collectRoutes()` para `src/auth/route-inventory.ts`;
  - criar `src/auth/panel-routes.spec.ts` com `PANEL_ROUTES`, que registra método, caminho, permissões e guards de cada chamada dos `*.api.ts` do front (cerca de 50);
  - o teste falha se uma rota sumir ou mudar de permissão;
  - no front, o `contract` sem `--metrics` testa a Análise com corpo inválido e espera 422, porque o zod valida antes da consulta pesada.
- **Risco:** nenhum: é só teste. Remover ou mudar uma rota do painel passa a exigir atualizar a lista, o que força a conversa com o front.
- **Teste:** o spec falha em `401eaff` apontando a rota da Análise → Conversão e passa com `b5e8abb`.

### B-64 · Sem CI: push na `main` vai direto para produção
`degrada` · operação · M

- **Evidência:**
  - backend: `webhooks-nest-back/.github/workflows/deploy.yml` é o único workflow: push na `main` → SSH → `deploy.sh`, sem `concurrency` e com a action fixada por tag; o `"test": "jest"` do `package.json` não roda em lugar nenhum.
- **Proposta:**
  - `ci.yml` em PR e em push na `main`, com `concurrency`;
  - passos: `npm ci`, `prisma generate` com `DATABASE_URL` fictício (`src/generated` fica fora do git), `tsc -p tsconfig.build.json --noEmit --incremental false`, `npm test -- --ci` e `npm run docs:openapi:check`;
  - `deploy.yml` passa a rodar no `workflow_run` do CI com sucesso, com `concurrency: deploy-prod` e a action fixada por SHA;
  - pós-deploy: health check (B-67) e `contract-check` com um token só de leitura em secret;
  - proteção de branch só depois do B-62;
  - o OpenAPI cobre só a API da régua; quem protege o painel é o B-63.
- **Risco:** o CI não toca a produção. O pós-deploy só lê: o `contract-check` faz GETs e as consultas POST de registros, e com `--metrics` varre a tabela, então roda uma vez por deploy. O token do contrato fica em secret do GitHub, só leitura e com validade de 90 dias.
- **Teste:**
  - PR com teste quebrado fica vermelho e não publica;
  - remover de propósito `POST /funnels/:slug/records/stats` faz o spec do B-63 falhar;
  - dois pushes seguidos saem em fila, com um boot por deploy no log do pm2;
  - o job pós-deploy termina verde.

### B-65 · Deploy sem checagem de saúde nem rollback, com 1–3 s de 502
`degrada` · operação · M

- **Evidência:**
  - backend: `webhooks-nest-back/.github/workflows/deploy.yml:17-23` (forced command `/www/sites/track.lusa-payments.com/deploy.sh`); o `deploy.sh` não está no git;
  - as migrations mostram que o script mudou sem histórico: a `20260915120000` diz "o deploy.sh NÃO roda migrations", e a `20260925120000_add_funnel_modules` diz "o deploy.sh já faz isso";
  - produção (não reconfirmado): 502 no nginx no segundo de cada boot, inclusive em `POST /api/wh/woovi` e `/api/ic/:slug`; cópias `deploy.sh.bak` e `dist.bak` feitas à mão no diretório em uso; boot duplo em 22/09.
- **Proposta:**
  - `ops/deploy.sh` versionado;
  - cada deploy numa pasta própria (`releases/<sha>`), com o `.env` compartilhado (`shared/.env`) e o build feito com a versão anterior ainda servindo;
  - `prisma migrate deploy` (só migrations aditivas);
  - troca do link `current` e reload do pm2;
  - health check por 30 s; se falhar, o link volta para a versão anterior, sai um aviso no Telegram e o job termina com erro;
  - manter as 5 últimas versões;
  - para zerar a queda: duas cópias em portas diferentes (3000 e 3001), trocando o upstream com `nginx -s reload`. O servidor tem 2 vCPUs e já usa swap, então cluster só depois de medir e do B-72;
  - até lá, não publicar enquanto a varredura de cobrança estiver rodando (ver "Ordem sugerida").
- **Risco:**
  - mudar o `cwd` do pm2 para `current/` e o `.env` para `shared/` exige uma janela de manutenção: fazer uma vez à mão e manter o diretório antigo como volta;
  - o rollback volta o código, mas não desfaz migration: por isso nada de DROP nem RENAME nas migrations;
  - o Prisma client é gerado em cada versão (`src/generated` fica fora do git);
  - duas cópias somam cerca de 350 MB de RSS num host que já usa swap.
- **Teste:**
  - publicar de propósito uma versão cujo `GET /api/health/ready` responde 503: o job fica vermelho, `readlink current` volta ao sha anterior, e painel e webhooks seguem respondendo;
  - `ls releases | wc -l` = 5;
  - com as duas portas, 0 respostas 502 no minuto do deploy (hoje, de 2 a 12 por deploy).

### B-66 · pm2 roda o `npm`: limite de memória sem efeito e 1,6 s para desligar
`degrada` · operação · P

- **Evidência:**
  - backend: `webhooks-nest-back/src/main.ts:34` (`enableShutdownHooks`: o sinal chega ao Node, e o problema é o prazo);
  - produção (não reconfirmado): `npm run start:prod` em fork; `max_memory_restart` de 200 MB aplicado ao npm (cerca de 44 MB), e não ao Node (345 MB); `kill_timeout` padrão de 1,6 s; 97 restarts; `npm warn Unknown global config "--init.module"` a cada boot.
- **Proposta:**
  - `ops/ecosystem.config.cjs` com `script: "dist/main.js"`, `--enable-source-maps`, `kill_timeout: 15000`, `wait_ready` (mais `process.send?.("ready")` depois do `listen`) e `time: true`;
  - `max_memory_restart` só depois de medir por uma semana;
  - aplicar numa janela, junto com o B-65.
- **Risco:** aplicado ao Node, o limite de 200 MB faria o processo reiniciar em laço. A troca (`pm2 delete` + `start`) derruba a API por cerca de 2 s, como um deploy, e com `kill_timeout` de 15 s o deploy fica até 15 s mais lento no pior caso.
- **Teste:**
  - `pm2 jlist` mostra `dist/main.js` como script e a memória real do Node (bem acima dos 44 MB do npm);
  - `pm2 reload` loga o desligamento do Nest antes do novo boot;
  - nenhuma linha `npm warn` no log;
  - stack traces apontam arquivo `.ts` e linha.

### B-67 · Sem health check que consulte o banco nem monitor externo
`degrada` · operação · P

- **Evidência:**
  - backend: `webhooks-nest-back/src/auth/auth.controller.ts:14-17` e `auth.service.ts:73-79` (resposta fixa, sem consultar nada).
- **Proposta:**
  - `GET /api/health`: só confirma que o processo está de pé, com o sha e a data do build;
  - `GET /api/health/ready`: `SELECT 1` com timeout de 2 s, última migration aplicada e crons em andamento, respondendo 200 ou 503; os detalhes só para admin;
  - monitor externo a cada 1 min, com aviso no Telegram;
  - o deploy usa a mesma rota (B-65);
  - o `ready` não pode usar o pool de leitura (B-71);
  - já hoje, sem deploy: monitor em `GET /api/ic/<slug-ativo>`, que consulta `funnel_configs` (`dynamic-funnels.controller.ts:197-201`).
- **Risco:** baixo. A resposta não pode expor segredo nem detalhe útil a um ataque.
- **Teste:**
  - jest com Prisma simulado: `SELECT 1` rejeitado → 503; resolvido → 200 com o sha;
  - em produção, `curl -s https://api.example.com/api/health/ready` → 200 com o sha do último deploy;
  - local, com o MariaDB parado → 503 em até 2 s.

### B-68 · Sem log por requisição, sem alerta de 5xx ou queda, payload da Meta (API de Conversões) com IP no log
`degrada` · operação · M

- **Evidência:**
  - backend: `webhooks-nest-back/src/main.ts:18-20` (logger padrão, colorido; o comentário da linha 8 diz que dado pessoal fica em debug); não há `APP_INTERCEPTOR`, `APP_FILTER` nem `@Catch` em `src`; `webhooks-nest-back/src/capi/capi.service.ts:163-168` (payload inteiro em nível `log`, com IP e user agent do doador); os únicos alertas são o `ic-alerts` e o teste manual de notificações;
  - produção (não reconfirmado): stdout de cerca de 20 MB por dia com códigos de cor; 131 erros de pool em 18/09 sem nenhum aviso.
- **Proposta:**
  - `ConsoleLogger({ json: isProd, colors: !isProd })`;
  - interceptor que grava uma linha por requisição (`method`, `route`, `status`, `ms`, `userId`, `slug`), sem corpo e sem `Authorization`; nas rotas públicas de alto volume, só com erro ou acima de 2 s;
  - filtro de exceção que mantém os formatos de erro atuais e avisa no Telegram em 5xx de `/wh/*`, em pool esgotado e em rajadas de erro, com no máximo 1 aviso por rota a cada 10 min;
  - payload da Meta (`capi.service.ts`) só em `debug`;
  - aviso no boot com o sha e o motivo (deploy ou queda), mais `uncaughtException` e `unhandledRejection`;
  - `$request_time` no log do nginx.
- **Risco:** trocar o formato do log quebra quem faz grep à mão: registrar no runbook. O interceptor não pode gravar corpo nem `Authorization`, e o filtro precisa manter os formatos de erro atuais (`{ ok:false, error, message }` e o 422 com `issues`). Os avisos dependem do Telegram, que hoje não tem nova tentativa (B-81).
- **Teste:**
  - a última linha do log do pm2 passada no `jq .` é JSON válido;
  - um 5xx forçado gera 1 aviso no Telegram e nenhum repetido em 10 min;
  - stdout abaixo de 5 MB por dia, e `grep -c client_ip_address` no log do dia = 0;
  - `kill -9` no Node gera 1 aviso de "restart sem deploy".

### B-69 · Disco de produção em 88%, logs do nginx sem rotação
`degrada` · operação · P

- **Evidência:** produção (não reconfirmado):
  - `/dev/vda1` com 155 GB, 21 GB livres;
  - `/www/wwwlogs` com 53 GB, e o log do track com 3,6 GB desde 29/05;
  - MariaDB, dumps e o site de doação `humanhelp.example.org` no mesmo disco.
- **Hoje:** com o disco cheio, o MariaDB para de gravar, e os webhooks e a página de doação caem.
- **Proposta:**
  - logrotate diário com 14 cópias e `nginx -s reopen`;
  - antes de truncar, arquivar os logs com acesso restrito, porque eles contêm `?key=` (B-15);
  - alerta de disco acima de 85% pelo agente de monitoramento da DigitalOcean;
  - revisar `/www/backup` com o dono antes de apagar qualquer coisa.
- **Risco:** o `nginx -s reopen` não derruba conexões. Não apagar log sem arquivar, porque ele pode servir de evidência de pagamento, e não mexer em backup sem decisão do dono.
- **Teste:**
  - depois de 2 dias há `*.log.1` e `*.gz` em `/www/wwwlogs`, e o log do track tem menos de 200 MB;
  - disco abaixo de 70%;
  - baixar o limiar do alerta de propósito dispara a mensagem.

### B-70 · Backup só diário e no mesmo disco, sem binlog nem teste de restauração
`degrada` · operação · M

- **Evidência:** produção (não reconfirmado):
  - dump do aaPanel às 05:10, com 3 cópias no mesmo disco;
  - binlog praticamente desligado;
  - cópia externa não confirmada;
  - MariaDB 10.11.10.
- **Proposta:**
  - cópia externa diária (Spaces/S3), com credencial que só grava, bucket versionado e retenção de 7 diárias, 4 semanais e 3 mensais;
  - binlog em ROW com expiração de 3 dias, depois de liberar disco;
  - confirmar que o dump usa `--single-transaction --quick`;
  - teste de restauração mensal num banco à parte, que também serve de homologação;
  - guardar à parte, com o mesmo cuidado, os segredos sem os quais o backup não serve inteiro, como a `CLARITY_TOKEN_ENC_KEY` (B-80).
- **Risco:** o binlog aumenta I/O e disco: ligar só com folga no disco e expiração curta. A restauração de cerca de 3,5 GB concorre com a produção: fazer de madrugada, com `nice`/`ionice`, ou em outra máquina. A credencial do bucket não pode apagar.
- **Teste:**
  - o objeto do dia está no bucket, com tamanho próximo ao do dump local;
  - `SHOW VARIABLES LIKE 'log_bin'` = ON, e `SHOW BINARY LOGS` lista arquivos de hoje;
  - o teste mensal de restauração mostra as mesmas contagens;
  - uma restauração até um horário escolhido funciona em ambiente de teste.

### B-71 · Um pool só para leituras pesadas e webhooks, sem limite de tempo por consulta
`degrada` · operação · M

- **Evidência:**
  - backend: `webhooks-nest-back/src/prisma/prisma.service.ts:53-68` (um pool, 15 conexões, espera de 10 s por conexão, sem `max_statement_time`); `dynamic-funnels.service.ts:1548` (5 consultas em paralelo), `:1772` (facetas) e `:1235-1251` (stats);
  - front: `src/app/core/api/interceptors.ts:26-27` desiste em 30 s na maioria das rotas e em 120 s nas que têm `/metrics` na URL (Análise → Conversão e a régua) e na coleta do Clarity; o banco continua executando depois disso;
  - produção (não reconfirmado): em 18/09 e 22/09, antes de o pool subir de 5 para 15 (`b6474ec`), leituras esgotaram o pool e derrubaram webhooks. Não há registro de esgotamento depois disso.
- **Proposta:**
  - `PrismaReadService` com 6 conexões e espera de 5 s, para as leituras do painel, da API pública e das métricas;
  - `SET STATEMENT max_statement_time=20 FOR SELECT ...` nas leituras do painel e da API pública, abaixo dos 30 s que o front espera nessas rotas → 503 `QUERY_TIMEOUT`, "A consulta demorou demais. Reduza o período e tente de novo.";
  - nas rotas de `/metrics`, o front espera 120 s. Decidir se elas entram no teto de 20 s (a Análise → Conversão leva cerca de 5 s a frio no maior projeto, B-23, mas o "Máximo" pode passar disso) ou ganham um teto próprio abaixo de 120 s, por exemplo 60 s;
  - no máximo 2 consultas caras ao mesmo tempo (sem `dataFrom` ou com mais de 31 dias); as demais esperam até 5 s e depois recebem 503 `BUSY`.
- **Risco:** dois pools somam 21 conexões, bem abaixo do `max_connections` de 500 (`prisma.service.ts:38-40`). Um `max_statement_time` curto demais corta consultas legítimas: começar com 20 s e ajustar pelo p95 (B-68).
- **Teste:**
  - em homologação, 20 requisições simultâneas a `/records/query` em "Máximo" com `POST /api/ic/:slug` em paralelo: o checkout iniciado com p95 abaixo de 500 ms e nenhum "pool timeout";
  - unitário: o erro 1969 do MariaDB vira 503 `QUERY_TIMEOUT`;
  - em produção, 7 dias sem P2010/45028 no log de erro.

### B-72 · Crons no processo web com trava em memória
`degrada` · operação · M

- **Evidência:**
  - backend: `webhooks-nest-back/src/app.module.ts:32` (`ScheduleModule` na API); crons em `ic-alerts.service.ts:103`, `webhook-payloads.service.ts:312`, `recurring-charges.service.ts:117` e `clarity.service.ts:393`; trava `running` em memória nos três com varredura (`recurring-charges.service.ts:94`, `ic-alerts.service.ts:95`, `clarity.service.ts:75`);
  - backend: duas instâncias não cobram em dobro, porque o ciclo é reservado com UNIQUE antes do POST (`recurring-charges.service.ts:329-345`). A segunda varredura, porém, promove a UNKNOWN os PENDING que a primeira ainda está processando (`:286-293`);
  - produção (não reconfirmado): varredura de 24/09 das 09:00 às 10:26, com 9.377 mandatos.
- **Proposta:**
  - separar os papéis por env: `ROLE=api` e `ROLE=worker` (o `ScheduleModule` só no worker);
  - tabelas aditivas `cron_locks` (com `locked_until`) e `cron_runs`;
  - PENDING só vira órfão depois de 30 min;
  - `GET /api/ops/cron-runs` (admin);
  - o deploy não reinicia o worker enquanto a varredura de cobrança estiver rodando;
  - fazer junto com os itens B-65 e B-66.
- **Risco:** separar os processos muda o boot, por isso vai junto com B-65 e B-66. Uma trava mal feita prende o job: usar `locked_until` com expiração. O `NOW(3)` da sessão do banco está em UTC (`prisma.service.ts:13-16`): comparar sempre no mesmo relógio.
- **Teste:**
  - com 2 workers ligados, uma só varredura por dia e um só registro em `cron_runs`;
  - matar o worker no meio deixa a execução como `interrupted` e gera aviso;
  - `GET /api/ops/cron-runs` lista as execuções com o resumo.

### B-73 · Pix Automático: 429 do lusapayments gasta tentativa e pode abandonar o ciclo
`degrada` · bug · P

- **Evidência:**
  - backend: `webhooks-nest-back/src/recurring-charges/lusapayments.client.ts:10-11` (rotas públicas com limite de requisições) e `:130` (`ambiguous = res.status >= 500 || !json`, então 429 vira recusa definitiva); `webhooks-nest-back/src/recurring-charges/recurring-charges.service.ts:28` (3 tentativas), `:304` (desiste do ciclo) e `:384-392`;
  - produção (não reconfirmado): 103 recusas por "HTTP 429" em 25/09.
- **Hoje:** três varreduras seguidas com 429 abandonam a cobrança do mês, sem nenhuma recusa do doador ou do banco.
- **Proposta:**
  - 429, 408 e 425 viram "adiado": o ciclo volta sem gastar tentativa e o processo espera `min(Retry-After, 60 s)`;
  - pausa entre mandatos (`LUSA_PACE_MS`, ex.: 250 ms);
  - o resumo diário conta os adiados à parte;
  - antes, confirmar com o time do lusapayments que o 429 vem antes de criar a cobrança. Se não vier, tratar como ambíguo (UNKNOWN).
- **Risco:** a pausa alonga a varredura: 9,3 mil mandatos × 250 ms ≈ +39 min. A de 24/09, que foi das 09:00 às 10:26, passaria de 11:00. Com isso, a janela fixa "09:00–10:30" deixa de valer, e a regra de publicação vira "enquanto `ic-cycle-charges` estiver rodando" (ver "Ordem sugerida"). Ajustar o valor da pausa medindo a duração depois do deploy.
- **Teste:**
  - fetch simulado devolvendo 429 → `attempts` continua 0;
  - 400 com `success: false` mantém o comportamento de hoje.

### B-74 · `ensureIcTable` roda 22 DDL por tabela a cada processo novo
`degrada` · dívida · M

- **Evidência:**
  - backend: `webhooks-nest-back/src/funnels/funnels.service.ts:1390-1577` (22 comandos: CREATE, 9 ADD COLUMN e 12 ADD INDEX); o controle é um `Set` em memória (`:333`, `:1576`); a função roda no caminho do `/records/query`, dos webhooks e do checkout iniciado (`POST /api/ic/:slug`).
- **Hoje:**
  - o primeiro acesso a cada tabela depois de cada deploy repete os 22 comandos, mesmo quando o acesso vem de um webhook;
  - acessos simultâneos rodam os comandos em paralelo;
  - um índice novo viraria um ALTER na hora sobre uma tabela grande.
- **Proposta:**
  - migration aditiva com `ic_schema_versions` e a constante `IC_SCHEMA_VERSION`: se a versão bater, 1 SELECT e pronto;
  - `npm run schema:sync` no deploy aplica os DDL e grava a versão;
  - `Map<string, Promise>` para os acessos simultâneos;
  - `SET STATEMENT lock_wait_timeout=5 FOR ALTER TABLE ...`;
  - índices novos só por script com `ALGORITHM=INPLACE, LOCK=NONE`, de madrugada.
- **Risco:** o `schema:sync` acrescenta alguns segundos ao deploy e exige privilégio de ALTER para o usuário do banco que roda o deploy (o do app já tem, porque roda os DDL hoje; conferir se o deploy usa o mesmo).
- **Teste:**
  - depois do deploy, a primeira requisição de cada projeto roda 0 ALTER (processlist ou log);
  - `schema:sync` duas vezes seguidas: a segunda não muda nada;
  - índice criado pelo script sem travar INSERT: `POST /api/ic/:slug` durante o ALTER responde em menos de 500 ms.

### B-75 · Servidor compartilhado sem monitor de capacidade nem slow query log
`degrada` · operação · P

- **Evidência:** produção (não reconfirmado):
  - 2 vCPUs e 7,9 GB, com 1,4 GB de swap em uso;
  - o pm2 roda 4 apps, entre eles o site de doação `soshumanhelp_org`, e o MariaDB fica no mesmo host.
- **Proposta:**
  - agente da DigitalOcean com alertas de CPU acima de 85% por 10 min, memória acima de 90%, disco acima de 85% e load acima de 4;
  - slow query log com limite de 2 s, com rotação;
  - critério no runbook para separar o site ou o banco da API.
- **Risco:** o agente da DigitalOcean é leve e só lê. O slow log com limite de 2 s gera pouco I/O, mas precisa de rotação por causa do disco em 88%. Não ligar `log_queries_not_using_indexes`, que gera volume demais.
- **Teste:** um alerta de teste (limite de CPU baixado de propósito) chega; depois de um dia, o slow log tem as consultas de "Máximo" do maior projeto e nenhuma do `POST /api/ic`.

### B-76 · Versão do Node não declarada
`cosmético` · dívida · P

- **Evidência:**
  - backend: `webhooks-nest-back/package.json` sem `engines` e com `@types/node` `^20` (linha 66); não há `.nvmrc`;
  - produção (não reconfirmado): Node 24.16.0; os testes locais rodam em Node 22.
- **Proposta:**
  - `.nvmrc` com `24.16.0`;
  - `"engines": { "node": ">=24.16 <25" }`, `@types/node` `^24` e `engine-strict`;
  - no CI, `node-version-file`.
- **Risco:** nenhum em produção. Com `engine-strict`, o `npm ci` passa a falhar em Node 22, a versão em que a equipe e o jest rodam hoje. Isso é de propósito: avisar a equipe antes e trocar o Node local.
- **Teste:**
  - `npm ci` em Node 22 falha com erro de engine;
  - o CI usa o mesmo `node -v` da produção;
  - `pm2 jlist` mostra o interpretador da versão declarada.

### B-77 · Byte NUL literal em `capi.service.ts` faz o git tratá-lo como binário
`cosmético` · dívida · P

- **Evidência:** `webhooks-nest-back/src/capi/capi.service.ts:144` tem o byte 0x00 digitado dentro da template string, e o arquivo usa fim de linha CRLF. O comando `file` responde "data", e o `git diff` não mostra o conteúdo.
- **Proposta:**
  - trocar o byte por `"\u0000"`, que gera a mesma chave;
  - converter o arquivo para LF;
  - `.gitattributes` com `* text=auto eol=lf`.
- **Risco:** nenhum. O escape gera a mesma chave.
- **Teste:** `git diff` e `git log -p` mostram texto; `file src/capi/capi.service.ts` indica texto UTF-8; `capi.service.spec` continua verde.

### B-78 · Documentação de operação ausente ou desatualizada
`cosmético` · dívida · P

- **Evidência:**
  - `webhooks-nest-back/README.md:4-16` fala em "hospedagem prevista" e em rotas "a implementar";
  - `webhooks-nest-back/CLAUDE.md` aponta para o `AGENTS.md`, que traz regras de Next.js;
  - não há runbook.
- **Proposta:**
  - `docs/runbook.md` com:
    - deploy e rollback;
    - restauração de backup;
    - rotação do `AUTH_SECRET` e da chave do Clarity;
    - disco cheio e pool esgotado;
    - varredura de cobrança interrompida;
    - onde ver cada log;
  - versionar o `ops/`;
  - atualizar o README;
  - `AGENTS.md` com as regras do Nest: migrations aditivas escritas à mão, hora de parede de SP, specs de superfície e rotas do painel.
- **Risco:** nenhum.
- **Teste:** sem teste automatizado. Conferência manual: alguém que não conhece o sistema segue o runbook e faz rollback e restauração em homologação sem ajuda. O `deploy.sh` do servidor é igual ao do repositório (checado no CI).

### B-81 · `ic-alerts` com alarme falso e mudo com o site fora; Telegram sem nova tentativa
`degrada` · operação · M

> **26/09/2026:** com a decisão de centralizar os avisos no Telegram (doc 03 §4), a parte do `NotificationsService` (nova tentativa e registro da falha) deixa de ser melhoria e passa a ser **pré-requisito da Fase 1 da Sentinela**: sem ela, um 429 do Telegram apaga o único aviso.

- **O que é:** o `ic-alerts` é o único alerta automático de pagamentos. Roda a cada 15 min e compara a conversão da hora com os 14 dias anteriores. Tem defeitos que não dependem da IA. O `NotificationsService`, que ele usa e de que B-57, B-65 e B-68 também dependem, não tem nova tentativa nem fila.
- **Evidência:**
  - backend: `webhooks-nest-back/src/ic-alerts/ic-alerts.service.ts:120-130` (`Date` real e `getHours()` contra colunas em hora de parede: a janela sai deslocada 3 h), `:190` e `:203-206` (com menos de 15 checkouts iniciados, o alerta aberto é resolvido), `:224-226` (`reconcile` só procura alerta aberto na hora corrente), `:159` e `:169` (`COUNT(*)` inclui os pagos sintéticos do B-47) e `:329` (ignora o retorno do envio);
  - backend: `webhooks-nest-back/src/notifications/notifications.service.ts:19-57` (um chat só; falha só vai para o log);
  - análise completa em `docs/futuro/02-ia-monitoramento-e-melhorias.md` §1.5 e §1.6; é a Fase 0.3 daquele documento (§1.9).
- **Hoje:**
  - checkouts recentes puxam a conversão para baixo e geram alarme falso, e a faixa das 00h às 02h nunca é avaliada;
  - uma queda que atravessa a virada da hora nunca é resolvida;
  - com o site fora do ar, os checkouts somem, o alerta aberto é resolvido e o canal fica em silêncio justamente no pior caso;
  - se o Telegram falhar, o aviso se perde.
- **Proposta:**
  - hora de parede com `toSaoPauloWallClock` (`webhooks-nest-back/src/common/time.ts:19`) e limites como texto (`webhooks-nest-back/src/common/date-bound.ts`);
  - tirar os pagos sintéticos com a mesma regra do B-47;
  - `reconcile` procura o alerta aberto em qualquer hora do dia;
  - alerta de queda de volume: checkouts iniciados abaixo do piso esperado abrem alerta, em vez de resolver;
  - `IC_ALERTS_ENABLED` para desligar sem deploy;
  - Telegram: até 3 tentativas com espera, respeitando o `retry_after` do 429 do Telegram, e registro da falha.
- **Risco:** a correção do fuso muda quando os alertas disparam (menos alarmes falsos). O alerta de volume pode fazer ruído de madrugada: calibrar os pisos com `npm run diag:volume` antes de ligar.
- **Teste:**
  - com o relógio fixo em 02:30 de SP, a faixa das 02h é avaliada;
  - uma queda aberta às 10h é resolvida às 11h quando a conversão volta;
  - uma hora sem checkout, com a base de 14 dias acima do piso, abre "queda de volume" em vez de resolver;
  - Telegram com 500 na 1ª tentativa e 200 na 2ª entrega 1 mensagem.

---

## Ordem sugerida

Cada lote pode ir para produção sozinho: nenhum item depende de outro de um lote posterior. Em todos:

- publicar fora da varredura de cobrança, ou seja, não enquanto o `ic-cycle-charges` estiver rodando. Ele começa às 09:00; a de 24/09 terminou às 10:26, e depois do B-73 a pausa entre mandatos deve levar o fim para perto de 11:05 (considerar até 11:15). Conferir o fim do dia pela linha `Varredura REAL <data>` no log do pm2 ou, depois do B-72, em `cron_runs`;
- migrations só aditivas (o `deploy.sh` roda `prisma migrate deploy` antes do restart);
- rodar os SELECTs de conferência de cada item antes do deploy.

1. **Lote 0 — configuração e conferências, sem código (pode ser hoje)**
   - B-80, passo 1: conferir que `CLARITY_TOKEN_ENC_KEY` existe no `.env` de produção e tem cópia segura.
   - B-56: ligar a coleta do Clarity e reiniciar.
   - B-67: monitor externo provisório em `GET /api/ic/<slug>`.
   - B-69: logrotate e alerta de disco, arquivando antes os logs com `?key=`.
   - B-11, passo 4: revisar o limite por IP da borda para `/api` (faixas da Vercel).
   - B-17, passo 0: conferir se `GET /api/ic_ish_luna?limit=1` sem token responde 200 ou 401. Se vazar, aplicar o paliativo no nginx.
   - B-16, passo 1: conferir na Woovi que nada aponta para a captura.
2. **Lote 1 — desbloqueia o painel (código pequeno, sem mudança para o painel antigo)**
   - B-62 (testes).
   - B-63 (spec das rotas do painel).
   - B-23 + B-59 (merge de `b5e8abb` com o rótulo novo).
   - B-01, B-24, B-34, B-21 e B-77.
   - B-03 (migration só de dados), depois do ok do Mateus.
   - B-16, passos 1 e 2: remover o módulo de captura (depois da conferência na Woovi) e tirar o `woovi-capture.log` do git.
   - Depois do deploy: `npm run contract -- --metrics`.
3. **Lote 2 — escopo e contas, antes de dar qualquer permissão a não-admin**
   - B-02, B-04, B-05 (depois do B-04), B-06, B-08 e B-10.
   - B-12, passos 1 a 3 e 4c, junto com o B-04: coluna `sessions_revoked_at`, `uid` no token e revogação na troca de e-mail.
   - B-07, conforme a decisão.
   - B-09, só depois do B-08.
   - B-17, primeiro no painel antigo e depois no backend.
4. **Lote 3 — dinheiro e dados (cada item com a conferência SQL antes)**
   - B-33 (com a correção de dados) e B-73 (cobrança recorrente).
   - B-26, B-27 e B-28.
   - B-35, só o campo informativo; desligar o fallback fica para depois da conferência.
   - B-14: validação no cadastro; a flag `REQUIRE_WEBHOOK_SECRET` por último.
   - B-42, só a guarda `NOT_PAID`.
   - B-43, B-45 + B-44, B-46, B-47, B-48, B-39 e B-53.
   - B-51 (primeiro no front) e B-52.
5. **Lote 4 — migrations aditivas e endurecimento**
   - B-12 (resto: `logout-all`, revogação na troca de senha e botão no front), B-11, B-13, B-19 (atrás de flag) e B-20.
   - B-49, B-50 (fase 1), B-57, B-58, B-60, B-79, B-80 e B-41.
6. **Lote 5 — operação (em paralelo, com quem tem acesso ao servidor)**
   - B-64 (depois do B-62).
   - B-65 + B-66 (mesma janela), B-67, B-68, B-70, B-71, B-72 e B-74.
   - B-55, depois do B-72 (worker) e do B-74 (`schema:sync`).
   - B-81 (`ic-alerts` e Telegram).
   - B-75, B-76 (avisar a equipe antes) e B-78.
   - B-15 e B-16, passos 3 e 4 (histórico do git e limite de corpo).
7. **Lote 6 — depois das decisões de produto**
   - B-25, B-36, B-29 e B-42 (fallback pelo cenário do projeto).
   - B-18, B-22, B-30, B-31, B-32, B-37, B-38, B-40, B-54 e B-61.

**Base para a IA.** B-41 (auditoria), B-45, B-46 e B-47 (regras únicas para pagos sintéticos e para "Como identificamos o pagamento"), B-55, B-56, B-58 (série do Clarity), B-68 (observabilidade) e B-81 (`ic-alerts`) também servem de base para o monitoramento com IA. O B-81 é a Fase 0.3 de `docs/futuro/02-ia-monitoramento-e-melhorias.md` (§1.6 e §1.9), que tem a análise completa.

---

## Decisões que dependem de vocês

1. **Notas (B-03):** tudo bem todos os admins passarem a ler as notas? O conteúdo de `panel_notes` pode ficar visível? (Mateus)
2. **Projeto inativo (B-25):** vira "arquivado", continuando a gravar pagamentos e a cobrar a recorrência sem enviar para Utmify e Meta, ou fica como está e o painel muda o texto?
3. **"Identificar também pelo nome" (B-36):** respeitar o interruptor (com backfill para todos ligados) ou tirá-lo do painel?
4. **Seletores (B-07):** quem edita ou cria projeto pode ver a lista de tokens e grupos, ou vocês concedem `tokens.view`/`pixels.view` a essas pessoas?
5. **`GET /funnels` para quem só tem `registros.view` (B-01):** a projeção inclui os grupos de pixels (`funnelKey` e `*PixelKey`), ou o front trata uma marca `partial`?
6. **Id de projeto inexistente para não-admin (B-02):** 403 ou 404?
7. **Segredo do webhook (B-14):** exigir no cadastro ou gerar e mostrar uma vez? Quando ligar `REQUIRE_WEBHOOK_SECRET`?
8. **Sair (B-12):** o "Sair" comum encerra a sessão em todos os dispositivos?
9. **Token compartilhado (B-10):** a exclusão por não-admin é bloqueada ou só avisada?
10. **"Enviar pendentes" sem configuração por domínio (B-42):** ligar o envio pelo cenário do projeto?
11. **Histórico do git com CPF/CNPJ (B-16):** reescrever com `git filter-repo` e force-push? Registrar o caso para a LGPD?
12. **Excluir projeto (B-29):** apagar também os registros manuais, os da Atribuição do app, o histórico do Clarity, os alertas e as referências do GiveWP, ou bloquear a recriação do slug?
13. **Teto de valor por doação (B-43):** `MAX_DONATION_CENTS` de R$ 1 milhão serve?
14. **Nova origem `email` em "Como identificamos o pagamento" (B-45):** criar o valor ou reaproveitar `first_name`, que também é estimado?
15. **Fallback da Utmify para a conta padrão (B-35):** manter ou desligar depois da conferência?
16. **Clarity (B-56, B-58, B-61):** qual teto diário manter, qual retenção de `clarity_snapshots` e se vale guardar mapas de calor, e por quanto tempo.
17. **Servidor (B-65, B-69, B-70):** o que pode sair de `/www/backup`, onde fica a cópia externa, e troca entre duas portas ou cluster.
18. **Modo cookie (B-22):** fazer agora ou deixar para depois da v1?
19. **Páginas legadas do painel antigo (B-17):** `/painel/ish-luna` e `/painel/cdm-mili` passam a enviar Bearer ou saem do painel antigo? Sem essa escolha, a correção do backend não pode subir.
20. **Clarity compartilhado (B-79):** dois projetos do painel podem usar o mesmo projeto do Clarity (e aí a cota passa a ser por `project_id`), ou o cadastro recusa?

**Confirmações externas**

| Com quem | O quê | Libera |
|---|---|---|
| Time do lusapayments | O 429 vem antes de criar a cobrança? | B-73 (tratar 429 como adiado) |
| lusa-api | Para quais ONGs ele chama o `/paid`? | B-50, fase 1 (filtro por ONG) |
| Repositórios dos sites | Quais campos cada site lê de `GET /api/ic/:slug`? | B-18 (`IC_PUBLIC_MINIMAL`) |
| Painel da Woovi | Nenhum webhook aponta para `/api/wh/woovi/capture`? | B-16 (remover a captura) |
| Vercel | Quais cabeçalhos de IP o rewrite repassa? | B-11 (chave por IP do limitador) |
| Documentação do Clarity | A cota diária vira à meia-noite UTC? | B-60 (`resetsAt`) |
