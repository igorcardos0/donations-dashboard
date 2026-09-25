# Permissões assumidas pelo mock

O mock aplica permissões e escopo (`funnelIds`) como o backend deve aplicar. Onde o painel Next não deixava explícito, as regras abaixo são **suposições**. Confirme com o backend ([doc 05](../backend/05-permissoes-e-escopo.md)).

| Rota | Mock exige | Base |
|---|---|---|
| `GET /users/me` | logado | Next |
| `GET /funnels` | `abrigos.view` **ou** `registros.view` | proposta do doc 05 (hoje: só `abrigos.view`) |
| `GET /metrics/funnels` | `metricas.view` | Next |
| `GET /funnels/:slug` | `abrigos.view` ou `registros.view` | suposição |
| `GET /funnels/:id/secret` | `abrigos.edit` | suposição |
| `POST/PATCH/DELETE /funnels` | `abrigos.create/edit/delete` | Next |
| `/funnels/:slug/records/*` (query, facets, stats, mark-payment, update-fields, dispatch, delete) | `abrigos.view` ou `registros.view` | suposição |
| domain/slug configs (GET / PUT) | `abrigos.view` / `abrigos.edit` | suposição |
| `/funnels/:slug/manual-records*` | `manual.view/create/delete/fields` | Next |
| `/funnels/:slug/app-redirects` | `app.view` | Next |
| `/utmify-tokens` (GET) | `tokens.view` ou `abrigos.view` | suposição (o formulário de projeto lista tokens) |
| `/fb-pixel-routes` (GET) | `pixels.view` ou `abrigos.view` | suposição (idem) |
| `/users*` | `usuarios.*`; permissões/projetos só admin | Next |
| `/panel-notes*` | `notas.view` / `notas.edit` | proposta do doc 05 |

Em todas as rotas com projeto, o usuário não admin precisa ter o projeto em `funnelIds` (senão 403).
