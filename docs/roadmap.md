# Roteiro

| Fase | Conteúdo | Estado |
|---|---|---|
| F0 | Fundação: Node via nvm, Angular 22, Tailwind v4, Spartan, libs, configs `development/real/demo/production`, tema e fontes | ✅ |
| F1 | Backend simulado: dados, engine, handlers, simulador, painel | ✅ |
| F2 | Core e shell: API, sessão, guards, permissões, projetos, tempo real, URL, login, menu, topo | ✅ |
| **F3** | **Marco "demo navegável": Visão geral, Doações e lista de Projetos** | ✅ — **parada para validação** |
| F4 | Configurações do projeto (todas as seções, herança visível, por domínio/página) e assistente de novo projeto | ✅ |
| F5 | Integrações (Tokens Utmify, Pixels Meta com simulador), Equipe, Notas, Minha conta | ✅ |
| F6 | Registros manuais, Atribuição do app, Análise/Oportunidades | ✅ |
| F7 | Endurecimento: auditoria de acessibilidade, performance, conexão real via `start:real`, contrato contra o backend real | ✅ (a virada depende do backend: docs 01, 03–07) |
| F8 | Comportamento na página (Microsoft Clarity) na Análise, seção Clarity nas Configurações e exportação para IA | ✅ |
| F9 | Sentinela (vigia de pagamentos) e modo lançamento de 24 h — backend na branch `feat/sentinela`, painel em Análise → Lançamentos (docs/futuro/03 §1–§2) | ✅ (subir o backend e ligar) |
| F10 | Interruptor da Sentinela (chave mestra + por projeto) e **Central de alertas**: `/alertas`, sino, farol e faixa de crítico (docs/futuro/03 §3) | ✅ (falta som/notificação do navegador; §4–§6 guardados no doc) |
| F11 | Responsividade revisada em 320–1024 px (e celular deitado) e **app instalável (PWA)**: manifesto, service worker, aviso de versão nova, "Instalar o app" (docs/ux/03) | ✅ |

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

## Critérios de aceite do F4 (verificados)

- [x] `/p/:slug/configuracoes/<seção>`: Geral, Contato e site, Pagamentos, Rastreamento e envios (+ Por domínio, Por página), Módulos, Avançado — seção na URL.
- [x] Salvar por seção (PATCH só com o que mudou), barra "Alterações não salvas" e confirmação ao sair ou trocar de seção.
- [x] Herança visível: campo vazio mostra o valor efetivo e a origem ("Herdado do Projeto", "Herdado de Checkout", "Padrão"), recalculada ao digitar.
- [x] Por página: antes de salvar, lista o que será apagado e as páginas que deixam de enviar.
- [x] Pagamentos: URLs de webhook para copiar, segredo com "Revelar", chaves Pix; termômetro com prévia.
- [x] Sem `abrigos.edit`: somente leitura. Excluir só com `abrigos.delete`, digitando o identificador.
- [x] Assistente Básico → Pagamento → Rastreamento → Revisão; identificador repetido é barrado; termina em Pagamentos com o checklist.
- [x] `npm test` (52 testes) e `npm run e2e` (18 testes) passando; 390 px sem rolagem horizontal.

## Critérios de aceite do F5 (verificados)

- [x] Tokens Utmify: lista com "Usado por" (projeto + cenário), criar/editar em diálogo (token vazio mantém o atual), excluir avisando quem perde o vínculo.
- [x] Pixels Meta: grupos → pixels → condições; "Para onde vai o evento" por grupo; **simulador** com o mesmo algoritmo do CAPI; editar pixel mantém as palavras-chave (contorno do bug do doc backend 07).
- [x] Equipe: busca, inativos, criar (já abre Permissões e projetos), editar, redefinir senha, excluir; matriz de permissões com marcar o grupo inteiro; proteção do último admin.
- [x] Notas: lista + editor (`?nota=`), criar/editar/excluir, somente leitura sem `notas.edit`.
- [x] Minha conta: perfil, troca de senha com gerador e medidor, tema, validade da sessão.

## Critérios de aceite do F6 (verificados)

- [x] Análise (`/p/:slug/analise`): indicadores, **Oportunidades** (recuperável somável, comparação com o melhor par do mesmo sistema, confiança confirmado/provável/pode ser acaso, ação sugerida) e tabelas por navegador, dispositivo, sistema, versão e aparelho; período e campanha na URL; "Recalcular" ignora o cache de 5 min. O mock reproduz o cálculo do backend (`src/mocks/engine/ua-metrics.ts`, com testes).
- [x] Registros manuais: tabela com os campos do projeto, busca e período, totais dos campos de valor, inserir com máscara e a mesma validação do backend, excluir em lote, exportar CSV, gerenciar campos (inclui reordenar).
- [x] Atribuição do app: resumo, filtros (status, plataforma, período, busca), excluir em lote (`app.delete`).
- [x] Módulo desligado mostra o caminho para ligá-lo.
- [x] `npm test` (69 testes) e `npm run e2e` (28 testes) passando; 390 px sem rolagem horizontal.

