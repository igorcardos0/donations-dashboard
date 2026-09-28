# 03 — Sentinela: erros de pagamento, modo lançamento de 24 h e alertas no painel e no Telegram

**Situação (26/09/2026):** §1 (Sentinela) e §2 (modo lançamento) **implementados** — backend na branch `feat/sentinela` do `webhooks-nest-back` (desligado por padrão) e painel em Análise → Lançamentos (atrás de `features.sentinel`). §3 a §6 continuam **proposta**. **Decisão de 26/09/2026: canal único no Telegram; a Evolution API (WhatsApp) foi descartada — ver §4.** Ver "Estado da implementação" no fim.
**Para:** Igor (dono) e Mateus (backend).
**Relação com os outros documentos:** o `02-ia-monitoramento-e-melhorias.md` desenha a Sentinela a fundo (estatística, prompts, custo, tabelas). Este aqui é o **plano de produto e de entrega** do que foi pedido em 25/09/2026:

- identificar erros de pagamento e checkouts fora do esperado;
- vigiar sozinho uma página nova por 24 h;
- avisar no painel e num canal de mensagens (pedido como WhatsApp via Evolution API; **decidido em 26/09/2026: Telegram**, §4).

Onde houver detalhe técnico lá, este documento aponta em vez de repetir.

---

## Resumo

1. **Sentinela (vigia):** a cada 5 min, compara cada projeto com ele mesmo (mesmo dia da semana e horário, últimas 4 semanas) e abre um alerta quando algo sai da faixa: checkouts sem virar pagamento, gateway parado, webhook com erro, envio para Utmify/Meta falhando, valor médio estranho, erro de JavaScript na página. **Quem decide o alarme é a regra, com número.**
2. **Modo lançamento:** página nova (ou botão "Monitorar lançamento") entra em observação por 24 h, com limites mais sensíveis, monitor sintético da página a cada 2 min e pareceres em 15 min, 1 h, 6 h e 24 h.
3. **Avisos:** central de alertas e farol no painel; **Telegram** num grupo, com bot de comandos (`status`, `ok`, `silenciar 1h`). Canal único: o painel é a reserva quando o Telegram falha.
4. **IA (Claude):** explica a causa provável, escreve o parecer do lançamento e o resumo do dia. Não decide alarme e não recebe dado pessoal. Custo estimado de US$ 30 a 40/mês (conta no doc 02).

---

## O que já existe (e vira peça da Sentinela)

| Peça | Onde | O que faz hoje | O que muda |
|---|---|---|---|
| Detector de conversão | `webhooks-nest-back/src/ic-alerts/ic-alerts.service.ts` | Cron `*/15`. Compara a conversão de hoje com 14 dias (z ≤ −2; mínimo de 30 registros de base e 15 de hoje; ignora os últimos 20 min). | Vira o detector S1 da Sentinela, com base por dia da semana e horário, e passa a gravar alerta em tabela, não só mandar mensagem. |
| Envio de aviso | `webhooks-nest-back/src/notifications/notifications.service.ts` | `send(text)` para o Telegram (`TELEGRAM_BOT_TOKEN`/`TELEGRAM_CHAT_ID`; vazio = só log). | Vira o **canal único** de aviso (§4), com nova tentativa e gravidade por destino; o painel guarda o alerta. |
| Dados de checkout e pagamento | tabelas `ic_<slug>` (um lead por linha, `event`, `paid_at`, `gateway`, `utmify_sent_at`, `capi_sent_at`, `page_url`) e `wh_<slug>` (webhooks crus) | Base do painel. | Fonte dos detectores. |
| Comportamento da página | `clarity_snapshots` (coleta diária ligada em 25/09) | Tela Análise → Comportamento. | Sinal S10 e evidência dos alertas de conversão. |

---

## 1. O que a Sentinela vigia

