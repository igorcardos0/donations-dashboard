# Roteiro

| Fase | Conteúdo | Estado |
|---|---|---|
| F0 | Fundação: Node via nvm, Angular 22, Tailwind v4, Spartan, libs, configs `development/real/demo/production`, tema e fontes | ✅ |
| F1 | Backend simulado: dados, engine, handlers, simulador, painel | ✅ (métricas de UA ficam para F6) |
| F2 | Core e shell: API, sessão, guards, permissões, projetos, tempo real, URL, login, menu, topo | ✅ |
| **F3** | **Marco "demo navegável": Visão geral, Doações e lista de Projetos** | ✅ — **parada para validação** |
| F4 | Configurações do projeto (todas as seções, herança visível, por domínio/página) e assistente de novo projeto | próximo |
| F5 | Integrações (Tokens Utmify, Pixels Meta com simulador), Equipe, Notas, Minha conta | |
| F6 | Registros manuais, Atribuição do app, Análise/Oportunidades | |
| F7 | Endurecimento: auditoria de acessibilidade, performance, conexão real via `start:real`, contrato contra o backend real | |

## Critérios de aceite do F3 (verificados)

- [x] Login com `admin@demo.local` cai em `/p/patas-do-sol/visao-geral`; skeleton → indicadores e gráficos.
- [x] Atividade nova aparece sozinha (simulador + checkouts que viram pagos com o tempo).
- [x] Doações: visões, filtros agrupados, chips, URL restaurada no reload, troca de projeto mantendo período e visão, presets de colunas.
- [x] Gaveta abre pelo clique e pelo link; marcar como pago dispara o envio (projeto `daniel`).
- [x] CSV com `;` + BOM.
- [x] Analista só vê Análise e o próprio projeto; rota sem permissão → "Sem acesso".
- [x] Erro injetado mostra "Tentar novamente" e a tela se recupera.
- [x] Tema claro/escuro persistente; celular (390 px) sem rolagem horizontal, lista em cards.
- [x] Bundle de produção sem MSW/faker (144 kB transferidos no carregamento inicial).
- [x] `npm test` (39 testes) e `npm run e2e` (11 testes) passando.

Pendências conhecidas para as próximas fases:
- Lint (angular-eslint) ainda não configurado.
- Auditoria Lighthouse formal de acessibilidade (F7).
- Reordenar colunas arrastando o cabeçalho da tabela (hoje: pelo gerenciador de colunas).
