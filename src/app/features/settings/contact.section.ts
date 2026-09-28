import { Component, computed } from '@angular/core';
import { FormField, type SchemaPath, email, form, maxLength, pattern, validate } from '@angular/forms/signals';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmTabsImports } from '@spartan-ng/helm/tabs';
import type { Funnel, UpdateFunnelPayload } from '@core/models';
import { parseAmount } from '@domain/amount';
import { formatInt, formatMoney } from '@domain/money';
import { URL_PATTERN, parsePeopleCount, textOrNull } from '@domain/project-settings';
import { SaveBar } from './save-bar';
import { SectionForm } from './section-form';
import { SETTINGS_UI } from './settings-ui';

const CONTACT_KEYS = ['phone', 'instagramHandle', 'instagramUrl', 'facebookUrl', 'email'] as const;
type ContactKey = (typeof CONTACT_KEYS)[number];
type Country = 'br' | 'us' | 'es';
const SUFFIX: Record<Country, '' | 'Us' | 'Es'> = { br: '', us: 'Us', es: 'Es' };

const AMOUNT_KEYS = ['showcaseGoal', 'showcaseInitialRaised', 'showcaseDailyRaisedMin', 'showcaseDailyRaisedMax'] as const;
const PEOPLE_KEYS = ['showcaseInitialSupporters', 'showcaseDailySupportersMin', 'showcaseDailySupportersMax'] as const;
type ShowcaseKey = (typeof AMOUNT_KEYS)[number] | (typeof PEOPLE_KEYS)[number];

type ContactModel = Record<`${ContactKey}${'' | 'Us' | 'Es'}`, string> & Record<ShowcaseKey, string>;

const MAX_AMOUNT = 21_000_000;

const CONTACT_FIELDS: { key: ContactKey; label: string; placeholder: string; type: string; max: number }[] = [
  { key: 'phone', label: 'Celular/WhatsApp', placeholder: '(11) 98765-4321', type: 'tel', max: 40 },
  { key: 'email', label: 'E-mail de contato', placeholder: 'contato@projeto.org', type: 'email', max: 190 },
  { key: 'instagramHandle', label: 'Instagram (@usuário)', placeholder: '@projeto', type: 'text', max: 60 },
  { key: 'instagramUrl', label: 'Instagram (link do perfil)', placeholder: 'https://instagram.com/projeto', type: 'url', max: 255 },
  { key: 'facebookUrl', label: 'Facebook (link da página)', placeholder: 'https://facebook.com/projeto', type: 'url', max: 255 },
];

function amountRule(path: SchemaPath<string>) {
  validate(path, ({ value }) => {
    const raw = value().trim();
    if (!raw) return undefined;
    const n = parseAmount(raw);
    if (n == null || n < 0) return { kind: 'amount', message: 'Valor inválido. Use o formato 1.234,56.' };
    if (n > MAX_AMOUNT) return { kind: 'amount', message: 'Máximo de R$ 21.000.000,00.' };
    return undefined;
  });
}