Cada detector é uma função pura e testada (ex.: `src/sentinel/detectors/*.ts`). Ela recebe agregados de 5 min e devolve `nada`, `atenção` ou `crítico`, com os números que justificam. Base = mesmo dia da semana e horário nas últimas 4 semanas. Sem base suficiente (projeto novo, madrugada com pouco volume), o detector fica mudo, não chuta.

| # | Sinal | Regra inicial (ajustável por projeto) | Gravidade |
|---|---|---|---|
| S1 | **Checkouts sem pagamento** | Checkouts iniciados na janela ≥ normal, mas pagos abaixo do limite inferior (z ≤ −2) por 2 janelas seguidas | crítico se pagos = 0 com ≥ 10 checkouts; senão atenção |
| S2 | **Pagamentos parados** | Nenhum pago há N min quando o esperado (Poisson, pela base) era ≥ 5 | crítico |
| S3 | **Meio de pagamento parado** | Um gateway (InfoPago, Woovi, Iugu, GiveWP) sem pago há N min enquanto os outros pagam | crítico |
| S4 | **Webhook com erro** | Respostas 4xx/5xx ou assinatura inválida em `/wh/*` acima de 3 em 10 min; ou nenhum webhook do gateway quando há checkouts | crítico |
| S5 | **Pago sem checkout / identificação ruim** | Proporção de pagos "Pelo nome (estimado)" ou sem lead acima do normal | atenção |
| S6 | **Valor fora do normal** | Ticket médio da janela fora da faixa (ex.: todo mundo pagando R$ 5 → valor padrão errado na página) | atenção → crítico se ≥ 80% dos pagos no mesmo valor atípico |
| S7 | **Envio Utmify/Meta falhando** | Pagos há > 15 min sem `utmify_sent_at`/`capi_sent_at` onde o envio está ligado | atenção (vira crítico após 1 h) |
| S8 | **Pico de checkouts** | Checkouts muito acima do normal com muitos do mesmo IP/aparelho (robô ou ataque) | atenção |
| S9 | **Erros e lentidão da API** | Taxa de 5xx do backend > 2% em 5 min, ou p95 de latência do checkout acima do limite | crítico |
| S10 | **Página com atrito (Clarity)** | Erros de JavaScript ou cliques de raiva na página de doação acima do dobro da média da semana | atenção (entra como evidência de S1) |
| S11 | **Recorrência** | Recusas na varredura do dia acima do normal; 429 do gateway contado à parte | atenção |
| S12 | **Página fora do ar** | Monitor sintético (ver §2) falhou 2 vezes seguidas | crítico |

**Anti-alarme-falso:**
- 2 janelas seguidas antes de abrir (exceto S12);
- volume mínimo;
- o mesmo problema é **um** alerta, atualizado enquanto dura;
- fecha sozinho depois de 2 janelas normais;
- "silenciar" por projeto e por sinal.

---

## 2. Modo lançamento (24 h de observação)

**Quando começa**
- **Automático:** a primeira doação ou checkout com uma `page_url` que o projeto nunca teve.
- **Manual:** botão **"Monitorar lançamento"**. Nas Configurações → Por página, ou num alerta de "página nova vista". O usuário informa a URL e, se quiser, a campanha.

**O que muda durante as 24 h**
- Detectores a cada **1 min** para aquela página, com limites mais sensíveis (z ≤ −1,5; S2 com metade do tempo).
- **Base de comparação:** página nova não tem histórico. Usa as **primeiras 24 h das páginas irmãs** (mesmo projeto e tipo de campanha) e, sem irmãs, a média do projeto.
- **Monitor sintético a cada 2 min:** o backend abre a URL e confere:
  - status 200 e tempo de resposta;
  - HTML com o botão/formulário de doar e o script do checkout;
  - pixel da Meta presente;
  - valor padrão igual ao configurado;
  - certificado válido.

  Não cria checkout nem pagamento de teste.

**Marcos, cada um com um parecer curto no painel e no Telegram**

