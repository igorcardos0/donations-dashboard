# Telas

Estado: ✅ pronta nesta fase (demo navegável) · 🧭 desenhada, implementação nas fases seguintes.

## ✅ Entrar
E-mail, senha com mostrar/ocultar, "Permanecer conectado por 30 dias". Erros claros ("E-mail ou senha incorretos", "Não foi possível conectar ao servidor"). No ambiente demo, lista os usuários de teste.

## ✅ Visão geral
- **Indicadores:** Checkouts iniciados, Doações pagas, Arrecadado (com ≈R$ para projetos em USD e "com registros manuais" quando houver o módulo), Conversão do checkout e Ticket médio. Cada um com variação vs período anterior equivalente ("vs ontem no mesmo horário").
- **Tendência** por hora (Hoje/Ontem) ou por dia, com alternância Quantidade/Valor e "Ver tabela".
- **Últimas doações** ao vivo (clique abre a gaveta em Doações).
- **Composição das doações pagas** (pelo checkout, Pix direto, recorrente) em valor ou quantidade, mais a taxa coberta.
- **Onde o Pix parou:** quem gerou o Pix e não pagou, por etapa. Dado que o backend já calculava e o painel antigo ignorava.
- **Campanhas que mais arrecadaram:** clique filtra Doações pela campanha.

## ✅ Doações
- **Visões** em abas: Todos · Pagos · Pendentes · Pix direto · Recorrentes. Projetos com o módulo de campanha: Campanha · Campanha recorrente · Automáticos · Todos · Pagos, mais os atalhos Manuais e App.
- **Barra:** busca, período, **Filtros (n)** (painel lateral agrupado em Doação, Origem e Pagamento), **Colunas** (presets Essencial/Marketing/Técnico, mostrar/ocultar, reordenar arrastando ou com as setas, largura arrastando o cabeçalho) e atualizar.
- **Chips** dos filtros ativos e da visão.
- **Resumo** do filtro: registros, pagos, arrecadado.
- **Tabela:** ~8 colunas, seleção com Shift para intervalo, linhas novas piscam uma vez. No celular vira lista de cards.
- **Conferência manual** (módulo): "Marcar pago" (salva e já envia), "Enviar" e edição inline de valor/telefone, travada depois do envio.
- **Ações em lote:** exportar selecionados e excluir (com confirmação).
- **Exportar:** filtro atual (colunas visíveis ou todas, em páginas de 200, com progresso e Cancelar) ou tudo do projeto (até 5.000). CSV com `;` e BOM para o Excel pt-BR.
- **Gaveta do registro** (`?lead=`): jornada do doador em linha do tempo, doador, pagamento, atribuição (UTMs, página, fbclid…), técnico e integrações (Utmify/Meta com "Enviar pendentes").

## ✅ Projetos
Cards com status, "Hoje" (arrecadado e doações), meio de pagamento, região e tipo, envios ativos e módulos. Busca e "Mostrar inativos".

## 🧭 Configurações do projeto (F4)
Seções com salvar por seção e aviso de alterações não salvas: Geral · Contato e site (BR/US/ES + termômetro com prévia) · Pagamentos (gateway em cards, URLs de webhook para copiar, segredo com "revelar", chaves Pix) · Rastreamento e envios (padrão do projeto → cards por cenário → por domínio → **por página**, com o selo "herdado de…" mostrando de onde vem cada valor; ao salvar por página, mostra o que será apagado) · Módulos · Avançado (excluir digitando o identificador).

## 🧭 Novo projeto (F4)
Assistente: Básico → Pagamento → Rastreamento → Revisão; termina em Pagamentos com o checklist das URLs de webhook.

## 🧭 Análise (F6)
Conversão por navegador/sistema/dispositivo/app; **Oportunidades** com confiança (confirmado/provável/pode ser acaso) e "Recuperável estimado".

## 🧭 Integrações, Equipe, Notas, Minha conta (F5)
Tokens Utmify com "Usado por"; Pixels Meta com **simulador de roteamento** ("digite um utm_campaign → qual pixel recebe"); Equipe com matriz de permissões e acesso por projeto; Notas por permissão; Minha conta com troca de senha (gerador e medidor).
