# Regras de negócio portadas do painel Next

Tudo em `src/app/domain/` (TypeScript puro, com testes em `*.spec.ts`).

| Regra | Onde estava | Onde está | Resumo |
|---|---|---|---|
| Conversão do checkout | `records-table.tsx:2119` | `kpis.ts → checkoutConversion` | `paidFunnelCount / (icCount + paidFunnelCount)`. Exclui Pix direto, parcelas e renovações (lead_id sintético). |
| Ticket médio | `:2233` | `kpis.ts → averageTicket` | `(paidValue − feeValueCents/100) / paidCount` |
| Composição | `:2165` | `kpis.ts → composition` | Pix direto, recorrente e o restante (nunca negativo) |
| Taxa coberta | `:2177` | `feeCoveredShare` | `feeCoveredCount / paidTotal`; valor = soma das taxas de R$ 4,99 |
| Rótulo de campanha | `:547` | `campaign-label.ts` | Corta no padrão "SIGLA nn"; seleção por rótulo manda todos os valores crus |
| Memória da campanha | `:911` | `records.store.ts` | Se os outros filtros zerarem o rótulo, continua aplicando o último conjunto conhecido |
| Faceta mantém o selecionado | `:565 withSelected` | `multi-select.ts` | O valor escolhido nunca some da lista |
| Janela do dashboard Utmify | `:105-132` | `periods.ts → dashboardWindow` | GMT-7, 16/07 → `2026-07-16 04:00:00` a `2026-07-17 03:59:59` |
| Períodos | `:74` | `periods.ts → periodRange` | **Agora no fuso de SP** (o Next usava o relógio do navegador) |
| Hora de parede | `:514` | `dates.ts → formatWall` | `data/paidAt/updatedAt/*SentAt` exibidos sem conversão (timeZone UTC); `funnelEvents[].ts` convertido para America/Sao_Paulo |
| Valor digitado | `:198` | `amount.ts → parseAmount` | "1.234,56" e "30.00" |
| Máscara de telefone | `:185` | `phone.ts → maskPhone` | (XX) XXXX-XXXX / (XX) XXXXX-XXXX |
| Pago confirmado / enviado | `:175-183` | `record-rules.ts` | Confirmado = paid com valor > 0. Enviado = Utmify ou CAPI com data → valor e telefone travados |
| Marcar pago + enviar | `:1523-1573` | `records-actions.ts` | Salva, dispara o envio; se o envio falhar, avisa sem desfazer o pagamento |
| Visões do projeto "daniel" | `shelter-records.tsx` | `records-filters.ts → VIEW_DEFS` | Campanha = `hasPageUrl`; Recorrente = + `gatewayIn:[infopago_pix_recurring]`; Automáticos = sem page_url e sem redirect |
| Tick do tempo real | `:1299-1320` | `live-query.ts` | 8 s, só com aba visível, pula enquanto carrega; voltar à aba busca na hora |
| Total com manuais | `:1262` | `overview.page.ts → sumManual` | Soma dos campos numéricos dos manuais no período |
| CSV | `lib/csv.ts` | `csv.ts` | `;` + BOM + CRLF; números em pt-BR sem milhar |
| Senha | `lib/password.ts` | `password-rules.ts` | Mínimo 6, minúscula, maiúscula, número e símbolo |
| Redirect seguro pós-login | `session.ts:124` | `core/auth/safe-redirect.ts` | Só caminhos internos |
| Módulos | `MANUAL_FUNNEL_SLUG` | `project-modules.ts` | Por projeto; fallback para "daniel" (doc backend 03) |