| Marco | Pergunta |
|---|---|
| 15 min | Página no ar? Chegou o primeiro checkout? O primeiro pago? |
| 1 h | Conversão dentro da faixa das irmãs? Envios Utmify/Meta saindo? Webhooks ok? |
| 6 h | Celular × computador normais? Erros de JS ou cliques de raiva (Clarity)? Ticket médio esperado? |
| 24 h | **Relatório final pela IA:** "saudável" ou "precisa de atenção", com os números, a causa provável e o que fazer. Encerra a observação. |

**No painel:** selo **"Em observação · 14 h restantes"** na página, linha do tempo dos marcos e botão "Encerrar observação".

---

## 3. Alarmes no painel

**Feito em 26/09/2026**, menos som/notificação do navegador (ver o fim da seção).

- **Sino no topo** com contador de alertas abertos. Abre a **Central de alertas** (`/alertas`): lista por gravidade, filtros por projeto e sinal, linha do tempo de cada alerta (quando abriu, números, o que a IA disse, quem viu).
- **Farol por projeto** na Visão geral e na lista de Projetos: verde / amarelo / vermelho.
- **Faixa vermelha fixa** no topo enquanto houver crítico aberto no projeto atual.
- **Som e notificação do navegador** (Notifications API) com o painel aberto — **não feito**, é o que falta do §3. Opcional, ligado por usuário em Minha conta. Depois: notificação no celular com PWA.
- **Ações em cada alerta:**
  - **Vi (reconhecer):** para de escalar;
  - **Silenciar** 1 h, 6 h ou até amanhã;
  - **Abrir investigação:** a IA junta as evidências — **fora da v1** (depende do §5);
  - **Reenviar envios** (S7) — **fora da v1** (depende do §6);
  - **Ver doações**, que abre Doações do projeto, nos sinais que aparecem nos registros; e **Ver o lançamento** quando o alerta veio de uma página em observação.
- **Permissões novas:** `alertas.view` (ver) e `alertas.edit` (reconhecer, silenciar, configurar limites e destinatários).
- **Interruptor (feito em 26/09/2026; desde 28/09/2026 em Alertas → O que vigiar):** uma **chave mestra** (só admin) e um interruptor **por projeto**. Estado na tabela `sentinel_settings`, lida pelo backend a cada 30 s; `SENTINEL_ENABLED=0` no `.env` tranca tudo desligado e o painel não liga. Desligar pede confirmação. Ver `docs/backend/02` §9.

**Atualização: 60 s, não os 8 s do resto do painel.** A varredura da Sentinela roda a cada 5 min, então perguntar de 8 em 8 s custa 37 chamadas para cada achado novo. Passar `intervalMs: 60_000` no `liveQuery` (`src/app/core/realtime/live-query.ts:74`) já resolve. Depois pode virar SSE.

### Impacto no backend (conferido em 26/09/2026, commit `60b1974` da `feat/sentinela`)

A Central de alertas **não precisa de nada novo no backend** e não mexe em nenhum dado existente:

| Ponto | Situação |
|---|---|
| Rotas | `GET /sentinel/status`, `/alerts`, `/launches`, `/launches/:id` já existem (`src/sentinel/sentinel.controller.ts`), atrás de `SessionGuard` + `PermissionsGuard` com `alertas.view`, escopo por projeto e o alerta global da API (`*`) só para admin. |
| Escrita | Só `ack` e `silence`, e só em colunas de `sentinel_alerts` (`acknowledged_at`, `acknowledged_by`, `silenced_until`) — tabela nova. **Nada toca em `ic_<slug>`, `wh_<slug>`, `funnel_configs` ou envios.** |
| Migration | `20260926120000_add_sentinel` é só `CREATE TABLE` (três tabelas novas, com índice por `funnel_slug, status`). Aditiva: nada existente é alterado. |
| Custo por chamada | `/sentinel/status` = 4 consultas leves (lista de projetos ativos + dois `GROUP BY` nas tabelas novas indexadas + um `COUNT` para admin). Nada do peso de `/records/query` (B-52) nem do funil de abandono (B-51). A 60 s, é ruído. |
| Com a Sentinela desligada | As rotas de leitura respondem normalmente, com listas vazias e `enabled: false` — o farol some sozinho. |
| `ApiHealthMiddleware` | Entra em `forRoutes("*")` mesmo com `SENTINEL_ENABLED=0`: conta status por minuto num `Map` de no máximo 30 chaves, podado a cada requisição. Um listener de `finish` por requisição; sem I/O, sem consulta. |
| Risco real, único | Publicar o front com `"sentinel": true` **antes** de a migration rodar: aí toda chamada dá 500 porque as tabelas não existem. Por isso a ordem do "Para subir" é backend primeiro, flag depois. |