## Critérios de aceite do F7 (verificados)

- [x] **Acessibilidade:** axe WCAG 2.1 A/AA sem violações em todas as telas, nos dois temas e com os diálogos abertos (`e2e/a11y.spec.ts`); Lighthouse 100. Corrigidos: contraste de `--muted-foreground`, `--destructive` e do texto laranja; rótulo do identificador; links que dependiam só de cor; botão do menu anunciado em inglês ("Toggle Sidebar"); rótulo envolvendo um grupo de botões; card de projeto com clique só de mouse.
- [x] **Lint:** angular-eslint com as regras de acessibilidade de template; `npm run lint` limpo.
- [x] **Desempenho (build de produção, Lighthouse mobile):** 90 — FCP 2,1 s, LCP 3,2 s, CLS 0, TBT 130 ms; 171 kB transferidos no carregamento inicial. Tela de carregamento no `index.html`, `config.json` buscado antes do JS, logo em WebP no tamanho de uso com `NgOptimizedImage` (44 → 10 kB), mock subindo em paralelo com o Angular no demo.
- [x] **Contrato com o backend real** conferido no código (controllers/guards/schemas): permissões de Doações (`registros.view/edit/delete`), `abrigos.secret`, `abrigos.edit` para as configs por domínio/página, formato dos erros (422 com `issues`), subdomínio em `page-domains`, `dispatch` exigindo config do domínio, `includeFacets` padrão ligado, `pageSize` ≤ 200 e limites das listas. Front e mock ajustados; `features.{stats,recordSort,modules}` desligados no `config.json` até o backend ter os recursos.
- [x] **Conexão real:** `npm run contract` (só leitura) para rodar contra o backend com um token. Não foi rodado aqui: não há banco local e o `.env` do backend aponta para dados reais.
- [x] Trocar de projeto com alterações não salvas pergunta antes (registro central `UnsavedChanges`).
- [x] `npm test` (72), `npm run e2e` (32, com a auditoria axe) e `npm run lint` passando.

## Critérios de aceite do F10 (verificados)

- [x] **Interruptor** em Análise → Lançamentos: chave mestra (só admin) e por projeto (`alertas.edit` + escopo), gravado em `sentinel_settings`. Desligar pede confirmação. `SENTINEL_ENABLED=0` no servidor tranca desligado e a tela explica.
- [x] **Central de alertas** (`/alertas`, `alertas.view`): ordem por urgência (crítico → atenção → visto → silenciado → resolvido), filtros de situação, projeto e tipo de problema (situação e projeto na URL e no backend; tipo filtrado no navegador), "Vi" e "Silenciar 1/6/24 h" (`alertas.edit`), atalhos para o lançamento e para Doações.
- [x] **Sino** no topo com o total de abertos (o número entra no rótulo, porque o selo é `aria-hidden`), **farol** por projeto na Visão geral e nos Projetos, **faixa** de crítico no projeto atual (`role="status"`, não `alert`: o estado já estava lá antes de a pessoa chegar).
- [x] Um só polling de 60 s (`SentinelStore`) alimenta sino, faixa e farol — não os 8 s do resto do painel, porque a varredura do servidor roda a cada 5 min. Mexer no interruptor atualiza na hora, sem esperar o tick.
- [x] Sentinela desligada: a Central explica, o sino muda de ícone e rótulo e para de contar, e o farol some.
- [x] Fora da v1, por dependerem do backend: "Abrir investigação" (§5, IA) e "Reenviar envios" (§6).
- [x] `npm test` (96), `npm run lint` e `npm run e2e` (53, com axe nos dois temas em `/alertas` e nos seus filtros) passando.

## Critérios de aceite do F11 (verificados)