@Component({
  selector: 'app-settings-contact',
  imports: [FormField, HlmInput, HlmTabsImports, SaveBar, SETTINGS_UI],
  template: `
    <form id="settings-contact" class="flex flex-col gap-5" novalidate (submit)="save($event)">
      <fieldset class="contents" [disabled]="!store.canEdit()">
        <app-settings-card
          title="Contato público"
          description="Exibido no site do projeto (buscado em /api/ic/{{ funnel().slug }}). Nas páginas dos EUA e da Espanha, campo vazio usa o contato do Brasil."
        >
          <hlm-tabs tab="br" class="flex flex-col gap-4">
            <hlm-tabs-list aria-label="País da página">
              @for (c of countries; track c.value) {
                <button type="button" [hlmTabsTrigger]="c.value">{{ c.label }}</button>
              }
            </hlm-tabs-list>
            @for (c of countries; track c.value) {
              <div [hlmTabsContent]="c.value" class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                @for (fld of contactFields; track fld.key) {
                  <app-field [label]="fld.label" [optional]="true">
                    <input
                      hlmInput
                      [id]="'c-' + fld.key + c.value"
                      [type]="fld.type"
                      autocomplete="off"
                      [placeholder]="c.value === 'br' ? fld.placeholder : ''"
                      [formField]="contactField(fld.key, c.value)"
                    />
                    @if (c.value !== 'br' && !model()[key(fld.key, c.value)].trim()) {
                      <p fieldExtra class="text-muted-foreground truncate text-xs">
                        <span class="bg-muted rounded px-1.5 py-px font-medium">Usa o do Brasil</span>
                        {{ model()[fld.key] || '(vazio)' }}
                      </p>
                    }
                  </app-field>
                }
              </div>
            }
          </hlm-tabs>
        </app-settings-card>

        <app-settings-card
          title="Termômetro de arrecadação"
          description="Barra de meta exibida no site. A partir do dia 1º de cada mês, o servidor parte do valor inicial e soma um valor sorteado na faixa diária."
        >
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <app-field label="Meta (R$)"><input hlmInput id="s-goal" inputmode="decimal" placeholder="80.000,00" [formField]="form.showcaseGoal" /></app-field>
            <app-field label="Arrecadado inicial (R$)">
              <input hlmInput id="s-initial" inputmode="decimal" placeholder="12.000,00" [formField]="form.showcaseInitialRaised" />
            </app-field>
            <app-field label="Valor por dia — mínimo (R$)">
              <input hlmInput id="s-dmin" inputmode="decimal" placeholder="300,00" [formField]="form.showcaseDailyRaisedMin" />
            </app-field>
            <app-field label="Valor por dia — máximo (R$)">
              <input hlmInput id="s-dmax" inputmode="decimal" placeholder="900,00" [formField]="form.showcaseDailyRaisedMax" />
            </app-field>
            <app-field label="Apoiadores iniciais">
              <input hlmInput id="s-sup" inputmode="numeric" placeholder="0" [formField]="form.showcaseInitialSupporters" />
            </app-field>
            <app-field label="Pessoas por dia — mínimo">
              <input hlmInput id="s-pmin" inputmode="numeric" placeholder="1" [formField]="form.showcaseDailySupportersMin" />
            </app-field>
            <app-field label="Pessoas por dia — máximo" hint="Sem faixa de pessoas, os apoiadores ficam fixos no valor inicial.">
              <input hlmInput id="s-pmax" inputmode="numeric" placeholder="5" [formField]="form.showcaseDailySupportersMax" />
            </app-field>
          </div>

          <div class="bg-muted/40 flex flex-col gap-3 rounded-lg border p-4" aria-live="polite">
            <p class="text-sm font-medium">Prévia</p>
            @if (preview(); as p) {
              <div>
                <div class="flex items-baseline justify-between gap-3 text-sm">
                  <span><strong class="tabular">{{ money(p.raised) }}</strong> de {{ money(p.goal) }}</span>
                  <span class="text-muted-foreground tabular">{{ p.percent }}%</span>
                </div>
                <div
                  class="bg-muted mt-2 h-2.5 overflow-hidden rounded-full"
                  role="progressbar"
                  aria-label="Termômetro de arrecadação"
                  [attr.aria-valuenow]="p.percent"
                  aria-valuemin="0"
                  aria-valuemax="100"
                >
                  <div class="bg-foreground h-full rounded-full" [style.width.%]="p.percent"></div>
                </div>
                <p class="text-muted-foreground mt-2 text-xs">
                  {{ p.caption }}
                  @if (p.supporters !== null) {
                    · {{ int(p.supporters) }} apoiadores
                  }
                </p>
              </div>
            } @else {
              <p class="text-muted-foreground text-sm">Preencha a meta e a faixa de valor por dia para exibir o termômetro no site. Sem isso, ele fica oculto.</p>
            }
          </div>
        </app-settings-card>
      </fieldset>
      @if (store.canEdit()) {
        <app-save-bar [dirty]="dirty()" [saving]="saving()" (discard)="discard()" />
      }
    </form>
  `,
})
export class ContactSection extends SectionForm<ContactModel> {
  protected readonly countries: { value: Country; label: string }[] = [
    { value: 'br', label: 'Brasil' },
    { value: 'us', label: 'EUA' },
    { value: 'es', label: 'Espanha' },
  ];
  protected readonly contactFields = CONTACT_FIELDS;

