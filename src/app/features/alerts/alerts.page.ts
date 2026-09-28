import { Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideBellOff, lucideCircleCheck, lucideExternalLink, lucideEye, lucideRadar, lucideRefreshCw, lucideTriangleAlert } from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { HlmToggleGroupImports } from '@spartan-ng/helm/toggle-group';
import { firstValueFrom } from 'rxjs';
import type { SentinelAlert } from '@core/models';
import { SentinelApi } from '@core/api-services/sentinel.api';
import { type ApiError, toApiError } from '@core/api/api-error';
import { SessionService } from '@core/auth/session.service';
import { RUNTIME_CONFIG } from '@core/config/runtime-config';
import { ProjectsStore } from '@core/project/projects.store';
import { SentinelStore } from '@core/sentinel/sentinel.store';
import { formatInstantSp, relativeTime } from '@domain/dates';
import { SIGNAL_LABELS, alertState, closedReasonLabel, isSilenced, scopeLabel, showsRecordsLink, signalLabel, sortAlerts } from '@domain/sentinel';
import { PageHeader } from '@shared/ui/page-header';
import { EmptyState, ErrorState } from '@shared/ui/states';
import { SELECT_INLINE_CLASS } from '@shared/ui/form';

/** A varredura do servidor roda a cada 5 min: perguntar de minuto em minuto basta. */
const REFRESH_MS = 60_000;

const TONE_CLASS = {
  critical: 'bg-destructive/12 text-destructive',
  warning: 'bg-status-serious/15 text-status-serious-text',
  resolved: 'bg-status-good/12 text-status-good-text',
  muted: 'bg-muted text-muted-foreground',
} as const;

type StatusFilter = 'open' | 'resolved' | 'all';

/**
 * Central de alertas (docs/futuro/03 §3): tudo o que a Sentinela abriu, em um
 * lugar, com reconhecer e silenciar. "Abrir investigação" (IA) e "Reenviar
 * envios" ficam para quando o backend tiver §5 e §6.
 */
