import { Component, computed, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCircleCheck, lucideCircleDashed, lucideCircleMinus, lucideClock, lucideExternalLink, lucideEye, lucideTriangleAlert } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import type { SentinelAlert, SentinelLaunch } from '@core/models';
import { formatInstantSp } from '@domain/dates';
import { formatPct } from '@domain/money';
import { launchBadge, milestoneStates, signalLabel } from '@domain/sentinel';

const BADGE_TONES = {
  info: 'bg-muted text-foreground',
  good: 'bg-status-good/12 text-status-good-text',
  warning: 'bg-status-serious/12 text-status-serious-text',
  muted: 'bg-muted text-muted-foreground',
} as const;

/** Um lançamento: selo, monitor da página, referência e a linha do tempo dos marcos. */
@Component({
  selector: 'app-launch-card',
  imports: [NgIcon, HlmButton],
  providers: [provideIcons({ lucideCircleCheck, lucideTriangleAlert, lucideClock, lucideCircleDashed, lucideCircleMinus, lucideExternalLink, lucideEye })],
  host: {
    class: 'bg-card ring-foreground/10 flex flex-col gap-4 rounded-xl p-5 ring-1 scroll-mt-20',
    '[class.ring-2]': 'highlighted()',
    '[class.ring-foreground/40]': 'highlighted()',
    '[attr.id]': "'lancamento-' + launch().id",
  },
  template: `
    @let l = launch();
    <div class="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
      <div class="min-w-0">
        <h3 class="text-base font-semibold break-all">
          <a [href]="l.url" target="_blank" rel="noopener" class="hover:underline">
            {{ l.url }}<span class="sr-only"> (abre a página em nova aba)</span>
            <ng-icon name="lucideExternalLink" class="text-muted-foreground ms-1 align-[-2px] text-[14px]" aria-hidden="true" />
          </a>
        </h3>
        <p class="text-muted-foreground mt-1 text-xs">
          @if (projectName(); as name) {
            <span class="text-foreground font-medium">{{ name }}</span> ·
          }
          {{ l.source === 'auto' ? 'Detectado sozinho no primeiro checkout' : 'Pedido por ' + (l.createdBy ?? 'alguém da equipe') }} · início {{ at(l.startedAt) }}
          @if (l.reference; as r) {
            · referência {{ pct(r.paid / r.checkouts) }} ({{ r.source === 'irmas' ? 'primeiras 24 h das páginas irmãs' : 'projeto, últimos 7 dias' }})
          }
        </p>
      </div>
      <div class="flex shrink-0 flex-wrap items-center gap-2">
        <span class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap" [class]="badgeTone()">
          @if (l.status === 'watching') {
            <ng-icon name="lucideEye" class="text-[13px]" aria-hidden="true" />
          }
          {{ badge().text }}
        </span>
        @if (canEdit() && l.status === 'watching') {
          <button hlmBtn variant="outline" size="sm" type="button" (click)="closeWatch.emit(l)">Encerrar observação</button>
        }
      </div>
    </div>

    @if (l.lastCheck; as c) {
      <p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm" [class.text-status-serious-text]="!c.ok">
        <ng-icon [name]="c.ok ? 'lucideCircleCheck' : 'lucideTriangleAlert'" class="shrink-0 text-[15px]" [class.text-status-good-text]="c.ok" aria-hidden="true" />
        <!-- flex-1: no celular o texto quebra ao lado do ícone, sem deixá-lo sozinho na linha. -->
        <span class="min-w-0 flex-1">
          <strong class="font-medium">{{ c.ok ? 'Página no ar' : 'Página com problema' }}</strong>
          @if (c.ms !== null) {
            · {{ c.ms }} ms
          }
          · conferida {{ l.status === 'watching' ? 'às ' + time(c.checkedAt) : 'em ' + at(c.checkedAt) }}
        </span>
        @if (c.problems.length) {
          <span class="text-muted-foreground w-full text-xs">{{ c.problems.join(' · ') }}</span>
        }
      </p>
    }

    <ol class="grid grid-cols-1 gap-3 lg:grid-cols-4" [attr.aria-label]="'Marcos da observação de ' + l.url">
      @for (m of steps(); track m.key) {
        <li class="flex flex-col gap-1 rounded-lg border p-3 text-sm">
          <div class="flex items-center gap-1.5 font-medium">
            @switch (m.state.kind) {
              @case ('done') {
                @if (m.state.milestone.verdict === 'ok') {
                  <ng-icon name="lucideCircleCheck" class="text-status-good-text" aria-hidden="true" />
                } @else {
                  <ng-icon name="lucideTriangleAlert" class="text-status-serious-text" aria-hidden="true" />
                }
              }
              @case ('next') {
                <ng-icon name="lucideClock" aria-hidden="true" />
              }
              @case ('pending') {
                <ng-icon name="lucideCircleDashed" class="text-muted-foreground" aria-hidden="true" />
              }
              @default {
                <ng-icon name="lucideCircleMinus" class="text-muted-foreground" aria-hidden="true" />
              }
            }
            {{ m.label }}
          </div>
          @switch (m.state.kind) {
            @case ('done') {
              <p [class]="m.state.milestone.verdict === 'ok' ? 'text-status-good-text' : 'text-status-serious-text'">{{ m.state.milestone.summary }}</p>
              @if (m.state.milestone.lines.length) {
                <ul class="text-muted-foreground list-disc ps-4 text-xs">
                  @for (line of m.state.milestone.lines; track $index) {
                    <li>{{ line }}</li>
                  }
                </ul>
              }
            }
            @case ('next') {
              <p>Próximo, às {{ time(m.state.dueAt) }}</p>
              <p class="text-muted-foreground text-xs">{{ m.question }}</p>
            }
            @case ('pending') {
              <p class="text-muted-foreground">Às {{ time(m.state.dueAt) }}</p>
              <p class="text-muted-foreground text-xs">{{ m.question }}</p>
            }
            @default {
              <p class="text-muted-foreground">Não chegou: observação encerrada antes.</p>
            }
          }
        </li>
      }
    </ol>

    @if (alerts().length) {
      <div class="flex flex-col gap-2">
        <h4 class="text-sm font-medium">Alertas desta página</h4>
        <ul class="flex flex-col gap-1.5 text-sm">
          @for (a of alerts(); track a.id) {
            <li class="flex flex-wrap items-center gap-x-2">
              <ng-icon
                [name]="a.status === 'resolved' ? 'lucideCircleCheck' : 'lucideTriangleAlert'"
                [class]="a.status === 'resolved' ? 'text-muted-foreground' : a.severity === 'critical' ? 'text-destructive' : 'text-status-serious-text'"
                aria-hidden="true"
              />
              <span class="font-medium">{{ signal(a.signal) }}</span>
              <span>{{ a.title }}</span>
              <span class="text-muted-foreground text-xs">
                {{ a.status === 'resolved' ? 'resolvido ' + at(a.resolvedAt) : (a.severity === 'critical' ? 'crítico' : 'atenção') + ' desde ' + at(a.openedAt ?? a.firstSeenAt) }}
              </span>
            </li>
          }
        </ul>
      </div>
    }
  `,
})
export class LaunchCard {
  readonly launch = input.required<SentinelLaunch>();
  readonly alerts = input<SentinelAlert[]>([]);
  readonly now = input.required<number>();
  readonly canEdit = input(false);
  readonly highlighted = input(false);
  /** Nome do projeto, quando a lista mistura projetos (sem filtro). */
  readonly projectName = input<string | null>(null);
  readonly closeWatch = output<SentinelLaunch>();

  protected readonly steps = computed(() => milestoneStates(this.launch()));
  protected readonly badge = computed(() => launchBadge(this.launch(), this.now()));
  protected readonly badgeTone = computed(() => BADGE_TONES[this.badge().tone]);

  protected at(value: string | null): string {
    return formatInstantSp(value).slice(0, -3);
  }
  protected time(value: string | number): string {
    return formatInstantSp(new Date(value).toISOString(), true).slice(0, 5);
  }
  protected pct(v: number): string {
    return formatPct(v * 100);
  }
  protected readonly signal = signalLabel;
}
