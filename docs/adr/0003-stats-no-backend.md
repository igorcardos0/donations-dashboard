# ADR 0003 — Série temporal calculada no backend

**Status:** proposto (endpoint opcional).

**Contexto.** A Visão geral precisa de tendência por hora/dia e ranking de campanhas.

**Decisão.** Novo `POST /funnels/:slug/records/stats` ([doc backend 04](../backend/04-endpoint-stats.md)) com os mesmos filtros de `/records/query`, em vez de calcular no navegador (baixaria até 5.000 linhas) ou fazer N consultas (risco de esgotar o pool de conexões, como em 22/09).

**Consequências.** Sem o endpoint, `features.stats=false` esconde os dois blocos; o resto da tela funciona.