  protected readonly form = form(this.model, (p) => {
    for (const c of ['br', 'us', 'es'] as Country[]) {
      for (const fld of CONTACT_FIELDS) {
        const path = p[`${fld.key}${SUFFIX[c]}`];
        maxLength(path, fld.max, { message: `Use até ${fld.max} caracteres.` });
        if (fld.type === 'url') pattern(path, URL_PATTERN, { message: 'Use um link completo, começando com https://' });
        if (fld.type === 'email') email(path, { message: 'E-mail inválido.' });
      }
    }
    for (const k of AMOUNT_KEYS) amountRule(p[k]);
    for (const k of PEOPLE_KEYS) {
      validate(p[k], ({ value }) => (/^\s*\d*\s*$/.test(value()) ? undefined : { kind: 'int', message: 'Use só números inteiros.' }));
    }
    validate(p.showcaseDailyRaisedMax, ({ value, valueOf }) => {
      const min = parseAmount(valueOf(p.showcaseDailyRaisedMin));
      const max = parseAmount(value());
      return min != null && max != null && max < min ? { kind: 'range', message: 'O máximo precisa ser maior ou igual ao mínimo.' } : undefined;
    });
    validate(p.showcaseDailySupportersMax, ({ value, valueOf }) => {
      const min = parsePeopleCount(valueOf(p.showcaseDailySupportersMin));
      const max = parsePeopleCount(value());
      return min != null && max != null && max < min ? { kind: 'range', message: 'O máximo precisa ser maior ou igual ao mínimo.' } : undefined;
    });
  });

  /** Prévia: com o formulário igual ao salvo, mostra o valor de hoje calculado pelo servidor. */
  protected readonly preview = computed(() => {
    const m = this.model();
    const goal = parseAmount(m.showcaseGoal);
    const min = parseAmount(m.showcaseDailyRaisedMin);
    const max = parseAmount(m.showcaseDailyRaisedMax);
    if (!goal || goal <= 0 || min == null || max == null) return null;
    const f = this.funnel();
    const unchanged = !AMOUNT_KEYS.some((k) => k in this.patch()) && !PEOPLE_KEYS.some((k) => k in this.patch());
    if (unchanged && f.showcaseRaised != null) {
      return {
        goal,
        raised: f.showcaseRaised,
        percent: Math.min(100, Math.round(f.showcasePercent ?? (f.showcaseRaised / goal) * 100)),
        supporters: f.showcaseSupporters,
        caption: 'Hoje, como aparece no site',
      };
    }
    const raised = Math.min(goal, parseAmount(m.showcaseInitialRaised) ?? 0);
    return {
      goal,
      raised,
      percent: Math.min(100, Math.round((raised / goal) * 100)),
      supporters: parsePeopleCount(m.showcaseInitialSupporters),
      caption: `No dia 1º; depois sobe entre ${this.money(min)} e ${this.money(max)} por atualização`,
    };
  });

  protected key(k: ContactKey, c: Country): keyof ContactModel {
    return `${k}${SUFFIX[c]}`;
  }

  protected contactField(k: ContactKey, c: Country) {
    return this.form[this.key(k, c)];
  }

  protected toModel(f: Funnel): ContactModel {
    const m = {} as ContactModel;
    for (const c of ['br', 'us', 'es'] as Country[]) {
      for (const k of CONTACT_KEYS) m[this.key(k, c)] = (f[this.key(k, c) as keyof Funnel] as string | null) ?? '';
    }
    for (const k of AMOUNT_KEYS) m[k] = f[k] == null ? '' : f[k].toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    for (const k of PEOPLE_KEYS) m[k] = f[k] == null ? '' : String(f[k]);
    return m;
  }

  protected toPayload(m: ContactModel): UpdateFunnelPayload {
    const out: Record<string, string | number | null> = {};
    for (const c of ['br', 'us', 'es'] as Country[]) {
      for (const k of CONTACT_KEYS) out[this.key(k, c)] = textOrNull(m[this.key(k, c)]);
    }
    for (const k of AMOUNT_KEYS) out[k] = parseAmount(m[k]);
    for (const k of PEOPLE_KEYS) out[k] = parsePeopleCount(m[k]);
    return out as UpdateFunnelPayload;
  }

  protected money = (v: number) => formatMoney(v, 'BRL');
  protected int = formatInt;
}
