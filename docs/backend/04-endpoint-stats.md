# 04 — Novo endpoint `POST /funnels/:slug/records/stats` (opcional)

**Para:** backend. **Prioridade:** média. Alimenta o gráfico **Tendência** e o ranking **Campanhas que mais arrecadaram** da Visão geral. Com `features.stats=false` no `config.json`, esses dois blocos somem e o resto funciona.

## Por que um endpoint novo

- Calcular no navegador exigiria baixar todas as linhas do período. O teto atual é 5.000, e ainda passaria pelo túnel.
- Fazer N consultas (uma por hora/dia) repetiria o problema de pool de conexões de 22/09 (comentário em `records-table.tsx:1305` do Next).
- No banco é um `GROUP BY` sobre o **mesmo WHERE** que o query builder de `/records/query` já monta. O custo é parecido com o do `summary`.

## Requisição

O corpo aceita **os mesmos filtros** de `/records/query` (sem `page/pageSize`), mais:

| Campo | Tipo | Descrição |
|---|---|---|
| `bucket` | `'hour' \| 'day'` | Granularidade da série. O front usa `hour` para um único dia e `day` para os demais períodos. |
| `groupBy` | `'campaign' \| 'gateway' \| 'domain' \| 'slug' \| null` | Opcional. O front usa `campaign` (valor cru de `utm_campaign`) e agrupa por rótulo do lado dele. |
| `limit` | number | Opcional; limita `groups`. **Não** limitar quando `groupBy='campaign'`: o front soma anúncios da mesma campanha. |

```json
{ "dataFrom": "2026-09-23", "dataTo": "2026-09-23", "bucket": "hour", "groupBy": "campaign" }
```

## Resposta

```json
{
  "ok": true,
  "bucket": "hour",
  "currency": "BRL",
  "series": [
    { "t": "2026-09-23 00:00:00", "icCount": 12, "paidCount": 4, "paidFunnelCount": 3, "paidValue": 210.0 },
    { "t": "2026-09-23 01:00:00", "icCount": 7,  "paidCount": 1, "paidFunnelCount": 1, "paidValue": 50.0 }
  ],
  "groups": [
    { "key": "RESGATE LUNA CBO 12 | AD 03 | quente", "icCount": 80, "paidCount": 30, "paidFunnelCount": 28, "paidValue": 1830.5 },
    { "key": null, "icCount": 3, "paidCount": 12, "paidFunnelCount": 0, "paidValue": 640.0 }
  ]
}
```

- **Agrupar por `data`**, a mesma coluna dos KPIs e da janela da Utmify. `t` é a hora de parede de SP no início do bucket: `YYYY-MM-DD HH:00:00` para hora e `YYYY-MM-DD` para dia.
- `icCount` = `event='initiate_checkout'`; `paidCount` = `event='paid'`; `paidFunnelCount` = pagos **não sintéticos**, com a mesma regra do `summary.paidFunnelCount` (exclui `direct_…`, parcelas e renovações); `paidValue` na moeda do projeto.
- **Buckets vazios devem vir com zeros**, de `dataFrom` até `min(dataTo, agora)`. Sem isso o gráfico "pula" horas.

## SQL de referência

```sql
-- PostgreSQL
SELECT date_trunc('hour', data) AS t,
       COUNT(*) FILTER (WHERE event = 'initiate_checkout')                 AS ic_count,
       COUNT(*) FILTER (WHERE event = 'paid')                              AS paid_count,
       COUNT(*) FILTER (WHERE event = 'paid' AND NOT <sintetico>)          AS paid_funnel_count,
       COALESCE(SUM(amount) FILTER (WHERE event = 'paid'), 0)              AS paid_value
  FROM ic_<slug>
 WHERE <mesmo WHERE do /records/query>
 GROUP BY 1 ORDER BY 1;

-- MySQL: DATE_FORMAT(data, '%Y-%m-%d %H:00:00') e SUM(CASE WHEN ... END)
```

Complete os buckets vazios no código (ou com `generate_series` no PostgreSQL).

## Referência executável

A implementação do mock está em `src/mocks/engine/records.ts → stats()`, com o preenchimento de buckets e a regra de sintéticos.
