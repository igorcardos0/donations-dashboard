# Backend simulado (MSW)

O painel roda sem backend: o [MSW](https://mswjs.io) intercepta as chamadas a `/api/*` **dentro do navegador** (service worker) e responde com os **mesmos contratos** do `webhooks-nest-back`. As requisições aparecem normalmente na aba Rede do DevTools.

Só existe nos builds `development` (`npm start`) e `demo` (`npm run build:demo`). Em `real` e `production`, `mock-bootstrap.ts` é trocado por `mock-bootstrap.noop.ts` e nada do mock entra no bundle.

## Usuários demo

Senha de todos: **`Demo@2026`**.

| E-mail | Perfil | O que vê |
|---|---|---|
| `admin@demo.local` | Administrador | Tudo |
| `operador@demo.local` | Operador | Projetos Patas do Sol e Daniel; Visão geral, Doações, registros manuais e app |
| `analista@demo.local` | Analista | Só Análise, só Lar dos Bigodes |
| `notas@demo.local` | Notas | Só Notas |

## Projetos fictícios

| Projeto | Slug | Cenário |
|---|---|---|
| Abrigo Patas do Sol | `patas-do-sol` | Completo, Brasil, InfoPago; ~900 checkouts/dia; 2 domínios; Pix direto e recorrência |
| Lar dos Bigodes | `lar-dos-bigodes` | Completo, Brasil, Woovi; identificação pelo nome ligada |
| Campanha Daniel | `daniel` | Só armazenar; **todos os módulos** (visões de campanha, conferência manual, registros manuais, app) |
| Kind Paws Rescue | `kind-paws` | EUA, GiveWP, **USD** (≈R$ 5,42), Utmify em **GMT-7** |
| Santuário Recanto Verde | `recanto-verde` | Iugu, **inativo**, sem registros nos últimos 20 dias |

## Como os dados são gerados

- **Histórico determinístico:** cada dia de cada projeto é gerado com uma semente fixa (`slug|dia`). Recarregar a página mostra os mesmos registros.
- **"Hoje" cresce sozinho:** os registros do dia têm horário. Só aparecem os que já passaram do relógio, e um checkout vira **pago** quando o relógio passa do `paidAt` dele. Os envios para Utmify/Meta aparecem alguns segundos depois.
- **Simulador ao vivo:** a cada ~20 s cria um checkout novo (30% viram pagos em até 3 min), além de Pix diretos e parcelas. É o que faz o "Ao vivo" e o feed de doações se mexerem.
- **Distribuições:** picos às 12h e às 20–22h; conversão de 18–28% com variação por navegador (o in-app do Facebook no Android e o Chrome em Android 11 convertem menos — é o que a Análise aponta); ~10% Pix direto; ~4% recorrência; ~40% cobrem a taxa de R$ 4,99; 3% de envios falhos.
- **Edições persistem:** marcar como pago, editar valor/telefone, excluir e configurações ficam em `localStorage['sosmock:v1']`.

## Painel "Simulador" (canto inferior esquerdo)

| Controle | Para quê |
|---|---|
| Doações ao vivo + velocidade | Liga/desliga o simulador (lento 45 s, normal 20 s, rápido 5 s) |
| Pico de doações | 20 doações pagas em 30 s no projeto atual (testar "N novos registros" e o feed) |
| Latência | 0 / 150–400 ms / 1–2 s / 3 s (ver skeletons e barras de carregamento) |
| Erros simulados | 5%, 20% ou 100% de HTTP 500 (ver "Tentar novamente" e a recuperação automática) |
| Falha na Utmify | "Enviar" devolve falha para a Utmify |
| Expirar sessão | Invalida o token no "servidor"; a próxima chamada volta para o login |
| Resetar dados | Apaga tudo o que foi alterado e recarrega |

## Tempo congelado (testes)

`localStorage.setItem('mock:fixedNow', '2026-09-23T17:30:00Z')` congela o relógio do mock. Útil para screenshots e testes que precisam de números idênticos.

## Estrutura

```
src/mocks/
  start.ts            liga o MSW, o simulador e a DevToolbar
  http.ts             envelope, erros, auth Bearer, permissões, escopo, latência/erros
  db/                 estado em memória + persistência, relógio, token (mesmo formato do backend)
  seed/               projetos, usuários, tokens, pixels, notas
  generator/          perfis por projeto, catálogos (navegadores, horários) e gerador de registros
  engine/records.ts   filtros, facetas, resumo, composição, "onde o Pix parou", série temporal
  engine/ua-metrics.ts conversão por navegador/dispositivo e oportunidades (porta do backend)
  handlers/           rotas (auth, users, funnels, records, manuais, app, tokens, pixels, notas)
  simulator.ts        doações ao vivo
  devtools/           painel "Simulador"
```

## Adicionar um endpoint

1. Tipos em `src/app/core/models`.
2. Handler em `src/mocks/handlers/*.ts` com `route(método, caminho, { perm, scope }, handler)`.
3. Serviço em `src/app/core/api-services`.
4. Documentar em `docs/backend/02-ligacao-ao-backend.md` (e num doc próprio se for novo no backend).