- [x] Auditoria automática (Playwright) em 320, 360, 390, 768 e 1024 px e 844×390 (deitado): nenhuma tela rola para o lado. Antes, todas as telas logadas rolavam (42 px em 320 px), porque o topo não encolhia.
- [x] Indicadores: o valor cabe no card em qualquer largura (fonte ajustada ao card); rótulos quebram em vez de "Checkouts i…".
- [x] Equipe e Tokens em cards no celular, com as ações à vista; gaveta da doação e filtros em tela cheia; passos do novo projeto sem sobreposição; tabelas da Análise com a primeira coluna fixa.
- [x] Campos com 16px no celular (sem zoom no iPhone); diálogos e o seletor de período rolam com o celular deitado.
- [x] PWA no build de produção: manifesto sem erros, service worker registrado, instalável pelo Chrome (`Page.getInstallabilityErrors` vazio) e abre offline. API e `config.json` fora do cache.
- [x] `npm test` (99), `npm run lint` e `npm run e2e` (59, com `e2e/responsive.spec.ts` e `e2e/pwa.spec.ts`) passando.

## Critérios de aceite do F8 (verificados)

- [x] Análise vira duas abas com permissões próprias: **Conversão** (`metricas.view`) e **Comportamento na página** (`clarity.view`); `/analise` abre a primeira permitida e os links antigos com filtros continuam funcionando.
- [x] Comportamento: indicadores do Clarity com variação contra a coleta anterior, páginas com mais atrito (ordenação na URL, mínimo de 20 sessões, atenção/alto com ícone + texto), dispositivos, origens, escolha do dia da coleta, "Coletar agora" com confirmação e cota, estados não configurado / sem coletas / coleta vazia.
- [x] **Mapa de calor:** a API do Clarity não entrega; cada página tem "Mapa de calor", que abre os mapas do projeto no Clarity e copia a URL da página.
- [x] "Baixar dados para IA (JSON)": coleta + anterior, arredondada, sem dado pessoal (`clarityDigest`, com testes).
- [x] Configurações → Clarity: ID do projeto, token só de escrita (mostra ••••1234), teto diário, liga/desliga, situação da cota e da última coleta.
- [x] Quem só tem `clarity.view` recebe a lista de projetos por `GET /clarity/projects` e cai direto no Comportamento.
- [x] Mock com 14 dias de coletas (um buraco) em dois projetos, cota por dia UTC e as mesmas validações do backend; rotas conferidas em produção (401 sem sessão, não 404).
- [x] Revisão cética (3 frentes, cada achado verificado): corrigidos rolagem lateral no celular, seletores que não mostravam o valor da URL (também em Conversão, Registros manuais, Por página e Pixels), link da Análise antes do login, foco perdido nos botões, corridas ao trocar de projeto, timeout da coleta, textos enganosos, legenda do atrito e teto padrão (8, como o backend).
- [x] `npm test` (78), `npm run e2e` (40, com axe nos dois temas) e `npm run lint` passando.
- [ ] Ligar `CLARITY_SYNC_ENABLED=1` no servidor para ter coleta diária automática (hoje desligada em produção).

## Backend — recursos visuais (no ar desde `401eaff`)

- [x] `modules` no projeto (coluna `VARCHAR(255) NULL`, migration aditiva `20260925120000_add_funnel_modules`); manuais/app liberados por ele; NULL = legado do "daniel".
- [x] `POST /funnels/:slug/records/stats` (série por hora/dia com zeros, ranking por campanha/gateway/domínio/página).
- [x] `orderBy`/`orderDir` em `/records/query` (sem os campos, SQL idêntico ao de antes).
- [x] `GET /funnels/:slug/records/:leadId` e `GET /utmify-tokens/:id/usage`.
- [x] SQL validado (só leitura) no MariaDB 10.11 de produção; jest: mesmas 5 falhas pré-existentes do `main`, 11 testes novos passando.
- [x] Deploy (`deploy.sh` rodou a migration antes do restart) e flags `stats`, `recordSort`, `modules`, `recordById`, `tokenUsage` ligadas no `config.json`.

Pendências conhecidas para as próximas fases (o levantamento completo do backend e as ideias de IA estão em [docs/futuro](futuro/README.md)):
- Reordenar colunas arrastando o cabeçalho da tabela (hoje: pelo gerenciador de colunas).
- **Para ligar no backend real** (ordem): doc 01 (login com token, logout, CORS com PATCH/PUT/DELETE) → doc 05 (`GET /funnels` com `registros.view`; `notas.*` no lugar do e-mail fixo) → doc 07 (PATCH de pixel, cascata de tokens) → docs 03, 04 e 06 (módulos, stats, orderBy) ligando as flags do `config.json`.
- Demo (`build:demo`): o LCP do login fica em ~5 s no 4G simulado porque espera o mock (MSW + faker); não afeta produção.
- Bugs e lacunas do backend encontrados no F5/F6: ver [doc backend 07](backend/07-integracoes-e-modulos.md).
- `firstNameFallback*` (exceto o liga/desliga) e `transfeeraPixKey`/`wooviPixKey` (chave única) não têm tela: o backend não usa mais.
