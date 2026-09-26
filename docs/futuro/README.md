# Futuro

Planejamento do que vem depois do painel novo. Nada aqui existe ainda; cada documento separa o que é fato (com `caminho:linha`) do que é proposta.

| Documento | Para quê |
|---|---|
| [01 — O que falta no backend](01-backend-pendencias.md) | 81 pendências (B-01 a B-81) para o painel funcionar por inteiro e com segurança: permissões e escopo, segurança, contrato, integrações, registros, Clarity e operação. Termina com a **ordem de deploy em lotes** e as **decisões que dependem de vocês**. |
| [02 — IA: Sentinela de pagamentos e Melhorias contínuas](02-ia-monitoramento-e-melhorias.md) | Duas ideias com desenho completo: um vigia que compara cada projeto com o próprio histórico e avisa quando checkouts param de virar doações (ou um gateway para), e um relatório semanal com até 5 melhorias por projeto, com impacto estimado. Inclui dados sem PII, prompts, esquemas, custo (≈ US$ 33/mês com `claude-opus-5`), tabelas, endpoints, telas e fases. |
| [03 — Sentinela: erros de pagamento, modo lançamento e alertas](03-sentinela-alertas-e-telegram.md) | Plano de produto e entrega do vigia: 12 sinais (checkouts sem pagamento, gateway parado, webhook com erro, envios falhando, página fora do ar…), **modo lançamento de 24 h** para página nova, **central de alertas** no painel e **avisos no Telegram** com bot de comandos. §1–§2 já implementados; a Evolution API (WhatsApp) foi descartada em 26/09/2026 (§4). Fases, tabelas, rotas e decisões. |

**Por onde começar**

1. `01` → "Antes de dar permissão a não-admin" (logo abaixo do índice) e o **Lote 0** da ordem sugerida: dá para fazer hoje, sem código.
2. Subir a correção da Análise → Conversão (branch `fix/restaura-analise-ua`, `b5e8abb`, item B-23).
3. Ligar a coleta diária do Clarity (`CLARITY_SYNC_ENABLED=1`, B-56): sem ela, as duas ideias de IA ficam sem sinal de comportamento.

Levantamento feito em 25/09/2026 sobre o backend `401eaff` e o front `5c39239`; itens de produção que não dá para conferir pelo código estão marcados como "não reconfirmado".
