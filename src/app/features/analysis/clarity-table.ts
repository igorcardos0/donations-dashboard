import { Component, computed, input } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCircleAlert, lucideFlame, lucideTriangleAlert } from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButton } from '@spartan-ng/helm/button';
import type { ClarityGroupRow } from '@core/models';
import { type Friction, clarityHeatmapsUrl, deviceLabel, errorPct, formatPctValue, formatSeconds, friction, pagePath, splitPageUrl } from '@domain/clarity';
import { formatInt } from '@domain/money';

export type ClarityTableKind = 'page' | 'device' | 'source';

const HEADERS: Record<ClarityTableKind, string> = { page: 'Página', device: 'Dispositivo', source: 'Origem / mídia' };

/** Recortes do Clarity (páginas, dispositivos, origens) com o atrito de cada um. */
@Component({
  selector: 'app-clarity-table',
  imports: [NgIcon, HlmButton],
  providers: [provideIcons({ lucideTriangleAlert, lucideCircleAlert, lucideFlame })],
  // Rolagem lateral no celular: a região recebe foco para rolar pelo teclado.
  host: {
    class: 'focus-visible:ring-ring/50 block overflow-x-auto rounded-lg outline-none focus-visible:ring-2',
    role: 'region',
    tabindex: '0',
    '[attr.aria-label]': 'caption()',
  },
  template: `
    <table class="w-full min-w-[52rem] text-sm">
      <caption class="sr-only">{{ caption() }}</caption>
      <thead>
        <tr class="text-muted-foreground border-b text-left text-xs">
          <th scope="col" class="py-2 pe-3 font-medium">{{ header() }}</th>
          <th scope="col" class="py-2 pe-3 text-right font-medium">Sessões</th>
          @if (total()) {
            <th scope="col" class="py-2 pe-3 text-right font-medium">% das sessões</th>
          }
          <th scope="col" class="py-2 pe-3 text-right font-medium">Cliques de raiva</th>
          <th scope="col" class="py-2 pe-3 text-right font-medium">Cliques mortos</th>
          <th scope="col" class="py-2 pe-3 text-right font-medium">Voltas rápidas</th>
          <th scope="col" class="py-2 pe-3 text-right font-medium">Erros</th>
          <th scope="col" class="py-2 pe-3 text-right font-medium">Rolagem</th>
          <th scope="col" class="py-2 text-right font-medium" [class.pe-3]="heatmaps()">Tempo ativo</th>
          @if (heatmaps()) {
            <th scope="col" class="py-2 text-right font-medium"><span class="sr-only">Ações</span></th>
          }
        </tr>
      </thead>
      <tbody class="tabular">
        @for (r of rows(); track r.key) {
          <tr class="border-b last:border-0">
            <th scope="row" class="max-w-64 py-2 pe-3 text-left font-medium">
              @switch (kind()) {
                @case ('page') {
                  @let u = split(r.labels['URL']);
                  <span class="block truncate" [title]="r.labels['URL']">{{ u.path }}</span>
                  <span class="text-muted-foreground block truncate text-xs font-normal">{{ u.host }}</span>
                }
                @case ('device') {
                  {{ device(r.labels['Device']) }}
                }
                @default {
                  <span class="block truncate">{{ r.labels['Source'] }} / {{ r.labels['Medium'] }}</span>
                  <span class="text-muted-foreground block truncate text-xs font-normal">{{ r.labels['Campaign'] }}</span>
                }
              }
            </th>
            <td class="py-2 pe-3 text-right">{{ int(r.sessions) }}</td>
            @if (total(); as t) {
              <td class="py-2 pe-3 text-right">{{ share(r.sessions, t) }}</td>
            }
            @for (c of cells(r); track c.label) {
              <td class="py-2 pe-3 text-right whitespace-nowrap" [class]="tone(c.level)">
                @if (c.level === 'alta') {
                  <ng-icon name="lucideTriangleAlert" class="me-1 align-[-2px] text-[13px]" aria-hidden="true" />
                } @else if (c.level === 'media') {
                  <ng-icon name="lucideCircleAlert" class="text-muted-foreground me-1 align-[-2px] text-[13px]" aria-hidden="true" />
                }
                {{ pct(c.value) }}
                @if (c.level === 'alta' || c.level === 'media') {
                  <span class="sr-only">({{ c.level === 'alta' ? 'alto' : 'atenção' }})</span>
                }
              </td>
            }
            <td class="py-2 pe-3 text-right">{{ pct(r.scrollDepth, 0) }}</td>
            <td class="py-2 text-right whitespace-nowrap" [class.pe-3]="heatmaps()">{{ seconds(r.engagementTime) }}</td>
            @if (heatmaps(); as projectId) {
              <td class="py-1 text-right">
                <a
                  hlmBtn
                  variant="ghost"
                  size="sm"
                  [href]="heatmapsUrl(projectId)"
                  target="_blank"
                  rel="noopener"
                  [attr.aria-label]="'Mapa de calor de ' + path(r.labels['URL']) + ' (abre o Clarity em nova aba e copia o endereço da página)'"
                  (click)="copyUrl(r.labels['URL'])"
                >
                  <ng-icon name="lucideFlame" aria-hidden="true" /> Mapa de calor
                </a>
              </td>
            }
          </tr>
        }
      </tbody>
    </table>
  `,
})
export class ClarityTable {
  readonly rows = input.required<ClarityGroupRow[]>();
  readonly kind = input.required<ClarityTableKind>();
  readonly caption = input.required<string>();
  /** Total de sessões do dia: mostra a coluna "% das sessões". */
  readonly total = input<number | null>(null);
  /** ID do projeto no Clarity: mostra o botão de mapa de calor (só em páginas). */
  readonly projectId = input<string | null>(null);

  protected readonly header = computed(() => HEADERS[this.kind()]);
  protected readonly heatmaps = computed(() => (this.kind() === 'page' ? this.projectId() : null));

  protected cells(r: ClarityGroupRow): { label: string; value: number | null; level: Friction }[] {
    const err = errorPct(r);
    return [
      { label: 'rage', value: r.rage.sessionsPct, level: friction(r.rage.sessionsPct, 'rage') },
      { label: 'dead', value: r.dead.sessionsPct, level: friction(r.dead.sessionsPct, 'dead') },
      { label: 'quickback', value: r.quickback.sessionsPct, level: friction(r.quickback.sessionsPct, 'quickback') },
      { label: 'errors', value: err, level: friction(err, 'errors') },
    ];
  }

  protected tone(level: Friction): string {
    return level === 'alta' ? 'text-status-serious-text font-semibold' : level === 'media' ? 'font-medium' : 'text-muted-foreground';
  }

  protected share(sessions: number | null, total: number): string {
    return sessions === null ? '—' : formatPctValue((sessions / total) * 100, 0);
  }

  /** O Clarity não aceita a página no link: copia a URL para colar no filtro do mapa de calor. */
  protected async copyUrl(url: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(url);
      toast.info('Endereço da página copiado', { description: 'No Clarity, cole no campo de URL do mapa de calor.' });
    } catch {
      toast.info('No Clarity, filtre o mapa de calor por esta página.', { description: url });
    }
  }

  protected readonly heatmapsUrl = clarityHeatmapsUrl;
  protected readonly path = pagePath;
  protected readonly split = splitPageUrl;
  protected readonly device = deviceLabel;
  protected readonly int = formatInt;
  protected readonly pct = formatPctValue;
  protected readonly seconds = formatSeconds;
}
