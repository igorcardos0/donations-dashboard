# 03 — Sentinela: erros de pagamento, modo lançamento de 24 h e alertas no painel e no WhatsApp

**Situação (26/09/2026):** §1 (Sentinela) e §2 (modo lançamento) **implementados** — backend na branch `feat/sentinela` do `webhooks-nest-back` (desligado por padrão) e painel em Análise → Lançamentos (atrás de `features.sentinel`). §3 a §6 continuam **proposta**. Ver "Estado da implementação" no fim.
**Para:** Igor (dono) e Mateus (backend).
**Relação com os outros documentos:** o `02-ia-monitoramento-e-melhorias.md` desenha a Sentinela a fundo (estatística, prompts, custo, tabelas). Este aqui é o **plano de produto e de entrega** do que foi pedido em 25/09/2026:

- identificar erros de pagamento e checkouts fora do esperado;
- vigiar sozinho uma página nova por 24 h;
- avisar no painel e no WhatsApp (Evolution API).

Onde houver detalhe técnico lá, este documento aponta em vez de repetir.

---

## Resumo

1. **Sentinela (vigia):** a cada 5 min, compara cada projeto com ele mesmo (mesmo dia da semana e horário, últimas 4 semanas) e abre um alerta quando algo sai da faixa: checkouts sem virar pagamento, gateway parado, webhook com erro, envio para Utmify/Meta falhando, valor médio estranho, erro de JavaScript na página. **Quem decide o alarme é a regra, com número.**
2. **Modo lançamento:** página nova (ou botão "Monitorar lançamento") entra em observação por 24 h, com limites mais sensíveis, monitor sintético da página a cada 2 min e pareceres em 15 min, 1 h, 6 h e 24 h.
3. **Avisos:** central de alertas e farol no painel; WhatsApp num grupo via Evolution API, com bot de comandos (`status`, `ok`, `silenciar 1h`); Telegram como reserva.
4. **IA (Claude):** explica a causa provável, escreve o parecer do lançamento e o resumo do dia. Não decide alarme e não recebe dado pessoal. Custo estimado de US$ 30 a 40/mês (conta no doc 02).

---

## O que já existe (e vira peça da Sentinela)

| Peça | Onde | O que faz hoje | O que muda |
|---|---|---|---|
| Detector de conversão | `webhooks-nest-back/src/ic-alerts/ic-alerts.service.ts` | Cron `*/15`. Compara a conversão de hoje com 14 dias (z ≤ −2; mínimo de 30 registros de base e 15 de hoje; ignora os últimos 20 min). | Vira o detector S1 da Sentinela, com base por dia da semana e horário, e passa a gravar alerta em tabela, não só mandar mensagem. |
| Envio de aviso | `webhooks-nest-back/src/notifications/notifications.service.ts` | `send(text)` para o Telegram (`TELEGRAM_BOT_TOKEN`/`TELEGRAM_CHAT_ID`; vazio = só log). | Vira um dos canais de uma interface comum (Telegram, WhatsApp, painel). |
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

**Marcos, cada um com um parecer curto no painel e no WhatsApp**

| Marco | Pergunta |
|---|---|
| 15 min | Página no ar? Chegou o primeiro checkout? O primeiro pago? |
| 1 h | Conversão dentro da faixa das irmãs? Envios Utmify/Meta saindo? Webhooks ok? |
| 6 h | Celular × computador normais? Erros de JS ou cliques de raiva (Clarity)? Ticket médio esperado? |
| 24 h | **Relatório final pela IA:** "saudável" ou "precisa de atenção", com os números, a causa provável e o que fazer. Encerra a observação. |

**No painel:** selo **"Em observação · 14 h restantes"** na página, linha do tempo dos marcos e botão "Encerrar observação".

---

## 3. Alarmes no painel

- **Sino no topo** com contador de alertas abertos. Abre a **Central de alertas** (`/alertas`): lista por gravidade, filtros por projeto e sinal, linha do tempo de cada alerta (quando abriu, números, o que a IA disse, quem viu).
- **Farol por projeto** na Visão geral e na lista de Projetos: verde / amarelo / vermelho.
- **Faixa vermelha fixa** no topo enquanto houver crítico aberto no projeto atual.
- **Som e notificação do navegador** (Notifications API) com o painel aberto. Opcional, ligado por usuário em Minha conta. Depois: notificação no celular com PWA.
- **Ações em cada alerta:**
  - **Vi (reconhecer):** para de escalar;
  - **Silenciar** 1 h, 6 h ou até amanhã;
  - **Abrir investigação:** a IA junta as evidências;
  - quando couber, **Reenviar envios** (S7) ou **Ver doações afetadas**, que abre Doações já filtrado.