O que **não** dá para fazer sem código novo no backend: "Abrir investigação" (§5, IA), "Reenviar envios" (§6) e configurar limites/destinatários (`sentinel_settings`). Na primeira versão da Central, esses botões ficam de fora.

---

## 4. Telegram (canal único de aviso)

**Decisão de 26/09/2026: os avisos ficam centralizados no Telegram.** A Evolution API foi **descartada**. Motivos:

- ela fala com o **WhatsApp Web**, que não é uma interface oficial: o número pode ser banido, e quem for banido perde o canal de alerta sem aviso;
- exige um chip, uma instância e um processo a mais para manter no ar — mais uma peça que cai justamente quando algo já está errado;
- o Telegram **já está em produção** (`NotificationsService`, bot `@lusa_alertas_bot`), é oficial, gratuito, tem grupo e o bot de comandos é nativo;
- um canal só significa um lugar para calibrar limites, horário silencioso e escalonamento, em vez de dois com regras que divergem com o tempo.

Se um dia a entrega no WhatsApp virar requisito (por exemplo, para alguém que não usa Telegram), o caminho é a **WhatsApp Cloud API** — oficial, da Meta, paga por conversa e com modelos de mensagem aprovados —, não a Evolution.

### O que já existe

`NotificationsService.send(text)` chama o `sendMessage` do bot com `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID`; os dois vazios = canal desligado (só log). Nunca-fatal: uma falha de envio não derruba webhook nem cron (`webhooks-nest-back/src/notifications/notifications.service.ts:19-57`). A Sentinela do §1 já avisa por aí ao **abrir**, **piorar** e **resolver** um alerta.

### O que falta

| Item | O que fazer |
|---|---|
| **Nova tentativa** | Hoje uma falha do Telegram perde o aviso para sempre (`notifications.service.ts:43-56`: só loga). Até 3 tentativas com espera, respeitando o `retry_after` do 429, e a falha registrada. É o **B-81** do doc 01 — com canal único, ele deixa de ser "degrada" e passa a ser pré-requisito da Fase 1. |
| **Destino por gravidade** | `TELEGRAM_CHAT_ID` é um chat só. Crítico vai na hora; atenção entra num resumo a cada 1 h; info só no resumo diário (09:00). Opcional: `TELEGRAM_CHAT_ID_CRITICAL` para separar o grupo dos críticos. |
| **Horário silencioso** | Configurável (ex.: 23h–7h só críticos), em `sentinel_settings`. |
| **Escalonamento** | Crítico sem "ok" em 15 min repete a mensagem marcando a pessoa seguinte da lista (`@usuario` no grupo). |
| **Link para o painel** | Cada mensagem com o link direto do alerta (`https://<painel>/alertas/123`). |
| **Canal fora do ar** | Sem WhatsApp não há mais "canal reserva": a **reserva é o painel**, que é a fonte da verdade (`sentinel_alerts`). O envio que falhar fica registrado no alerta (`notified_at` nulo) e entra no resumo seguinte, para nada se perder em silêncio. |

**Mensagens por modelo fixo**, com os números calculados pelo código. A IA só acrescenta a linha "Provável causa". Exemplo:

```
🔴 Patas do Sol — nenhum Pix pago há 40 min
Normal agora: 6 a 10. Checkouts continuam chegando (23).
Provável causa: webhook da Woovi com erro 401 desde 14:12.
Painel: https://<painel>/alertas/123
Responda "ok" para marcar como visto.
```

