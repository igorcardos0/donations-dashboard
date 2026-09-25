# Painel SOS — novo front (Angular + Tailwind)

Redesign do painel de doações da Lusa Brasil / SOS Animal Help (antes `webhooks-next-front`).
Angular 22 · Tailwind v4 · Spartan UI · TanStack Table · ECharts · **backend simulado no navegador (MSW)**.

## Rodar

Requer **Node ≥ 22.22.3** (o Angular 22 exige; o Node do sistema, 22.22.1, não serve).

```bash
# uma vez: nvm (sem sudo) + Node 22
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.8/install.sh | bash
nvm install 22

cd webhooks-angular-front
nvm use           # lê o .nvmrc
npm install
npm start         # http://localhost:4200 com o backend simulado
```

Entre com **`admin@demo.local` / `Demo@2026`**. Outros perfis: `operador@`, `analista@` e `notas@demo.local` (mesma senha).

O botão **Simulador** (canto inferior esquerdo) controla as doações ao vivo, a latência, erros simulados, expiração de sessão e o reset dos dados. Detalhes em [docs/mock](docs/mock/README.md).

## Scripts

| Comando | O que faz |
|---|---|
| `npm start` | Desenvolvimento com o backend simulado |
| `npm run start:real` | Desenvolvimento **sem** mock, com proxy `/api → localhost:3000` (backend NestJS) |
| `npm run build` | Produção (sem mock) |
| `npm run build:demo` | Build estático com o mock, para apresentar sem backend |
| `npm test` | Testes unitários (Vitest): regras de negócio e engine do mock |
| `npm run e2e` | Testes ponta a ponta (Playwright) contra o mock |

## Ligar ao backend real

1. Backend: aplicar o [doc 01 — autenticação](docs/backend/01-mudancas-auth.md) (o login passa a devolver o token).
2. Front: [doc 02 — ligação ao backend](docs/backend/02-ligacao-ao-backend.md) (`config.json`, proxy, deploy, mapa de endpoints).
3. Opcionais: [03 módulos por projeto](docs/backend/03-modulos-por-projeto.md) · [04 endpoint de estatísticas](docs/backend/04-endpoint-stats.md) · [05 permissões](docs/backend/05-permissoes-e-escopo.md) · [06 melhorias em registros](docs/backend/06-melhorias-registros.md).

## O que já está pronto (marco "demo navegável")

- Login, sessão, permissões e escopo por projeto; menu por permissão.
- Shell: menu lateral recolhível, seletor de projeto, indicador "Ao vivo", tema claro/escuro, paleta de comandos (Ctrl+K) com busca de doador.
- **Visão geral:** indicadores com comparação, tendência, últimas doações ao vivo, composição, "onde o Pix parou", top campanhas.
- **Doações:** visões, busca, filtros agrupados com chips, colunas por preset, gaveta do registro, marcar pago + envio, edição inline, envio pendente, exclusão em lote, exportação CSV, "N novos registros", celular em cards.
- **Projetos:** lista com status e arrecadado de hoje.
- As demais telas (Configurações, Análise, Integrações, Equipe, Notas, Minha conta) já estão na navegação, descrevendo o que vai existir. Ver o [roteiro](docs/roadmap.md).

## Documentação

- [UX](docs/ux): arquitetura de informação, glossário, design system, telas e regras de negócio portadas.
- [Backend](docs/backend): o que mudar no NestJS e como ligar.
- [Mock](docs/mock): como funciona o backend simulado e as permissões supostas.
- [Decisões (ADR)](docs/adr).

## Estrutura

```
src/app/
  core/       config, cliente HTTP, sessão/guards, permissões, projetos, tempo real, tema, modelos (tipos da API)
  domain/     regras de negócio em TS puro (períodos, KPIs, filtros, CSV...) + testes
  layout/     shell: menu, topo, seletor de projeto, paleta de comandos
  shared/ui/  componentes compartilhados (KPI, seletor de período, multi-select, estados...)
  features/   telas (auth, overview, records, projects, system)
src/mocks/    backend simulado (MSW): dados, engine, handlers, simulador, painel
libs/ui/      componentes Spartan (código nosso, editável)
docs/         documentação
e2e/          testes Playwright
```
