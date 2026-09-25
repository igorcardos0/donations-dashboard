# Design system

Base: **Spartan UI 1.5** (o "shadcn/ui do Angular"), estilo `nova` (compacto, bom para telas densas) sobre **Tailwind v4**. Os componentes ficam em `libs/ui` (código nosso, editável). Tokens em `src/styles.css`.

## Cor

- **Neutro** para quase tudo (fundo, texto, bordas, botão primário).
- **Marca** (`--brand`, vermelho #C40B0B) só no logo e no marcador do item ativo do menu.
- **Status** reservados, sempre com **ícone + texto** (nunca só cor): `--status-good` (pago/enviado), `--status-warning`, `--status-serious`, `--status-critical` (erro).
- **Gráficos:** paleta categórica validada (claro e escuro) com checagem de daltonismo e contraste (skill *dataviz*). **Ordem fixa**: slot 1 azul, 2 laranja, 3 aqua…
  - "Checkouts iniciados" = slot 1; "Doações pagas" e "Arrecadado" = slot 2 (a cor segue a entidade).
  - Etapas ordenadas ("Onde o Pix parou") usam a rampa azul `--ordinal-1..4`.
  - No tema claro, 3 slots ficam abaixo de 3:1 de contraste; por isso todo gráfico tem rótulo direto ou "Ver tabela".
- **Tema claro e escuro:** segue o sistema, com troca manual no topo ou no menu do usuário. Um script no `index.html` aplica o tema antes do primeiro desenho da tela.

## Tipografia e números

Geist / Geist Mono. Valores grandes (KPIs) em números proporcionais; colunas e eixos com `tabular-nums` (classe `.tabular`).

## Componentes compartilhados (`src/app/shared/ui`)

| Componente | Uso |
|---|---|
| `app-page-header` | Título, descrição e ações da página |
| `app-kpi-card` | Indicador com variação (ícone + texto + comparação) e tooltip explicando a fórmula |
| `app-period-picker` | Presets no fuso de SP, intervalo personalizado e "Dia no fuso da Utmify" |
| `app-multi-select` | Seleção múltipla com busca; o valor selecionado nunca some da lista |
| `app-filter-chips` | Filtros ativos removíveis |
| `app-status-badge` | Pago / Pendente |
| `app-empty-state`, `app-error-state` | Vazio (com ação) e erro (com "Tentar novamente"; versão compacta quando já há dados) |
| `app-copy-button` | Copiar com confirmação |
| `ConfirmService` | Substitui o `window.confirm`; exclusões grandes pedem para digitar o identificador |

## Estados obrigatórios em toda tela

1. **Carregando** (primeira vez): skeleton com o formato final.
2. **Atualizando** (filtro mudou ou polling): mantém os dados e mostra um indicador discreto.
3. **Vazio:** mensagem + ação. "Vazio por filtro" oferece "Limpar filtros".
4. **Erro:** sem dados, bloco com "Tentar novamente"; com dados, faixa compacta. O polling também tenta de novo sozinho.
5. **Sem acesso (403).**

## Acessibilidade

**Verificado automaticamente** em `e2e/a11y.spec.ts`: axe (WCAG 2.1 A/AA) em todas as telas, nos temas claro e escuro, e com os diálogos principais abertos; o lint (`npm run lint`) roda as regras de acessibilidade de template do angular-eslint. Lighthouse do build de produção: acessibilidade 100.

Ajustes de token feitos para o contraste AA: `--muted-foreground` (claro) em `oklch(0.51 0 0)` — 4,5:1 também sobre `--muted`; `--destructive` (claro) mais escuro, para o botão destrutivo tingido; `--status-serious-text` para texto laranja (o `--status-serious` fica para barras e ícones).

Foco visível; link "Pular para o conteúdo"; toda ação só com ícone tem `aria-label`; tabela com `caption` e cabeçalhos; gráfico com `aria-label` descritivo e alternativa em tabela; feed ao vivo anuncia novas doações (`aria-live="polite"`); animações respeitam `prefers-reduced-motion`.