### Bot de duas vias (fase 3)

O Telegram entrega as mensagens do grupo por webhook (`setWebhook` apontando para `POST /api/sentinel/telegram/webhook`, com `secret_token`) ou por `getUpdates`. O backend confere o segredo e se o `from.id` de quem mandou está em `TELEGRAM_ALLOWED_IDS`; qualquer outro id é ignorado em silêncio.

| Comando | Resposta |
|---|---|
| `status` | Farol de todos os projetos e alertas abertos |
| `status <projeto>` | Últimas 2 h do projeto: checkouts, pagos, conversão × normal, alertas |
| `ok` / `ok 123` | Reconhece o último alerta (ou o 123) |
| `silenciar 1h` / `silenciar <projeto> 6h` | Silencia |
| `lançamentos` | Páginas em observação e o último marco de cada uma |
| `relatório` | Resumo do dia até agora |
| qualquer outra pergunta | (fase 3) a IA responde com os mesmos dados agregados, sem PII |

Reconhecer e silenciar pelo bot usam as **mesmas rotas** do painel (`/sentinel/alerts/:id/ack` e `/silence`), então os dois lados nunca discordam.

### Regras para não virar spam

- **Crítico:** vai na hora. **Atenção:** vai num resumo a cada 1 h. **Info:** só no resumo diário (09:00).
- O mesmo problema é **uma** mensagem; atualizações só quando piora ou resolve ("✅ resolvido após 25 min").
- **Horário silencioso** configurável (ex.: 23h–7h só críticos).
- **Escalonamento:** crítico sem "ok" em 15 min marca a pessoa seguinte da lista.

---

## 5. Onde entra a IA

| Uso | Quando | Entrada | Saída |
|---|---|---|---|
| Causa provável | Ao abrir um alerta crítico ou de atenção | Pacote de evidências agregado: série de 5 min, gateways, webhooks, envios, Clarity, mudanças de configuração recentes | 1–2 frases e "o que conferir primeiro", com as evidências citadas |
| Parecer de lançamento | Marcos de 6 h e 24 h | Série da página nova × irmãs, monitor sintético, Clarity | "saudável" / "atenção" + motivo + ações |
| Resumo diário e semanal | 09:00 / segunda | Agregados do período | Texto curto para o Telegram e o painel |
| Bot (fase 3) | Pergunta livre no Telegram | Ferramentas de leitura pré-aprovadas (consultas agregadas) | Resposta com números |

**Regras:**
- nenhum dado pessoal vai para o modelo;
- a mensagem de alarme sai mesmo se a IA falhar (sem a linha "Provável causa");
- teto de gasto por mês.

Modelo, prompts, esquema de saída e custo: ver o doc 02, §2.

---

## 6. Automações seguras (sem IA)

- **Reenvio automático** para Utmify/Meta dos pagos que ficaram sem envio (S7), usando o caminho do `replayMissingTracking`, com limite por hora.
- **Reconsulta** no gateway quando o pago chega incompleto.
- **Checagem diária de configuração:** projeto sem token, página sem pixel, domínio sem configuração de envio, Clarity sem coleta.
- **Nada que mexe em dinheiro ou anúncio é automático:** pausar campanha ou trocar gateway aparecem como **sugestão com botão**.

---

## 7. Peças no backend

- **Módulo `src/sentinel/`:** agendador, detectores puros, canais (`TelegramChannel` e painel), monitor sintético e o serviço de IA.
- **Tabelas, com migration só aditiva:**
  - `sentinel_alerts`: projeto, sinal, gravidade, estado, números, janela, IA, reconhecido por/quando, silenciado até;
  - `sentinel_launch_watches`: projeto, URL, início, fim, base usada, marcos e pareceres;
  - `sentinel_synthetic_checks`: URL, horário, status, tempo, o que faltou;
  - `sentinel_settings`: limites por projeto, destinatários, horário silencioso.
