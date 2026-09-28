import { Component, computed, inject, input, output, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideSlidersHorizontal } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSheetImports } from '@spartan-ng/helm/sheet';
import { HlmToggleGroupImports } from '@spartan-ng/helm/toggle-group';
import { parseAmount } from '@domain/amount';
import { MATCH_SOURCE_OPTIONS, eventLabel, gatewayLabel } from '@domain/record-rules';
import { NONE, type RecordsFilters } from '@domain/records-filters';
import { MultiSelect, type Option } from '@shared/ui/multi-select';
import { RecordsStore } from './records.store';

/**
 * Filtros avançados, agrupados por assunto. Substitui a grade de 13 filtros
 * sempre visíveis do painel antigo. As listas vêm das facetas do backend.
 */
@Component({
  selector: 'app-filters-sheet',
  imports: [HlmButton, HlmInput, HlmSheetImports, HlmToggleGroupImports, MultiSelect, NgIcon],
  providers: [provideIcons({ lucideSlidersHorizontal })],
  template: `
    <hlm-sheet side="right" [state]="open() ? 'open' : 'closed'" (stateChanged)="openChange.emit($event === 'open')">
      <!-- Com o prefixo data-[side=right]: o do Spartan (w-3/4, sm:max-w-sm) é mais específico e venceria. -->
      <hlm-sheet-content *hlmSheetPortal="let ctx" class="flex flex-col gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md">
        <hlm-sheet-header class="border-b p-4">
          <h2 hlmSheetTitle class="flex items-center gap-2"><ng-icon name="lucideSlidersHorizontal" /> Filtros</h2>
          <p hlmSheetDescription>As opções mostram só o que existe com os demais filtros aplicados.</p>
        </hlm-sheet-header>

        <div class="flex-1 space-y-6 overflow-y-auto p-4">
          <section class="space-y-3">
            <h3 class="text-muted-foreground text-xs font-medium tracking-wide uppercase">Doação</h3>
            @if (!locks().includes('event')) {
              <div class="flex flex-col gap-1.5 text-sm" role="group" aria-labelledby="fs-status">
                <span id="fs-status">Status</span>
                <hlm-toggle-group type="single" variant="outline" size="sm" [value]="f().event ?? ''" (valueChange)="set({ event: $any($event) || null })" class="w-full">
                  <button hlmToggleGroupItem value="" class="flex-1">Todos</button>
                  @for (ev of events(); track ev) {
                    <button hlmToggleGroupItem [value]="ev" class="flex-1">{{ ev === 'paid' ? 'Pagos' : ev === 'initiate_checkout' ? 'Pendentes' : ev }}</button>
                  }
                </hlm-toggle-group>
              </div>
            }
            <div class="grid grid-cols-2 gap-3">
              <label class="flex flex-col gap-1.5 text-sm">
                Valor mínimo
                <input hlmInput inputmode="decimal" placeholder="0,00" [value]="f().valueMin ?? ''" (change)="setMoney('valueMin', $any($event.target).value)" />
              </label>
              <label class="flex flex-col gap-1.5 text-sm">
                Valor máximo
                <input hlmInput inputmode="decimal" placeholder="sem limite" [value]="f().valueMax ?? ''" (change)="setMoney('valueMax', $any($event.target).value)" />
              </label>
            </div>
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div class="flex flex-col gap-1.5 text-sm">
                Taxa de custos
                <hlm-toggle-group type="single" variant="outline" size="sm" [value]="f().fee ?? ''" (valueChange)="set({ fee: $any($event) || null })">
                  <button hlmToggleGroupItem value="" class="flex-1">Todas</button>
                  <button hlmToggleGroupItem value="com" class="flex-1">Coberta</button>
                  <button hlmToggleGroupItem value="sem" class="flex-1">Não</button>
                </hlm-toggle-group>
              </div>
              <div class="flex flex-col gap-1.5 text-sm">
                Telefone
                <hlm-toggle-group type="single" variant="outline" size="sm" [value]="f().phone ?? ''" (valueChange)="set({ phone: $any($event) || null })">
                  <button hlmToggleGroupItem value="" class="flex-1">Todos</button>
                  <button hlmToggleGroupItem value="com" class="flex-1">Com</button>
                  <button hlmToggleGroupItem value="sem" class="flex-1">Sem</button>
                </hlm-toggle-group>
              </div>
            </div>
          </section>

          <section class="space-y-3">
            <h3 class="text-muted-foreground text-xs font-medium tracking-wide uppercase">Origem</h3>
            <div class="flex flex-col gap-1.5 text-sm">
              Campanha
              <app-multi-select label="Campanha" placeholder="Todas as campanhas" [options]="campaignOptions()" [value]="f().campaigns" [loading]="facetsLoading()" (changed)="set({ campaigns: $event })" />
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div class="flex flex-col gap-1.5 text-sm">
                Domínio
                <app-multi-select label="Domínio" [options]="opts(facets()?.domains, facets()?.domainHasNull, '(sem domínio)')" [value]="f().domains" [loading]="facetsLoading()" (changed)="set({ domains: $event })" />
              </div>
              <div class="flex flex-col gap-1.5 text-sm">
                Página
                <app-multi-select label="Página" placeholder="Todas" [options]="opts(facets()?.slugs, facets()?.slugHasNull, '(sem página)', slash)" [value]="f().slugs" [loading]="facetsLoading()" (changed)="set({ slugs: $event })" />
              </div>
            </div>
            @if ((facets()?.causes?.length ?? 0) > 0 || f().causes.length) {
              <div class="flex flex-col gap-1.5 text-sm">
                Causa
                <app-multi-select label="Causa" placeholder="Todas" [options]="opts(facets()?.causes, facets()?.causeHasNull, '(sem causa)')" [value]="f().causes" [loading]="facetsLoading()" (changed)="set({ causes: $event })" />
              </div>
            }
          </section>

          <section class="space-y-3">
            <h3 class="text-muted-foreground text-xs font-medium tracking-wide uppercase">Pagamento</h3>
            @if (!locks().includes('gateways')) {
              <div class="flex flex-col gap-1.5 text-sm">
                Meio de pagamento
                <app-multi-select label="Meio de pagamento" [options]="opts(facets()?.gateways, facets()?.gatewayHasNull, '(sem meio)', gw)" [value]="f().gateways" [loading]="facetsLoading()" (changed)="set({ gateways: $event })" />
              </div>
            }
            <div class="flex flex-col gap-1.5 text-sm">
              Chave Pix (Pix direto)
              <app-multi-select
                label="Chave Pix"
                [options]="opts(facets()?.pixKeys, facets()?.pixKeyHasNull, '(sem chave)')"
                [value]="f().pixKeys"
                [loading]="facetsLoading() || (!facets()?.pixKeys && store.pixFacetRequested())"
                (opened)="store.pixFacetRequested.set(true)"
                (changed)="set({ pixKeys: $event })"
              />
            </div>
            @if (!locks().includes('matchSource')) {
              <label class="flex flex-col gap-1.5 text-sm">
                Como identificamos o pagamento
                <!-- [selected] em cada opção: o [value] no <select> chega antes das opções do @for e se perde. -->
                <select
                  class="border-input bg-background focus-visible:ring-ring/50 h-8 rounded-lg border px-2 text-sm outline-none focus-visible:ring-2 dark:bg-input/30"
                  [attr.aria-describedby]="matchHint() ? 'f-match-hint' : null"
                  (change)="set({ matchSource: $any($event.target).value || null })"
                >
                  <option value="" [selected]="!f().matchSource">Todas as formas</option>
                  @for (o of matchOptions; track o.value) {
                    <option [value]="o.value" [selected]="o.value === f().matchSource">{{ o.label }}</option>
                  }
                </select>
                @if (matchHint(); as hint) {
                  <span id="f-match-hint" class="text-muted-foreground text-xs">{{ hint }}</span>
                }
              </label>
            }
            @if ((facets()?.countries?.length ?? 0) > 1 || f().countries.length) {
              <div class="flex flex-col gap-1.5 text-sm">
                País
                <app-multi-select label="País" [options]="opts(facets()?.countries, facets()?.countryHasNull, '(sem país)')" [value]="f().countries" (changed)="set({ countries: $event })" />
              </div>
            }
            <div class="grid grid-cols-2 gap-3">
              <label class="flex flex-col gap-1.5 text-sm">
                Pago a partir de
                <input hlmInput type="date" [value]="f().paidFrom ?? ''" (change)="set({ paidFrom: $any($event.target).value || null })" />
              </label>
              <label class="flex flex-col gap-1.5 text-sm">
                Pago até
                <input hlmInput type="date" [value]="f().paidTo ?? ''" (change)="set({ paidTo: $any($event.target).value || null })" />
              </label>
            </div>
          </section>
        </div>

        <hlm-sheet-footer class="flex-row flex-wrap justify-between border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button hlmBtn variant="ghost" type="button" (click)="store.clearAll()">Limpar filtros</button>
          <button hlmBtn type="button" (click)="openChange.emit(false)">Ver {{ total() }} resultados</button>
        </hlm-sheet-footer>
      </hlm-sheet-content>
    </hlm-sheet>
  `,
})
export class FiltersSheet {
  protected readonly store = inject(RecordsStore);
  readonly open = input(false);
  readonly openChange = output<boolean>();

