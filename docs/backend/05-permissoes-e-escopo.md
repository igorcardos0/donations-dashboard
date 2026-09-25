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

## 3. Confirmar as permissões dos endpoints de registros

O Next não deixa explícito o que o backend exige em `/funnels/:slug/records/*`. O mock supõe `abrigos.view` **ou** `registros.view`, mais o escopo do projeto. Confirmar e, se for diferente, ajustar `docs/mock/permissoes.md` e o mock (`src/mocks/handlers/records.ts`).

## 4. Excluir registros (decisão)

`POST /records/delete` apaga também os payloads de webhook e hoje não tem gate específico na UI. Decidir se passa a exigir `abrigos.delete` (sugestão) ou uma nova `registros.delete`. O novo painel já pede confirmação e, acima de 20 registros, exige digitar o identificador do projeto.

## 5. Escopo `funnelIds`

Já existe. Lista vazia = não vê projeto algum (admin ignora). O front assume isso em todas as telas e no seletor.
