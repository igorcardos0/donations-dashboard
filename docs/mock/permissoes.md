# Permissões assumidas pelo mock

O mock aplica permissões e escopo (`funnelIds`) como o backend deve aplicar. Onde o painel Next não deixava explícito, as regras abaixo são **suposições**. Confirme com o backend ([doc 05](../backend/05-permissoes-e-escopo.md)).

| Rota | Mock exige | Base |
|---|---|---|
| `GET /users/me` | logado | backend |
| `GET /funnels` | `abrigos.view` **ou** `registros.view` | proposta do doc 05 (backend hoje: só `abrigos.view`) |
| `GET /metrics/funnels` | `metricas.view` ou `metricas.campanhas` | backend |
| `GET /funnels/:slug` | `abrigos.view` | backend |
| `GET /funnels/:id/secret` | `abrigos.secret` | backend |
| `POST/PATCH/DELETE /funnels` | `abrigos.create/edit/delete` | backend |
| `/funnels/:slug/records/{query,facets}`, `GET records` | `registros.view` | backend |
| `/records/{mark-payment,update-fields,dispatch}` | `registros.edit` | backend |
| `/records/delete` | `registros.delete` | backend |
| domain/slug configs, page-domains, page-slugs, campaign-domains (GET e PUT) | `abrigos.edit` | backend |
| `/funnels/:slug/manual-records*` | `manual.view/create/delete/fields` | backend |
| `/funnels/:slug/app-redirects` | `app.view`; excluir: `app.delete` | backend |
| `/funnels/:slug/metrics/user-agent` | `metricas.view` | backend |
| `/utmify-tokens` | `tokens.*` | backend |
| `/fb-pixel-routes` | `pixels.*` (condições: `pixels.create`; token: `pixels.edit`) | backend |
| `/users*` | `usuarios.*`; permissões/projetos só admin; catálogo para qualquer logado; último admin protegido | backend |
| `/panel-notes*` | `notas.view` / `notas.edit` | proposta do doc 05 (backend hoje: e-mail fixo) |

Erros no formato do backend: `{ok:false, error, message}` e, nos 422 de validação, `{ok:false, error:"VALIDATION", issues:[...]}`.

Em todas as rotas com projeto, o usuário não admin precisa ter o projeto em `funnelIds` (senão 403).
