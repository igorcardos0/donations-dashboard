import { Component, computed, input } from '@angular/core';
import { type FieldTree, FormField } from '@angular/forms/signals';
import { HlmInput } from '@spartan-ng/helm/input';
import type { UtmifyToken } from '@core/models';
import type { ResolvedFields, TrackField } from '@domain/tracking';
import { SELECT_CLASS, SETTINGS_UI } from './settings-ui';

export const FIELD_LABELS: Record<TrackField, string> = {
  token: 'Token da Utmify',
  platform: 'Plataforma na Utmify',
  label: 'Nome base do produto',
  code: 'Código do produto / content ID',
  suffix: 'Complemento do nome',
  tracking: 'Texto nas UTMs',
  pixel: 'Grupo de pixels (Meta)',
};

export function tokenText(tokens: UtmifyToken[], id: string | number | null): string {
  if (id == null || id === '') return 'nenhum token';
  const t = tokens.find((x) => x.id === Number(id));
  return t ? `${t.label} (${t.tokenPreview})` : `token #${id}`;
}

/**
 * Os campos de envio de um nível (projeto ou cenário). Cada campo vazio mostra
 * o valor efetivo e de onde ele vem.
 */
@Component({
  selector: 'app-tracking-fields',
  imports: [FormField, HlmInput, SETTINGS_UI],
  host: { class: 'grid grid-cols-1 gap-4 sm:grid-cols-2' },
  template: `
    @for (field of fields(); track field) {
      <app-field [label]="labels[field]">
        @switch (field) {
          @case ('token') {
            <select [id]="idPrefix() + field" [class]="selectClass" [formField]="text()[key(field)]">
              <option value="">{{ emptyLabel() }}</option>
              @for (t of tokenOptions(); track t.id) {
                <option [value]="'' + t.id">{{ t.label }} ({{ t.tokenPreview }}){{ t.isActive ? '' : ' — desativado' }}</option>
              }
            </select>
          }
          @case ('pixel') {
            <select [id]="idPrefix() + field" [class]="selectClass" [formField]="text()[key(field)]">
              <option value="">{{ emptyLabel() }}</option>
              @for (g of pixelOptions(); track g) {
                <option [value]="g">{{ g }}{{ pixelGroups().includes(g) ? '' : ' (sem pixels cadastrados)' }}</option>
              }
            </select>
          }
          @default {
            <input hlmInput [id]="idPrefix() + field" autocomplete="off" [placeholder]="placeholder(field)" [formField]="text()[key(field)]" />
          }
        }
        @if (!text()[key(field)]().value().trim()) {
          <app-inherited fieldExtra [resolved]="resolved()[field]" [format]="field === 'token' ? tokenFormat : plain" />
        }
      </app-field>
    }
  `,
})
export class TrackingFields {
  readonly text = input.required<FieldTree<Record<string, string>>>();
  readonly fields = input.required<TrackField[]>();
  /** Campo → chave no modelo (coluna do projeto). */
  readonly keys = input.required<Partial<Record<TrackField, string>>>();
  readonly resolved = input.required<ResolvedFields>();
  readonly tokens = input.required<UtmifyToken[]>();
  readonly pixelGroups = input.required<string[]>();
  readonly idPrefix = input.required<string>();
  readonly emptyLabel = input('— herdar —');

  protected readonly labels = FIELD_LABELS;
  protected readonly selectClass = SELECT_CLASS;

  protected key(field: TrackField): string {
    return this.keys()[field]!;
  }

  /** Tokens ativos + o que estiver selecionado (mesmo desativado). */
  protected readonly tokenOptions = computed(() => {
    const current = this.text()[this.key('token')]?.().value();
    return this.tokens().filter((t) => t.isActive || String(t.id) === current);
  });

  /** Grupos cadastrados + o valor atual, se for um grupo antigo. */
  protected readonly pixelOptions = computed(() => {
    const current = this.fields().includes('pixel') ? this.text()[this.key('pixel')]().value() : '';
    return current && !this.pixelGroups().includes(current) ? [...this.pixelGroups(), current] : this.pixelGroups();
  });

  protected placeholder(field: TrackField): string {
    return field === 'suffix' ? 'ex.: Pix Direto' : field === 'code' ? 'ex.: 01' : '';
  }

  protected readonly tokenFormat = (v: string | number | null) => tokenText(this.tokens(), v);
  protected readonly plain = (v: string | number | null) => (v == null || v === '' ? '—' : String(v));
}
