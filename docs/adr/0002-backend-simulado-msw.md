# ADR 0002 — Backend simulado com MSW e dados determinísticos

**Status:** aceito.

**Contexto.** Era preciso ver e testar o novo layout sem backend, com dados realistas e "ao vivo".

**Decisão.** MSW no navegador implementando os **mesmos contratos** da API, gerador por dia com semente fixa (recarregar mostra o mesmo histórico), registros de hoje que "acontecem" conforme o relógio avança, simulador ao vivo e um painel para latência, erros e sessão. Excluído do bundle de produção por `fileReplacements`.

**Consequências.** O front não tem `if (mock)` no código de negócio. As regras do engine do mock (facetas, sintéticos, dropoff) servem de especificação executável para o backend (docs 04 e 05).