@Component({
  selector: 'app-alerts-page',
  imports: [HlmButton, HlmSkeleton, HlmToggleGroupImports, NgIcon, RouterLink, PageHeader, EmptyState, ErrorState],
  providers: [provideIcons({ lucideTriangleAlert, lucideCircleCheck, lucideEye, lucideBellOff, lucideRadar, lucideRefreshCw, lucideExternalLink })],
  host: { class: 'flex flex-col gap-5' },
  template: `
    <app-page-header
      title="Central de alertas"
      description="O que a Sentinela encontrou comparando cada projeto com ele mesmo — mesmo dia da semana e horário das 4 semanas anteriores. O que vai também para o Telegram se escolhe em O que vigiar."
    >
      @if (supported) {
        <button hlmBtn variant="outline" type="button" [disabled]="loading()" (click)="load()">
          <ng-icon name="lucideRefreshCw" [class.animate-spin]="loading()" /> Atualizar
        </button>
      }
    </app-page-header>

    @if (!supported) {
      <div class="rounded-xl border">
        <app-empty-state
          icon="lucideRadar"
          title="Sentinela ainda não está no servidor"
          description="O vigia de pagamentos sobe com a atualização do backend (docs/futuro/03). Depois é só ligar a opção sentinel no config.json."
        />
      </div>
    } @else {
      @if (store.off()) {
        <p class="bg-muted/60 rounded-lg px-3 py-2 text-sm" role="note">
          A Sentinela está <strong>desligada</strong>: nada está sendo vigiado agora, então esta lista não cresce. Para ligar, use
          <a class="underline" routerLink="/alertas/vigiar">O que vigiar</a>.
        </p>
      }

      <div class="flex flex-wrap items-end gap-3">
        <div class="flex flex-col gap-1.5 text-sm" role="group" aria-labelledby="al-status">
          <span id="al-status" class="text-muted-foreground text-xs">Situação</span>
          <hlm-toggle-group type="single" variant="outline" size="sm" [value]="status()" (valueChange)="setStatus($any($event))">
            <button hlmToggleGroupItem value="open">Abertos</button>
            <button hlmToggleGroupItem value="resolved">Resolvidos</button>
            <button hlmToggleGroupItem value="all">Todos</button>
          </hlm-toggle-group>
        </div>

        <div class="flex flex-col gap-1.5 text-sm">
          <label for="al-projeto" class="text-muted-foreground text-xs">Projeto</label>
          <!-- [selected] em cada opção: o [value] no <select> chega antes das opções do @for. -->
          <select id="al-projeto" [class]="selectInline" (change)="setProject($any($event.target).value)">
            <option value="" [selected]="!project()">Todos os projetos</option>
            @for (p of projects.sorted(); track p.slug) {
              <option [value]="p.slug" [selected]="p.slug === project()">{{ p.name }}</option>
            }
          </select>
        </div>

        <div class="flex flex-col gap-1.5 text-sm">
          <label for="al-sinal" class="text-muted-foreground text-xs">Tipo de problema</label>
          <select id="al-sinal" [class]="selectInline" (change)="setSignal($any($event.target).value)">
            <option value="" [selected]="!signal()">Todos os tipos</option>
            @for (s of signalOptions; track s.value) {
              <option [value]="s.value" [selected]="s.value === signal()">{{ s.label }}</option>
            }
          </select>
        </div>
      </div>

      @if (error() && alerts()) {
        <app-error-state [compact]="true" [error]="error()" (retry)="load()" />
      }

      @if (!alerts()) {
        @if (error()) {
          <div class="rounded-xl border"><app-error-state [error]="error()" (retry)="load()" /></div>
        } @else {
          <div class="flex flex-col gap-3" aria-busy="true" aria-label="Carregando alertas">
            <hlm-skeleton class="h-24 rounded-xl" />
            <hlm-skeleton class="h-24 rounded-xl" />
            <hlm-skeleton class="h-24 rounded-xl" />
          </div>
        }
      } @else if (!visible().length) {
        <div class="rounded-xl border">
          <app-empty-state
            icon="lucideCircleCheck"
            [title]="status() === 'open' ? 'Nenhum alerta aberto' : 'Nada por aqui'"
            [description]="
              status() === 'open'
                ? 'Nada fora da faixa nos projetos que você vê. Alertas resolvidos ficam na aba Resolvidos.'
                : 'Nenhum alerta com esses filtros. Tente ampliar a situação ou o tipo de problema.'
            "
          />
        </div>
      } @else {
        <ul class="flex flex-col gap-3">
          @for (a of visible(); track a.id) {
            <li class="bg-card flex flex-col gap-2 rounded-xl border p-4" [class.border-destructive!]="state(a).tone === 'critical'">
              <div class="flex flex-wrap items-center gap-2">
                <span class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap" [class]="toneClass(a)">
                  <ng-icon [name]="state(a).tone === 'resolved' ? 'lucideCircleCheck' : 'lucideTriangleAlert'" class="text-[13px]" aria-hidden="true" />
                  {{ state(a).label }}
                </span>
                <span class="text-sm font-semibold">{{ label(a.signal) }}</span>
                @if (scope(a.scope); as sc) {
                  <span class="text-muted-foreground text-xs">· {{ sc }}</span>
                }
                @if (!project()) {
                  <span class="text-muted-foreground text-xs">· {{ projectName(a.slug) }}</span>
                }
              </div>

              <p class="text-sm">{{ a.title }}</p>

              @if (a.details.length) {
                <ul class="text-muted-foreground flex flex-col gap-0.5 text-xs">
                  @for (d of a.details; track d) {
                    <li>{{ d }}</li>
                  }
                </ul>
              }

              <p class="text-muted-foreground text-xs">
                {{ since(a) }}
                @if (a.acknowledgedBy) {
                  · visto por {{ a.acknowledgedBy }}
                }
                @if (silenced(a)) {
                  · silenciado até {{ at(a.silencedUntil) }}
                }
              </p>

              <div class="flex flex-wrap items-center gap-2">
                @if (a.launchId) {
                  <a hlmBtn variant="outline" size="sm" routerLink="/alertas/lancamentos" [queryParams]="{ projeto: a.slug, id: a.launchId }">
                    <ng-icon name="lucideExternalLink" /> Ver o lançamento
                  </a>
                }
                @if (records(a)) {
                  <a hlmBtn variant="outline" size="sm" [routerLink]="['/p', a.slug, 'doacoes']"><ng-icon name="lucideExternalLink" /> Ver doações</a>
                }
                @if (canEdit() && a.status === 'open') {
                  @if (!a.acknowledgedAt) {
                    <button hlmBtn variant="outline" size="sm" type="button" [disabled]="busy() === a.id" (click)="ack(a)">
                      <ng-icon name="lucideEye" /> Vi
                    </button>
                  }
                  <span class="text-muted-foreground text-xs">Silenciar:</span>
                  @for (h of silenceHours; track h) {
                    <button
                      hlmBtn
                      variant="ghost"
                      size="sm"
                      type="button"
                      [disabled]="busy() === a.id"
                      [attr.aria-label]="'Silenciar ' + label(a.signal) + ' por ' + h + ' horas'"
                      (click)="silence(a, h)"
                    >
                      <ng-icon name="lucideBellOff" /> {{ h }} h
                    </button>
                  }
                }
              </div>
            </li>
          }
        </ul>
      }
    }
  `,
})
export class AlertsPage {
  /** Filtros na URL: ?projeto=&situacao=&sinal= */
  readonly projeto = input<string>();
  readonly situacao = input<string>();
  readonly sinal = input<string>();