- **Rotas, com `alertas.view` / `alertas.edit`:**
  - `GET /sentinel/alerts?status=&slug=`, `GET /sentinel/alerts/:id`;
  - `POST /sentinel/alerts/:id/ack`, `POST /sentinel/alerts/:id/silence`;
  - `GET /sentinel/status` (farol);
  - `POST /sentinel/launches`, `GET /sentinel/launches`, `POST /sentinel/launches/:id/close`;
  - `GET|PUT /sentinel/settings/:slug`;
  - `POST /sentinel/telegram/webhook` (pública, conferida pelo `secret_token` do Telegram).
- **No front**, seguindo o `CLAUDE.md`: tipos em `core/models`, serviço em `core/api-services`, handlers no mock com alertas simulados (e um botão na DevToolbar para "quebrar um gateway" e ver o alarme), linha no `docs/backend/02`.

---

## 8. Plano de entrega

| Fase | Entra | Prazo aproximado | Pronto quando |
|---|---|---|---|
| 0 | Pré-requisitos: Lote 1 de segurança do doc 01 e CI no backend (build + testes antes do deploy) | 2–3 dias | Deploy só sobe com CI verde |
| 1 | Sentinela S1–S9 e S12 sem IA, tabela de alertas, Central de alertas + sino + farol + faixa, Telegram com nova tentativa (B-81) | 1–2 semanas | Simular "gateway parado" no mock e em produção (projeto de teste) e receber o alerta no painel e no Telegram em ≤ 10 min |
| 2 | Modo lançamento 24 h, monitor sintético, S10 (Clarity), causa provável e parecer pela IA | ~1 semana | Uma página nova real passa pelos 4 marcos com parecer |
| 3 | Bot de duas vias, resumo diário/semanal, IA respondendo perguntas, reenvio automático | ~1 semana | Comandos funcionando só para os ids autorizados |

**Métricas de sucesso:**
- tempo entre o problema começar e alguém ver (meta: < 15 min para críticos);
- alarmes falsos por semana (meta: ≤ 2);
- quanto do problema foi pego pela Sentinela antes de um doador reclamar.

---

## 9. Decisões que dependem de vocês

1. **Canal:** ~~Evolution/WhatsApp~~ — **decidido em 26/09/2026: Telegram**, canal único (§4).
2. **Quem recebe:** lista de pessoas no grupo do Telegram e a ordem de escalonamento dos críticos.
3. **Horário silencioso:** das 23h às 7h, só críticos?
4. **Limites iniciais:** quantos minutos sem pago contam como "parado" em cada projeto (depende do volume; o padrão sugerido vem da base de 4 semanas).
5. **Modo lançamento automático:** ligar para toda página nova ou só com o botão?
6. **Monitor sintético:** quais URLs vigiar sempre (além das páginas em lançamento)?
7. **Orçamento de IA:** teto mensal (sugestão: US$ 50).

---

## Estado da implementação

### Feito (§1 e §2)

