# Arquitetura de informação

O painel antigo misturava tudo numa tela ("Dashboard" = tabela com 13 filtros, 6 cards e 40 colunas) e escondia a configuração num formulário de 5.898 linhas. O novo organiza por **pergunta**:

| Pergunta | Tela |
|---|---|
| O que aconteceu? | **Visão geral** |
| Quem doou? Preciso conferir/enviar algo? | **Doações** |
| Por que converte (ou não)? | **Análise** |
| Como este projeto está configurado? | **Configurações** |

## Mapa

```
Topo: [≡] [Projeto ▾]                     ● Ao vivo · há 3 s   [Buscar ou ir para… Ctrl K] [☾] [Avatar ▾]
Menu lateral (recolhe em trilho de ícones; vira gaveta no celular)
 ├─ PROJETO (o selecionado no topo)
 │   ├─ Visão geral            /p/:slug/visao-geral
 │   ├─ Doações                /p/:slug/doacoes
 │   │   ├─ Registros manuais  /p/:slug/doacoes/manuais   (módulo)
 │   │   └─ Atribuição do app  /p/:slug/doacoes/app       (módulo)
 │   ├─ Análise                /p/:slug/analise
 │   └─ Configurações          /p/:slug/configuracoes
 └─ ORGANIZAÇÃO
     ├─ Projetos               /projetos, /projetos/novo
     ├─ Integrações            /integracoes/utmify, /integracoes/pixels
     ├─ Equipe                 /equipe
     └─ Notas                  /notas
Outras: /entrar, /conta, /sem-acesso, 404. "/" leva ao último projeto usado.
```

## Princípios

1. **Projeto é contexto, não filtro.** Fica no topo, como um "workspace". Trocar de projeto mantém a tela atual, a visão, o período e a busca. Os filtros específicos do projeto anterior caem, com aviso.
2. **URL é estado.** Período, visão, busca, filtros, página e o registro aberto (`?lead=`) vão na URL: dá para compartilhar um link exato, e voltar/avançar funciona.
3. **O período acompanha a navegação** entre Visão geral e Doações.
4. **Um só indicador de tempo real**, no topo. Clique pausa. Dados nunca "pulam" enquanto a pessoa lê: na página 2, com seleção, gaveta aberta ou célula em edição, as novidades ficam retidas numa pílula "N novos registros · Mostrar".
5. **O que a pessoa não pode usar não aparece.** O menu, os botões e as rotas respeitam as permissões (admin vê tudo).
6. **Detalhe sob demanda.** A tabela mostra ~8 colunas; o resto está na gaveta do registro e no gerenciador de colunas.

## Paleta de comandos (Ctrl/⌘ + K)

- **Ir para:** telas do projeto e da organização.
- **Trocar de projeto.**
- **Ações:** tema, pausar/retomar tempo real, novo projeto.
- **Buscar doador:** com 3 ou mais caracteres, busca no projeto atual (nome, telefone, e-mail, ID); Enter abre a gaveta.

Atalho `/` foca a busca em Doações.