  protected readonly f = this.store.filters;
  protected readonly facets = this.store.facets.data;
  protected readonly facetsLoading = computed(() => this.store.facets.data() === undefined);
  protected readonly locks = computed(() => this.store.viewDef().locks);
  protected readonly total = computed(() => new Intl.NumberFormat('pt-BR').format(this.store.total()));
  protected readonly matchOptions = MATCH_SOURCE_OPTIONS;
  /** A explicação fica embaixo: dentro da opção, o texto longo era cortado no select fechado. */
  protected readonly matchHint = computed(() => MATCH_SOURCE_OPTIONS.find((o) => o.value === this.f().matchSource)?.hint ?? null);
  protected readonly slash = (v: string) => `/${v}`;
  protected readonly gw = (v: string) => `${gatewayLabel(v)}${gatewayLabel(v) !== v ? ` · ${v}` : ''}`;

  protected readonly events = computed(() => {
    const list = this.facets()?.events ?? ['paid', 'initiate_checkout'];
    return [...new Set([...list, ...(this.f().event ? [this.f().event!] : [])])].sort((a) => (a === 'paid' ? -1 : 1));
  });

  protected readonly campaignOptions = computed<Option[]>(() => {
    const groups = this.store.campaignGroups();
    const opts: Option[] = [...groups.entries()].map(([label, raws]) => ({
      value: label,
      label,
      hint: raws.length > 1 ? `${raws.length} anúncios` : undefined,
    }));
    if (this.facets()?.campaignHasNull) opts.push({ value: NONE, label: '(sem campanha)', hint: 'Orgânico, Pix direto ou sem UTM' });
    return opts;
  });

  protected opts(values: string[] | undefined, hasNull: boolean | undefined, noneLabel: string, fmt: (v: string) => string = (v) => v): Option[] {
    const out = (values ?? []).map((v) => ({ value: v, label: fmt(v) }));
    if (hasNull) out.push({ value: NONE, label: noneLabel });
    return out;
  }

  protected set(patch: Partial<RecordsFilters>): void {
    this.store.update(patch);
  }

  protected setMoney(key: 'valueMin' | 'valueMax', raw: string): void {
    this.store.update({ [key]: parseAmount(raw) } as Partial<RecordsFilters>);
  }

  protected readonly eventLabel = eventLabel;
  protected readonly lastSelected = signal<string | null>(null);
}