- **Permissões novas:** `alertas.view` (ver) e `alertas.edit` (reconhecer, silenciar, configurar limites e destinatários).

Atualização em tempo real pelo mesmo polling de 8 s do painel. Depois pode virar SSE.

---

## 4. WhatsApp com a Evolution API

### Envio

- **Configuração no `.env` do backend:**
  - `EVOLUTION_URL`, `EVOLUTION_API_KEY`, `EVOLUTION_INSTANCE`;
  - `ALERTS_WHATSAPP_GROUP`: JID do grupo, `...@g.us`;
  - `ALERTS_WHATSAPP_ALLOWED`: números autorizados a comandar o bot.

  Tudo vazio = canal desligado, como o Telegram hoje.
- **Chamada:** `POST {EVOLUTION_URL}/message/sendText/{EVOLUTION_INSTANCE}` com cabeçalho `apikey` e corpo `{ "number": "<grupo ou número>", "text": "..." }`. Conferir os nomes na versão instalada da Evolution.
- **Mensagens por modelo fixo**, com os números calculados pelo código. A IA só acrescenta a linha "Provável causa". Exemplo:

```
🔴 Patas do Sol — nenhum Pix pago há 40 min
Normal agora: 6 a 10. Checkouts continuam chegando (23).
Provável causa: webhook da Woovi com erro 401 desde 14:12.
Painel: https://<painel>/alertas/123
Responda "ok" para marcar como visto.
```

### Bot de duas vias

A Evolution manda as mensagens recebidas (evento `MESSAGES_UPSERT`) para `POST /api/sentinel/whatsapp/webhook`. O backend confere a chave do webhook e se o número está em `ALERTS_WHATSAPP_ALLOWED`.

| Comando | Resposta |
|---|---|
| `status` | Farol de todos os projetos e alertas abertos |
| `status <projeto>` | Últimas 2 h do projeto: checkouts, pagos, conversão × normal, alertas |
| `ok` / `ok 123` | Reconhece o último alerta (ou o 123) |
| `silenciar 1h` / `silenciar <projeto> 6h` | Silencia |
| `lançamentos` | Páginas em observação e o último marco de cada uma |
| `relatório` | Resumo do dia até agora |
| qualquer outra pergunta | (fase 3) a IA responde com os mesmos dados agregados, sem PII |

### Regras para não virar spam

- **Crítico:** vai na hora. **Atenção:** vai num resumo a cada 1 h. **Info:** só no resumo diário (09:00).
- O mesmo problema é **uma** mensagem; atualizações só quando piora ou resolve ("✅ resolvido após 25 min").
- **Horário silencioso** configurável (ex.: 23h–7h só críticos).
- **Escalonamento:** crítico sem "ok" em 15 min marca a pessoa seguinte da lista. Sem resposta em 30 min, Telegram também.

### Riscos e alternativa

- **Risco de banimento:** a Evolution usa o WhatsApp Web (não oficial). Use **um chip só para alertas**, nunca o número principal, e um grupo pequeno.
- **Reserva:** manter o **Telegram** para quando a instância cair. A própria Sentinela alerta "WhatsApp fora" pelo Telegram.
- **Se a estabilidade virar prioridade:** a **WhatsApp Cloud API** (oficial, da Meta) é paga por conversa e exige modelos de mensagem aprovados.

---

## 5. Onde entra a IA

| Uso | Quando | Entrada | Saída |
|---|---|---|---|
| Causa provável | Ao abrir um alerta crítico ou de atenção | Pacote de evidências agregado: série de 5 min, gateways, webhooks, envios, Clarity, mudanças de configuração recentes | 1–2 frases e "o que conferir primeiro", com as evidências citadas |
| Parecer de lançamento | Marcos de 6 h e 24 h | Série da página nova × irmãs, monitor sintético, Clarity | "saudável" / "atenção" + motivo + ações |
| Resumo diário e semanal | 09:00 / segunda | Agregados do período | Texto curto para o WhatsApp e o painel |
| Bot (fase 3) | Pergunta livre no WhatsApp | Ferramentas de leitura pré-aprovadas (consultas agregadas) | Resposta com números |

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

- **Módulo `src/sentinel/`:** agendador, detectores puros, canais (`TelegramChannel`, `WhatsAppEvolutionChannel`, painel), monitor sintético e o serviço de IA.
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
  - `POST /sentinel/whatsapp/webhook` (pública, com chave).
- **No front**, seguindo o `CLAUDE.md`: tipos em `core/models`, serviço em `core/api-services`, handlers no mock com alertas simulados (e um botão na DevToolbar para "quebrar um gateway" e ver o alarme), linha no `docs/backend/02`.

---