| Parte | Onde | Observação |
|---|---|---|
| Detectores S1–S12 | `webhooks-nest-back/src/sentinel/detectors.ts` (regras puras, 30 testes em `src/sentinel/*.spec.ts`) | Números e regras como na tabela do §1, com duas diferenças: **S4** usa o resultado gravado de cada webhook (`error` e `no_match` na `wh_<slug>`), sem contar "assinatura inválida" à parte; **S9** mede só a taxa de 5xx (a latência p95 ficou para depois). |
| Varredura de 5 min | `src/sentinel/sentinel.service.ts` + `sentinel.queries.ts` | Base = mesma janela nas 4 semanas anteriores. S1 usa a última hora "madura" (sem os 20 min mais recentes). Quando S2 (nenhum pagamento) dispara, S1 não avisa junto. Consulta que falha não resolve alerta. |
| Ciclo do alerta | `src/sentinel/alerts.service.ts` | Pendente na 1ª janela, aberto na 2ª (avisa), resolvido após 2 janelas normais (avisa "✅ normalizou"). Piorar de atenção para crítico avisa de novo. Silenciado não avisa. |
| Canal | Telegram existente (`NotificationsService`) | É o canal definitivo (§4). Falta nova tentativa, gravidade por destino, horário silencioso e escalonamento. |
| Modo lançamento | `src/sentinel/launch.ts` (regras) + `launch.service.ts` | Abre sozinho quando uma página (domínio + 1º segmento) recebe o primeiro checkout da história, ou pelo botão. Monitor a cada 2 min: status, tempo, HTML não vazio, pixel da Meta; só https público de domínio já visto no projeto (sem rede interna). Na página, a cada 1 min: S12 e S1 com a sensibilidade de lançamento contra a referência das irmãs. Marcos de 15 min, 1 h, 6 h (inclui Clarity da URL, se houver) e 24 h com parecer por regra. |
| Rotas | `/sentinel/status`, `/alerts`, `/alerts/:id/ack`, `/alerts/:id/silence`, `/launches`, `/launches/:id`, `/launches/:id/close`, `POST /launches` | Permissões `alertas.view` / `alertas.edit`, escopo por projeto; o alerta global da API (`*`) só para admin. Ver `docs/backend/02` §4 e §9. |
| Painel | **Alertas** (`src/app/features/alerts/`): Central (`alerts.page.ts`), **Lançamentos** (`launches.page.ts`, `launch-card.ts`, `launch-dialog.ts`) e **O que vigiar** (`watch.page.ts`, `watch-master.ts`, `watch-project.ts`); mais `layout/alerts-bell.ts`, `layout/critical-banner.ts`, `shared/ui/sentinel-beacon.ts`, `core/sentinel/sentinel.store.ts` | Selo, monitor, referência, linha do tempo dos marcos, alertas da página, "Monitorar lançamento", "Encerrar observação", `?id=` do aviso e o **interruptor** (chave mestra + projeto). Mock completo e e2e (`e2e/launches.spec.ts`), axe nos dois temas. |
| Ligar com segurança | `.env` | `SENTINEL_ENABLED=1` liga; `SENTINEL_DRY_RUN=1` só registra no log o que acharia (validar as consultas em produção antes de avisar de verdade). Com a Sentinela ligada, o `ic-alerts` antigo fica calado. |

### Guardado para depois

- **§2, itens que faltaram:** conferir no monitor se o **valor padrão** da página é o configurado; botão "Monitorar lançamento" também em Configurações → Por página; parecer de 24 h **escrito pela IA** (hoje é texto por regra).
- **§3, o que faltou:** som e notificação do navegador (Notifications API), com o liga/desliga por usuário em Minha conta. O resto do §3 está feito.
- **§4 Telegram:** nova tentativa no envio (B-81 do doc 01), um destino por gravidade, horário silencioso, escalonamento e bot de comandos.
- **§5 IA:** causa provável, parecer do lançamento, resumos, perguntas no bot.
- **§6 Automações:** reenvio automático Utmify/Meta, reconsulta no gateway, checagem diária de configuração.
- **`sentinel_settings`:** guarda o liga/desliga e o "O que vigiar" (ver abaixo); faltam **limites por projeto** e **destinatários** (hoje os limites são os do §1, iguais para todos).

### Para subir

1. Revisar e subir a branch `feat/sentinela` (as duas migrations rodam no deploy; nada muda até ligar).
2. No `.env` do servidor: `SENTINEL_DRY_RUN=1` e **deixar o `SENTINEL_ENABLED` de fora** (padrão desligado); reiniciar.
3. No painel: `"sentinel": true` em `public/config.json` e publicar. Em Análise → Lançamentos, ligar a **chave mestra** e deixar ligado **um projeto só** (desligar os outros) — é o ensaio, então nada é gravado nem enviado.
4. Acompanhar `pm2 logs track-lusa-nest | grep -E "ensaio|Sentinela"` por algumas horas.
5. Sem erros de consulta e com achados que fazem sentido: tirar o `SENTINEL_DRY_RUN`, reiniciar e ligar os outros projetos pelo painel.
6. Se algum dia for preciso calar tudo sem o painel: `SENTINEL_ENABLED=0` e reiniciar.

