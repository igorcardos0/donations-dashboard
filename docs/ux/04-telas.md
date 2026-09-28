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
- **Farol da Sentinela** no cabeçalho (`alertas.view`, com `features.sentinel`): "Sem alertas" / "N alertas", em verde, laranja ou vermelho, levando à Central já filtrada. Some com a Sentinela desligada.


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
Cards com status, **farol da Sentinela**, "Hoje" (arrecadado e doações), meio de pagamento, região e tipo, envios ativos e módulos. Busca e "Mostrar inativos".

## ✅ Alertas (Central, Lançamentos e O que vigiar)
`/alertas` (`alertas.view`, com `features.sentinel`). Tudo o que é alerta e monitoramento fica aqui, em três abas: **Alertas** (`/alertas`), **Lançamentos** (`/alertas/lancamentos`) e **O que vigiar** (`/alertas/vigiar`). O filtro de projeto (`?projeto=`) vai junto de uma aba para a outra.

### Alertas (a Central)
Tudo o que a Sentinela abriu, em um lugar.

- **Ordem por urgência:** crítico → atenção → visto → silenciado → resolvido; empate pelo mais recente. Quem precisa de ação nunca fica abaixo do que já foi tratado.
- **Filtros:** situação (Abertos / Resolvidos / Todos) e projeto vão para a URL (`?situacao=`, `?projeto=`) e para o backend; tipo de problema (`?sinal=`) é filtrado no navegador, porque a rota não recebe `signal`.
- **Encerrado:** alerta fechado sem ter normalizado aparece como "Encerrado", com o motivo (tipo de alerta desligado, projeto tirado da vigilância, sem campanha no ar, observação encerrada) — nunca como "Resolvido".
- **Cada alerta:** selo do estado, tipo do problema, recorte ("Gateway woovi", "Envio para a Utmify", "Página doe.site.org/natal"), o projeto (quando a lista é de todos), o título com os números e os detalhes, e desde quando está aberto.
- **Ações** (`alertas.edit`): **Vi** (para de escalar) e **Silenciar** 1, 6 ou 24 h. Atalhos: **Ver o lançamento** (alerta de página em observação) e **Ver doações**.
- **Sino** no topo com o total de abertos, **faixa** de crítico no projeto atual e **farol** por projeto vêm do mesmo polling de 60 s.
- Sentinela desligada: a Central diz que a lista não cresce e aponta O que vigiar; o sino troca de ícone e para de contar.
- Fora da v1: "Abrir investigação" (IA) e "Reenviar envios" — dependem do backend (docs/futuro/03 §5 e §6).

### Lançamentos
Páginas em observação por 24 h e as encerradas, de todos os projetos ou do filtrado (`?projeto=`; sem filtro, cada cartão diz o projeto). Cada cartão tem o selo ("Em observação · 16 h restantes", "Saudável", "Precisa de atenção", "Observação encerrada"), o resultado do monitor da página (no ar, tempo, problemas), a referência (primeiras 24 h das páginas irmãs) e a linha do tempo dos marcos 15 min · 1 h · 6 h · 24 h (feito com parecer, próximo, pendente ou não chegou), mais os alertas da página. "Monitorar lançamento" (diálogo com a URL https; sem filtro, pede também o projeto) e "Encerrar observação" pedem `alertas.edit`. `?id=` (link do aviso) destaca e rola até o lançamento; relê a cada minuto enquanto houver observação. O endereço antigo `/p/:slug/analise/lancamentos?id=` (avisos já enviados) redireciona para cá.

### O que vigiar
- **Sentinela (chave mestra, só admin):** ligar/desligar tudo (desligar pede confirmação), **horário silencioso do Telegram** (nesse horário só crítico vai para o grupo) e o canal dos **erros na API**. Mostra quantos projetos estão sendo vigiados agora e quantos estão pausados sem campanha. Trancada no servidor (`SENTINEL_ENABLED=0`): explica e não deixa ligar.
- **Um cartão por projeto ativo:** situação (Vigiando / Pausado: sem campanha no ar / Fora da vigilância / Sentinela desligada), resumo dos canais ("6 no Telegram · 6 só no painel") e "Personalizado" quando difere do recomendado. "Escolher o que vigiar" abre o cartão (`?projeto=` já abre aquele):
  - **Vigiar este projeto** e **Só com campanha no ar** (ligado por padrão; mostra a última medida: "Campanha no ar: 48 checkouts de campanha nas últimas 3 h").
  - Para cada tipo de alerta, agrupado em Pagamentos · Páginas e lançamentos · Envios e tráfego: **Desligado / Painel / Telegram**, com a explicação e o recomendado quando a escolha difere. "Lançamentos" decide se página nova entra sozinha em observação e se os pareceres vão para o grupo.
  - Rascunho com **Salvar** / **Descartar** e **Voltar ao recomendado**. Desligar algo (ou o projeto) pede confirmação, porque encerra os alertas abertos disso. Sair com alteração não salva pergunta antes.
- Backend sem o "O que vigiar": cada cartão só liga e desliga o projeto, com o aviso na tela.

