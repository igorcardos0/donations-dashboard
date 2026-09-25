# 05 — Permissões e escopo por projeto

**Para:** backend. **Prioridade:** alta para o item 1 (senão usuários só com `registros.view` ficam sem lista de projetos).

## 1. `GET /funnels` para quem tem `registros.view`

Hoje `GET /funnels` exige `abrigos.view` (cadastro de projetos). O novo painel usa essa lista para o **seletor de projeto** de todas as telas. Quem só opera doações (`registros.view`) precisa dela.

**Proposta:** aceitar `abrigos.view` **ou** `registros.view`, sempre respeitando o escopo `funnelIds`. Se não quiser expor todos os campos para quem não tem `abrigos.view`, devolva só `{ id, slug, name, isActive, donationRegionUs, utmifyDashboardTimezone, kind, modules }`, que é o mínimo que o front usa fora das Configurações.

Sem nenhuma das duas permissões, o front já cai para `GET /metrics/funnels` (quem só tem `metricas.view`).

## 2. Notas: permissão no lugar do e-mail fixo

"Lembretes" hoje é liberado para um e-mail fixo em dois lugares do Next (`panel-sidebar.tsx:16` e `lembretes/page.tsx:10`). Proposta:

- Adicionar ao catálogo (`GET /users/permissions-catalog`) o grupo **Notas** com `notas.view` e `notas.edit`.
- `/panel-notes` GET exige `notas.view`; POST/PATCH/DELETE exigem `notas.edit`.
- Migração: dar as duas permissões ao usuário do e-mail que tem acesso hoje.

## 3. Permissões dos endpoints de registros — ✅ conferido (set/2026)

O backend exige `registros.view` para ler (query, facets, GET records), `registros.edit` para marcar pago, editar e enviar, e `registros.delete` para excluir — mais o escopo do projeto. O front e o mock já seguem isso (`abrigos.view` sozinho não abre Doações).

## 4. Excluir registros — ✅ respondido

`POST /records/delete` exige `registros.delete`. O botão "Excluir" em lote só aparece com essa permissão; o painel pede confirmação e, acima de 20 registros, exige digitar o identificador do projeto.

## 6. Seletores de token e pixel nas Configurações (decisão pendente)

`GET /utmify-tokens` e `GET /fb-pixel-routes` exigem `tokens.view` / `pixels.view`. Quem edita projetos (`abrigos.edit`) sem essas permissões vê os seletores vazios (o valor salvo continua, aparece como "token #id"). Opções: aceitar também `abrigos.edit` nas listagens (sugestão, só leitura dos apelidos/previews) ou dar `tokens.view`/`pixels.view` a quem configura projetos.

## 5. Escopo `funnelIds`

Já existe. Lista vazia = não vê projeto algum (admin ignora). O front assume isso em todas as telas e no seletor.
