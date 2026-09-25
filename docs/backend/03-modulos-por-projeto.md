# 03 — Módulos por projeto (substitui o slug fixo "daniel")

**Para:** backend. **Prioridade:** média. O front já funciona sem isto, com o fallback descrito abaixo.

## Problema

O painel antigo decide por **slug fixo no código** (`MANUAL_FUNNEL_SLUG = "daniel"`) quais projetos têm as abas Campanha / Campanha recorrente / Automáticos / Manuais / App. Um segundo projeto com o mesmo fluxo exigiria mudar código.

## Proposta

Coluna JSON `modules` na tabela de projetos (funnels), devolvida em `GET /funnels`, `GET /funnels/:slug` e aceita em `POST/PATCH /funnels`:

```ts
type ProjectModules = {
  /** Aba "Registros manuais" (campos definidos pelo projeto). */
  manualRecords: boolean;
  /** Aba "Atribuição do app" (redirect → doação). */
  appAttribution: boolean;
  /** 'campaign_split' = visões Campanha / Campanha recorrente / Automáticos. */
  recordViews: 'standard' | 'campaign_split';
  /** Botões "Marcar como pago" / "Enviar" e edição de valor/telefone na lista. */
  manualPaymentConfirmation: boolean;
};
```

```sql
ALTER TABLE funnels ADD COLUMN modules JSON NULL;
UPDATE funnels
   SET modules = '{"manualRecords":true,"appAttribution":true,"recordViews":"campaign_split","manualPaymentConfirmation":true}'
 WHERE slug = 'daniel';
```

## Regras no backend

- Os endpoints `/funnels/:slug/manual-records*` passam a responder **404 "Módulo não habilitado"** quando `modules.manualRecords` não é `true`. Hoje eles checam o slug.
- `/funnels/:slug/app-redirects`: mesma regra com `modules.appAttribution`.
- `modules` ausente/null = todos desligados.

## Fallback no front (enquanto a coluna não existe)

`src/app/domain/project-modules.ts → resolveModules()`: sem `modules`, o projeto `daniel` liga tudo e os demais ficam no padrão. Quando o backend mandar o campo, ele passa a valer. Nada mais muda no front.