## ✅ Configurações do projeto
Uma sub-rota por seção (`/p/:slug/configuracoes/geral`...), salvar por seção, barra "Alterações não salvas" e confirmação ao sair. Sem `abrigos.edit`, tudo fica somente leitura.
- **Geral:** nome, ativo, região (Brasil/Exterior), tipo (só leitura), fuso da Utmify e conta InfoPago.
- **Contato e site:** abas Brasil/EUA/Espanha (vazio nos EUA/Espanha = "Usa o do Brasil") e termômetro com prévia (valor de hoje do servidor; ao editar, o início do mês e a faixa).
- **Pagamentos:** gateway em cards, URLs de webhook numeradas para copiar, segredo com "Revelar" e troca, chaves Pix InfoPago/Woovi, formulários GiveWP. Vindo do assistente (`?novo=1`), mostra o aviso do checklist.
- **Rastreamento e envios:** chaves gerais Utmify/Meta, padrão do projeto e um card por cenário (Checkout, Pix direto, Pix direto Woovi, Cartão, Recorrente) com resumo do efetivo ("Produto na Utmify: SOS R$ {valor} Pix Direto") e "Personalizar" com o selo de origem em cada campo.
- **Por domínio:** configuração do "Enviar" da conferência manual; sem herança (padrões fixos).
- **Por página:** por domínio da página ("Qualquer domínio" + domínios); ao salvar, confirma o que será apagado e o que deixa de enviar.
- **Módulos:** visões de campanha, conferência manual, registros manuais, atribuição do app.
- **Clarity** (`clarity.view`; editar com `clarity.edit`): situação (ativa, token salvo ••••1234, chamadas hoje, última coleta), ID do projeto, token de exportação (só para trocar; nunca volta do servidor), teto de chamadas por dia e liga/desliga da coleta.
- **Avançado:** dados técnicos (chave, tabelas, TXID) e excluir digitando o identificador (`abrigos.delete`).

## ✅ Novo projeto
Assistente Básico → Pagamento → Rastreamento → Revisão (`/projetos/novo`). O identificador acompanha o nome até ser editado e é validado contra os projetos existentes. Ao criar, abre Pagamentos com as URLs de webhook.

## ✅ Análise
Duas abas (`/p/:slug/analise/conversao` e `/analise/comportamento`), cada uma com a sua permissão; `/analise` abre a primeira permitida (links antigos com `?p=` continuam na Conversão). Lançamentos foi para Alertas.

**Comportamento na página** (`clarity.view`, dados do Microsoft Clarity): dia da coleta (`?dia=`), "Coletar agora" com confirmação e a cota do dia (`clarity.sync`), "Abrir no Clarity". Oito indicadores com variação contra a coleta anterior (taxas em p.p., subir é ruim). **Páginas com mais atrito** (`?ordem=`, mínimo de 20 sessões) com ícone + texto para atenção/alto e o botão **Mapa de calor** por página (abre o Clarity e copia a URL — a API não entrega o mapa). Tabelas por dispositivo e pelas 10 maiores origens. Bloco final com mapas de calor, gravações e "Baixar dados para IA (JSON)". Estados: Clarity não configurado (atalho para Configurações → Clarity), sem coletas e coleta vazia.

**Conversão** (`metricas.view`): período (padrão 30 dias) e campanha na URL; "Recalcular" ignora o cache de 5 min. Indicadores (leads, doações, conversão real sem bots e sem Pix direto, receita, tráfego identificável) e aviso do Pix direto. **Oportunidades**: um público por lead (origem × sistema), "Recuperável estimado" somável, comparação com o melhor navegador do mesmo sistema (ou com o resto do tráfego) e confiança *confirmado / provável / pode ser acaso*, com a ação sugerida. Abas Navegador · Dispositivo · Sistema · Versão do sistema · Aparelho com barra de conversão, "vs média", "poucos dados" e doações perdidas.

## ✅ Registros manuais e Atribuição do app
- **Manuais** (`/p/:slug/doacoes/manuais`): tabela com os campos do projeto, busca, período, totais dos campos de valor, inserir (máscaras de R$, CNPJ e WhatsApp; mesma validação do backend), excluir em lote, CSV e "Campos" (criar, renomear, tipo, obrigatório, reordenar, excluir).
- **App** (`/p/:slug/doacoes/app`): redirect → doação, com resumo, filtros de status/plataforma/período/busca e exclusão em lote. Status "Doou (baixa confiança)" porque o casamento é por IP + aparelho.
- Módulo desligado: estado vazio com atalho para Configurações → Módulos.

## ✅ Integrações
- **Tokens Utmify**: lista com status e "Usado por" (projeto e cenário, com link), criar/editar em diálogo e excluir avisando quem perde o vínculo.
- **Pixels Meta**: "Como o evento escolhe o pixel", **simulador** (grupo + utm_campaign → quais pixels recebem), e por grupo: quem usa, "Para onde vai o evento", pixels com as condições (adicionar/remover), editar (grupo, ID, token, status) e excluir.

## ✅ Equipe, Notas, Minha conta
- **Equipe**: busca, "Mostrar inativos", menu por pessoa (Editar, Permissões e projetos, Redefinir senha, Excluir). Criar usuário já abre o acesso. Matriz de permissões por grupo (marca o grupo inteiro) e projetos visíveis.
- **Notas**: lista com busca e editor ao lado (`?nota=`); leitura para quem só tem `notas.view`.
- **Minha conta**: perfil e permissões, troca de senha (gerador, medidor), tema e validade da sessão.