  private readonly api = inject(SentinelApi);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);
  protected readonly projects = inject(ProjectsStore);
  protected readonly store = inject(SentinelStore);
  /** A permissão já é do guard da rota; aqui só o backend pode faltar. */
  protected readonly supported = inject(RUNTIME_CONFIG).features.sentinel;
  protected readonly selectInline = SELECT_INLINE_CLASS;
  protected readonly silenceHours = [1, 6, 24] as const;
  protected readonly signalOptions = Object.entries(SIGNAL_LABELS).map(([value, label]) => ({ value, label }));

  protected readonly alerts = signal<SentinelAlert[] | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<ApiError | null>(null);
  protected readonly busy = signal<number | null>(null);
  private readonly now = signal(Date.now());

  protected readonly canEdit = computed(() => this.session.can('alertas.edit'));
  protected readonly project = computed(() => this.projeto() ?? null);
  protected readonly signal = computed(() => this.sinal() ?? null);
  protected readonly status = computed<StatusFilter>(() => {
    const s = this.situacao();
    return s === 'resolved' || s === 'all' ? s : 'open';
  });

  /** O sinal é filtrado no navegador: a rota do backend não recebe `signal`. */
  protected readonly visible = computed(() => {
    const list = (this.alerts() ?? []).filter((a) => !this.signal() || a.signal === this.signal());
    return sortAlerts(list, this.now());
  });

  private seq = 0;

  constructor() {
    if (!this.supported) return;
    // Projeto e situação vão ao backend: a mudança na URL refaz a busca.
    // O tipo de problema é filtrado aqui, então não entra neste efeito.
    effect(() => {
      const key = `${this.project() ?? ''}|${this.status()}`;
      if (key === this.lastQuery) return;
      this.lastQuery = key;
      untracked(() => void this.load());
    });
    const timer = setInterval(() => {
      this.now.set(Date.now());
      if (!this.loading()) void this.load();
    }, REFRESH_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  private lastQuery = '';

  protected setStatus(value: string): void {
    void this.router.navigate([], { queryParams: { situacao: value === 'open' ? null : value }, queryParamsHandling: 'merge' });
  }

  protected setProject(slug: string): void {
    void this.router.navigate([], { queryParams: { projeto: slug || null }, queryParamsHandling: 'merge' });
  }

  protected setSignal(value: string): void {
    void this.router.navigate([], { queryParams: { sinal: value || null }, queryParamsHandling: 'merge' });
  }

  protected async load(): Promise<void> {
    const id = ++this.seq;
    this.loading.set(true);
    this.error.set(null);
    try {
      const list = await firstValueFrom(this.api.alerts({ slug: this.project() ?? undefined, status: this.status(), limit: 200 }));
      if (id !== this.seq) return;
      this.alerts.set(list);
      this.now.set(Date.now());
    } catch (err) {
      if (id === this.seq) this.error.set(toApiError(err));
    } finally {
      if (id === this.seq) this.loading.set(false);
    }
  }

  protected async ack(a: SentinelAlert): Promise<void> {
    await this.mutate(a, this.api.ack(a.id), 'Alerta marcado como visto');
  }

  protected async silence(a: SentinelAlert, hours: 1 | 6 | 24): Promise<void> {
    await this.mutate(a, this.api.silence(a.id, hours), `Silenciado por ${hours} h`);
  }

  private async mutate(a: SentinelAlert, call: ReturnType<SentinelApi['ack']>, done: string): Promise<void> {
    this.busy.set(a.id);
    try {
      const updated = await firstValueFrom(call);
      this.alerts.update((list) => (list ?? []).map((x) => (x.id === updated.id ? updated : x)));
      toast.success(done);
      void this.store.refresh();
    } catch (err) {
      toast.error(toApiError(err).message);
    } finally {
      this.busy.set(null);
    }
  }

  protected state(a: SentinelAlert) {
    return alertState(a, this.now());
  }

  protected toneClass(a: SentinelAlert): string {
    return TONE_CLASS[this.state(a).tone];
  }

  protected silenced(a: SentinelAlert): boolean {
    return isSilenced(a, this.now());
  }

  protected records(a: SentinelAlert): boolean {
    return showsRecordsLink(a);
  }

  protected label(signal: string): string {
    return signalLabel(signal);
  }

  protected scope(scope: string): string | null {
    return scopeLabel(scope);
  }

  protected at(value: string | null): string {
    return formatInstantSp(value, true);
  }

  protected projectName(slug: string): string {
    if (slug === '*') return 'API do backend';
    return this.projects.items().find((p) => p.slug === slug)?.name ?? slug;
  }

  protected since(a: SentinelAlert): string {
    const at = relativeTime(new Date(a.resolvedAt ?? a.lastSeenAt).getTime(), this.now());
    const reason = closedReasonLabel(a.closedReason);
    if (a.status === 'resolved' && reason) return `Encerrado ${at} · ${reason}`;
    if (a.status === 'resolved') return `Resolvido ${at}`;
    return `Aberto ${relativeTime(new Date(a.openedAt ?? a.firstSeenAt).getTime(), this.now())}`;
  }
}