---

## Precisão (26/09/2026, branch `feat/sentinela-precisao`)

Para não disparar à toa, o S1 (queda de conversão) passou a seguir 6 passos, e todos os números ficam em **`webhooks-nest-back/src/sentinel/rules.ts`**:

1. **Base robusta:** mediana das 4 semanas no mesmo horário; a semana fora da curva (feriado, incidente) sai.
2. **Robôs fora:** um IP com 5 ou mais checkouts e nenhum pago não entra na conta.
3. **Mistura de campanhas:** o esperado usa a conversão histórica de cada campanha que está entrando agora. Tráfego frio que entrou não é problema.
4. **Teste exato** (binomial): a queda precisa ter chance de 1 em 100 ou menos de ser acaso.
5. **Tamanho do efeito:** faltar pelo menos 3 doações e 30% de queda. Estatisticamente forte, mas pequeno, não avisa.
6. **Persistência e histerese:** atenção abre em 3 checagens seguidas e crítico em 2. Depois de aberto, continua com critério mais frouxo (1 em 10 e 15%), para não abrir e fechar.

Também entraram:
- maturação aprendida por projeto (90% dos pagamentos chegam dentro dela);
- histerese no S5 e no S7;
- 10 min de aquecimento depois de reiniciar (deploy);
- **reprocessamento do passado** (`node dist/sentinel/backtest.js`) para calibrar com dados reais antes de ligar.

## O que vigiar e menos ruído (28/09/2026, branches `fix/sentinela-ruido` do backend)

Pedido: alerta só de projeto com campanha no ar e só do que faz sentido, com escolha por projeto do que é vigiado e do que vai para o Telegram. Tudo de alerta e monitoramento foi para **Alertas** (abas Alertas, Lançamentos e O que vigiar; Lançamentos saiu de Análise).

- **Alarmes falsos corrigidos** (vistos em produção):
  - "Meio de pagamento parado" em **"(sem meio)"** (pago sem gateway gravado) — não é meio de pagamento, saiu do S3.
  - "Meio de pagamento parado" em **infopago_pix_direto** depois do failover com a Iugu (22/09) — o S3 só avisa quando os outros meios **não** assumiram o volume do parado (compara, na última hora, "normal dos outros + normal deste" contra "só o normal dos outros").
  - "Página fora do ar" em **http://localhost:3000/…** — checkout de teste de dev contra a API de produção abria lançamento. Localhost, IP e http não abrem mais, e a observação que já existia é encerrada sozinha.
- **Escolha por projeto** (`sentinel_settings.config`): vigiar ou não, **só com campanha no ar** (padrão: sim; `rules.campanha`) e, para cada tipo de alerta e para os lançamentos, **Desligado / Painel / Telegram**. Recomendado em `src/sentinel/watch.ts`.
- **Chave mestra:** **horário silencioso** (só crítico no Telegram) e o canal dos erros da API.
- **Encerrado ≠ resolvido:** o que deixou de ser vigiado (tipo desligado, projeto fora, sem campanha, observação encerrada) é fechado sem mensagem, com `closed_reason`, e aparece como "Encerrado".
- **Sem "✅ normalizou" de alerta que nunca foi ao Telegram.**
- **`ic-alerts`** respeita a escolha explícita: projeto fora da vigilância ou "Conversão caiu" fora do Telegram também o calam.

## ROI e a Utmify

A API da Utmify **só recebe vendas** (`POST https://api.utmify.com.br/api-credentials/orders`). Não existe endpoint de leitura para gasto, ROI, dashboard ou pedidos, e o gasto que ela mostra vem da conexão direta com as contas de anúncio. Para ter gasto e ROI no painel, o caminho é ler o gasto **direto da Meta** (Marketing API → Insights da conta de anúncio; o projeto já guarda `metaAdAccountId`) e cruzar com as doações do banco por campanha. Fica como próxima ideia, sem implementação.
