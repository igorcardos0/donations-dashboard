# Glossário (interface 100% em pt-BR)

| Antes (painel antigo / código) | Agora (interface) | Observação |
|---|---|---|
| Abrigo, funil, funnel | **Projeto** | Rotas `/p/:slug`; no código e no backend continua `funnel`. |
| IC, initiate_checkout | **Checkout iniciado**; não pago = **Pendente** | |
| Paid | **Doação paga** / **Pago** | |
| "ICs" (card) | **Checkouts iniciados** = pendentes + pagos pelo checkout | |
| Conversão | **Conversão do checkout** | pagos pelo checkout ÷ checkouts iniciados |
| Origem do match | **Como identificamos o pagamento** | Pelo checkout · Pelo nome (estimado) · Pix direto · Não registrado |
| Gateway | **Meio de pagamento** | Rótulo amigável; o valor cru fica no tooltip e na coluna técnica |
| CAPI | **Meta (API de Conversões)** | |
| Chave de pixels / funil do pixel | **Grupo de pixels** | |
| feeCovered | **Taxa coberta** (pelo doador) | R$ 4,99 |
| Slug (página) | **Página** | |
| utm_campaign | **Campanha** | Agrupada pelo rótulo "SIGLA nn" |
| funnelEvents | **Jornada do doador** | |
| showcase | **Termômetro de arrecadação** | |
| Fuso do dashboard Utmify | **Dia no fuso da Utmify** | Opção do seletor de período |
| Enviar | **Enviar pendentes** | Só envia o que ainda não foi |
| Pagou | **Marcar como pago** | Já dispara o envio |
| Lembretes | **Notas** | |
| Logout | **Sair** | |
| Clarity / behavior | **Comportamento na página** | Aba da Análise com os dados do Microsoft Clarity |
| Rage clicks | **Cliques de raiva** | % das sessões com vários cliques rápidos no mesmo lugar |
| Dead clicks | **Cliques mortos** | % das sessões com clique em algo que não reage |
| Quickbacks | **Voltas rápidas** | Abriu a página e voltou logo em seguida |
| Script errors | **Erros de JavaScript** | Na tabela de páginas, "Erros" soma erros de script e cliques em erro |
| Excessive scroll | **Rolagem excessiva** | |
| Engagement time (active) | **Tempo ativo** | Tempo interagindo (sem aba parada) |
| Snapshot | **Coleta** | Uma leitura de 24 h guardada no servidor |
| Heatmap | **Mapa de calor** | Só no site do Clarity |
| Sentinel | **Sentinela** | O vigia de pagamentos (compara cada projeto com ele mesmo) |
| Launch watch | **Lançamento em observação** | Página nova vigiada por 24 h |
| Milestone | **Marco** | 15 min, 1 h, 6 h e 24 h, cada um com parecer |
| Alert center | **Central de alertas** | A aba Alertas de `/alertas` |
| Watch settings | **O que vigiar** | A aba `/alertas/vigiar`: o que cada projeto vigia e para onde vai |
| Channel: off / panel / telegram | **Desligado** / **Painel** / **Telegram** | Desligado = não é avaliado; Painel = aparece em Alertas, sem mensagem; Telegram = Alertas + mensagem no grupo. No resumo: "só no painel" |
| Quiet hours | **Horário silencioso** | Só crítico vai para o Telegram nesse horário |
| Active campaign | **Campanha no ar** | Checkouts com utm_campaign nas últimas 3 h; sem isso o projeto fica "Pausado: sem campanha no ar" |
| Closed (not resolved) | **Encerrado** | Fechado sem ter normalizado (tipo desligado, projeto fora, sem campanha, observação encerrada). Nunca "Resolvido" |
| Acknowledge | **Vi** (botão) / **Visto** (estado) | Nunca "reconhecer": ninguém fala assim |
| Silence / mute | **Silenciar** | 1, 6 ou 24 h; some do aviso, fica na Central |
| Beacon / status light | **Farol** | Verde, laranja ou vermelho por projeto |
| Synthetic check | **Monitor da página** | O painel abre a página a cada 2 min e confere se está no ar |
