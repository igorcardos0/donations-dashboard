# 07 — Integrações, equipe e módulos: o que o backend precisa saber

**Para:** backend. **Contexto:** ao portar Tokens Utmify, Pixels Meta, Equipe, Registros manuais, Atribuição do app e Análise (fases F5 e F6), a leitura do `webhooks-nest-back` encontrou os pontos abaixo. O front já contorna o que dá; os itens marcados **corrigir** dependem do backend.

## 1. Pixels: editar zera a palavra-chave — **corrigir** (prioridade alta)

Em `fb-pixel-routes.schema.ts`, o `updateSchema` usa `matchValue: matchSchema`, que é `nullish().transform(v => v && v.length ? v : null)`. Com o zod atual, um `matchValue` **omitido** vira `null`, e `service.update` grava `matchValue = null`.

- O "Editar pixel/token" do painel antigo não mandava `matchValue` → **apagava a palavra-chave de todas as condições do pixel**.
- O refine "Nada para atualizar." também nunca dispara.

**Contorno no novo painel:** `IntegrationsApi.updatePixel` exige `matchValue` e a tela sempre manda o valor atual de cada condição.
**Correção sugerida:** `matchValue: matchSchema.optional()` sem converter `undefined` em `null` (só `''`/`null` explícitos limpam).

## 2. Pixels: normalização diferente na gravação e no envio — **corrigir**

- Gravação (`normalizeFunnel`): maiúsculas, não alfanumérico → `_`, **tira** `_` das pontas.
- Envio CAPI (`funnelKey()`), `web-pixels` (`normalizeKey`) e escopo (`normalizeFunnelKey`): **não tiram**.

Uma chave `-FOO-` é gravada como `FOO`, mas o envio procura `_FOO_` e não acha rota. Usar a mesma função nos quatro lugares. O front normaliza como a gravação (`domain/project-settings.ts → normalizePixelKey`).

## 3. Tokens Utmify: cascata incompleta — **corrigir**

Ao trocar o valor de um token (`syncFunnelTextColumns`) ou excluí-lo (`clearFunnelReferences`), o backend só atualiza/limpa:
`utmifyTokenId`, `firstNameFallbackUtmifyTokenId`, `directDonationUtmifyTokenId` e `funnelSlugConfig.utmifyTokenId`.

Ficam de fora (existem no banco e o painel edita): `leadMatchUtmifyTokenId`, `directDonationCardUtmifyTokenId`, `wooviDirectDonationUtmifyTokenId`, `recurringUtmifyTokenId` e `FunnelDomainConfig.utmifyTokenId`. Resultado: trocar o token não chega a esses cenários, e excluir deixa id pendurado (o próximo save do projeto falha com "Token da Utmify selecionado não existe mais.").

A tela de Tokens mostra **"Usado por"** calculado no front a partir das colunas de id dos projetos (`domain/pixel-routing.ts → tokenUsage`). Um endpoint `GET /utmify-tokens/:id/usage` (incluindo domínio e página) deixaria isso exato.

## 4. `usuarios.password` não existe no catálogo

O controller checa `usuarios.password` à mão (`users.controller.ts:160`) e a permissão não tem decorator, então o catálogo automático não a lista e `PUT /users/:id/permissions` a recusa ("Permissão desconhecida"). Na prática só admin redefine senha de outros. Sugestão: registrar a permissão no catálogo. O mock já a expõe; o front mostra "Redefinir senha" para quem a tiver.

## 5. Proteções da Equipe (já existem — o front depende delas)

- Último administrador ativo: não pode ser desativado, rebaixado nem excluído (403 `LAST_ADMIN`).
- Só admin concede/retira `isAdmin`; só admin edita permissões e projetos.
- Ninguém exclui a própria conta. A troca da própria senha não pede a senha atual.

## 6. Módulos por projeto nos endpoints

`/manual-records*` e `/app-redirects*` ainda respondem 404 para qualquer projeto que não seja `daniel` (`MANUAL_NOT_ENABLED`, `APP_TAB_NOT_ENABLED`). Trocar a checagem pelo campo `modules` do [doc 03](03-modulos-por-projeto.md). O front já trata o 404 como "Módulo desligado neste projeto" com atalho para Configurações → Módulos.

## 7. Endpoints que o novo painel passou a usar

| Endpoint | Uso | Situação |
|---|---|---|
| `POST /funnels/:slug/app-redirects/delete` `{cids}` | Excluir em lote na Atribuição do app (`app.delete`) | existe; o painel antigo não usava |
| `PATCH /funnels/:slug/manual-records/fields/:id` `{position}` | Reordenar campos (setas) | existe; o painel antigo não usava |
| `GET /fb-pixel-routes/:id/token` | Mostrar o token atual no "Editar pixel" (`pixels.edit`) | existe |
| `POST /funnels/:slug/metrics/user-agent` | Análise (cache de 5 min, `refresh: true` recalcula) | existe; o mock reproduz o cálculo |

## 8. Atribuição do app

O casamento pago → redirect é só por IP + plataforma e grava sempre `matchType: "fingerprint"`, `confidence: "low"`. A interface mostra "Doou (baixa confiança)" e trata o número como estimativa. Se um dia houver casamento por id (cid no pagamento), gravar `confidence: "high"` e a tela passa a mostrar "Doou".