## 8. Plano de entrega

| Fase | Entra | Prazo aproximado | Pronto quando |
|---|---|---|---|
| 0 | Pré-requisitos: Lote 1 de segurança do doc 01 e CI no backend (build + testes antes do deploy) | 2–3 dias | Deploy só sobe com CI verde |
| 1 | Sentinela S1–S9 e S12 sem IA, tabela de alertas, Central de alertas + sino + farol + faixa, WhatsApp (envio) + Telegram | 1–2 semanas | Simular "gateway parado" no mock e em produção (projeto de teste) e receber o alerta nos dois canais em ≤ 10 min |
| 2 | Modo lançamento 24 h, monitor sintético, S10 (Clarity), causa provável e parecer pela IA | ~1 semana | Uma página nova real passa pelos 4 marcos com parecer |
| 3 | Bot de duas vias, resumo diário/semanal, IA respondendo perguntas, reenvio automático | ~1 semana | Comandos funcionando só para números autorizados |

**Métricas de sucesso:**
- tempo entre o problema começar e alguém ver (meta: < 15 min para críticos);
- alarmes falsos por semana (meta: ≤ 2);
- quanto do problema foi pego pela Sentinela antes de um doador reclamar.

---

## 9. Decisões que dependem de vocês

1. **Evolution:** já existe uma instância? Onde roda, qual versão, qual número (chip só para alertas)?
2. **Quem recebe:** lista de pessoas no grupo e a ordem de escalonamento dos críticos.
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
| Canal | Telegram existente (`NotificationsService`) | WhatsApp é o §4 (pendente). |
| Modo lançamento | `src/sentinel/launch.ts` (regras) + `launch.service.ts` | Abre sozinho quando uma página (domínio + 1º segmento) recebe o primeiro checkout da história, ou pelo botão. Monitor a cada 2 min: status, tempo, HTML não vazio, pixel da Meta; só https público de domínio já visto no projeto (sem rede interna). Na página, a cada 1 min: S12 e S1 com a sensibilidade de lançamento contra a referência das irmãs. Marcos de 15 min, 1 h, 6 h (inclui Clarity da URL, se houver) e 24 h com parecer por regra. |
| Rotas | `/sentinel/status`, `/alerts`, `/alerts/:id/ack`, `/alerts/:id/silence`, `/launches`, `/launches/:id`, `/launches/:id/close`, `POST /launches` | Permissões `alertas.view` / `alertas.edit`, escopo por projeto; o alerta global da API (`*`) só para admin. Ver `docs/backend/02` §4 e §9. |
| Painel | Análise → **Lançamentos** (`src/app/features/analysis/launches.page.ts`, `launch-card.ts`, `launch-dialog.ts`) | Selo, monitor, referência, linha do tempo dos marcos, alertas da página, "Monitorar lançamento", "Encerrar observação", `?id=` do aviso. Mock completo e e2e (`e2e/launches.spec.ts`), axe nos dois temas. |
| Ligar com segurança | `.env` | `SENTINEL_ENABLED=1` liga; `SENTINEL_DRY_RUN=1` só registra no log o que acharia (validar as consultas em produção antes de avisar de verdade). Com a Sentinela ligada, o `ic-alerts` antigo fica calado. |

### Guardado para depois

- **§2, itens que faltaram:** conferir no monitor se o **valor padrão** da página é o configurado; botão "Monitorar lançamento" também em Configurações → Por página; parecer de 24 h **escrito pela IA** (hoje é texto por regra).
- **§3 Central de alertas:** sino, `/alertas`, farol na Visão geral, faixa vermelha, som/notificação do navegador. A API já existe (`/sentinel/status`, `/alerts`, `ack`, `silence`); falta a tela.
- **§4 WhatsApp (Evolution API)** com bot de comandos, horário silencioso e escalonamento.
- **§5 IA:** causa provável, parecer do lançamento, resumos, perguntas no bot.
- **§6 Automações:** reenvio automático Utmify/Meta, reconsulta no gateway, checagem diária de configuração.
- **`sentinel_settings`:** limites por projeto e destinatários (hoje os limites são os do §1, iguais para todos).

### Para subir

1. Revisar e subir a branch `feat/sentinela` (a migration roda no deploy; nada muda até ligar).
2. No `.env` do servidor: `SENTINEL_ENABLED=1` e `SENTINEL_DRY_RUN=1`; reiniciar; acompanhar `pm2 logs track-lusa-nest | grep -E "ensaio|Sentinela"` por algumas horas.
3. Sem erros de consulta e com achados que fazem sentido: tirar o `SENTINEL_DRY_RUN` e reiniciar.
4. No painel: `"sentinel": true` em `public/config.json` e publicar.
