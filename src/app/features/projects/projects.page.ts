import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowRight, lucideCircleCheck, lucideCircleMinus, lucidePlus, lucideSearch, lucideSettings } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { HlmSwitch } from '@spartan-ng/helm/switch';
import { catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { toObservable } from '@angular/core/rxjs-interop';
import type { Funnel, RecordsSummary } from '@core/models';
import { RecordsApi } from '@core/api-services/records.api';
import { SessionService } from '@core/auth/session.service';
import { type ProjectItem, ProjectsStore } from '@core/project/projects.store';
import { todaySp } from '@domain/dates';
import { formatInt, formatMoney } from '@domain/money';
import { resolveModules } from '@domain/project-modules';
import { PageHeader } from '@shared/ui/page-header';
import { EmptyState, ErrorState } from '@shared/ui/states';

const PROVIDER_LABELS: Record<string, string> = {
  infopago: 'InfoPago (Pix)',
  woovi: 'Woovi (Pix)',
  iugu: 'Iugu',
};

/** Lista de projetos — o formulário gigante do painel antigo vira assistente + configurações por seção. */
@Component({
  selector: 'app-projects-page',
  imports: [PageHeader, HlmButton, HlmSkeleton, HlmSwitch, NgIcon, RouterLink, EmptyState, ErrorState],
  providers: [provideIcons({ lucidePlus, lucideSearch, lucideArrowRight, lucideSettings, lucideCircleCheck, lucideCircleMinus })],
  host: { class: 'flex flex-col gap-5' },
  template: `
    <app-page-header title="Projetos" description="Campanhas e abrigos. Clique num projeto para abrir a visão geral.">
      @if (session.can('abrigos.create')) {
        <a hlmBtn routerLink="/projetos/novo"><ng-icon name="lucidePlus" /> Novo projeto</a>
      }
    </app-page-header>

    <div class="flex flex-wrap items-center gap-3">
      <div class="relative min-w-[14rem] flex-1 sm:max-w-sm">
        <ng-icon name="lucideSearch" class="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2" />
        <input
          type="search"
          class="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 dark:bg-input/30 h-8 w-full rounded-lg border ps-8 text-sm outline-none focus-visible:ring-3"
          placeholder="Buscar por nome ou identificador"
          aria-label="Buscar projetos"
          [value]="query()"
          (input)="query.set($any($event.target).value)"
        />
      </div>
      <label class="text-muted-foreground flex items-center gap-2 text-sm">
        <hlm-switch [checked]="showInactive()" (checkedChange)="showInactive.set(!!$event)" ariaLabel="Mostrar inativos" />
        Mostrar inativos ({{ inactiveCount() }})
      </label>
    </div>

    @if (store.status() === 'error') {
      <div class="rounded-xl border"><app-error-state [error]="store.error()" (retry)="store.load()" /></div>
    } @else if (store.status() !== 'ready') {
      <div class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        @for (i of [1, 2, 3]; track i) {
          <hlm-skeleton class="h-44 rounded-xl" />
        }
      </div>
    } @else if (!visible().length) {
      <div class="rounded-xl border">
        <app-empty-state title="Nenhum projeto encontrado" [description]="query() ? 'Tente outro termo de busca.' : 'Crie o primeiro projeto para começar a receber doações.'" />
      </div>
    } @else {
      <ul class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        @for (p of visible(); track p.slug) {
          <li
            class="bg-card text-card-foreground ring-foreground/10 hover:ring-foreground/25 group relative flex cursor-pointer flex-col gap-4 rounded-xl p-5 ring-1 transition-shadow"
            [class.opacity-70]="!p.isActive"
            (click)="open(p)"
          >
            <div class="flex items-start gap-3">
              <span class="bg-muted flex size-10 shrink-0 items-center justify-center rounded-lg text-sm font-semibold">{{ initials(p.name) }}</span>
              <div class="min-w-0 flex-1">
                <a class="block truncate font-medium outline-none after:absolute after:inset-0 focus-visible:underline" [routerLink]="['/p', p.slug, 'visao-geral']" (click)="$event.stopPropagation()">{{ p.name }}</a>
                <p class="text-muted-foreground truncate font-mono text-xs">{{ p.slug }}</p>
              </div>
              <span
                class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium"
                [class]="p.isActive ? 'bg-status-good/12 text-status-good-text' : 'bg-muted text-muted-foreground'"
              >
                <ng-icon [name]="p.isActive ? 'lucideCircleCheck' : 'lucideCircleMinus'" class="text-[12px]" />{{ p.isActive ? 'Ativo' : 'Inativo' }}
              </span>
            </div>

            <dl class="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <div>
                <dt class="text-muted-foreground text-xs">Hoje</dt>
                <dd class="tabular font-medium">
                  @if (today()?.[p.slug]; as t) {
                    {{ money(t.paidValue, t.currency) }} <span class="text-muted-foreground text-xs font-normal">· {{ int(t.paidCount) }} doações</span>
                  } @else if (today() === undefined) {
                    <hlm-skeleton class="h-4 w-24" />
                  } @else {
                    —
                  }
                </dd>
              </div>
              <div>
                <dt class="text-muted-foreground text-xs">Meio de pagamento</dt>
                <dd>{{ provider(p.funnel) }}</dd>
              </div>
              <div>
                <dt class="text-muted-foreground text-xs">Região · tipo</dt>
                <dd>{{ p.region === 'US' ? 'EUA (GiveWP, USD)' : 'Brasil (Pix)' }} · {{ kind(p.funnel) }}</dd>
              </div>
              <div>
                <dt class="text-muted-foreground text-xs">Envios</dt>
                <dd class="flex gap-2 text-xs">
                  <span [class]="p.funnel?.utmifyEnabled ? 'text-status-good-text' : 'text-muted-foreground'">{{ p.funnel?.utmifyEnabled ? '✓' : '—' }} Utmify</span>
                  <span [class]="p.funnel?.capiEnabled ? 'text-status-good-text' : 'text-muted-foreground'">{{ p.funnel?.capiEnabled ? '✓' : '—' }} Meta</span>
                </dd>
              </div>
            </dl>

            @if (modulesLabel(p.funnel); as m) {
              <p class="text-muted-foreground text-xs">Módulos: {{ m }}</p>
            }

            <div class="relative z-10 mt-auto flex gap-2 border-t pt-3">
              <a hlmBtn variant="outline" size="sm" [routerLink]="['/p', p.slug, 'doacoes']" (click)="$event.stopPropagation()">Doações</a>
              @if (session.can('abrigos.view')) {
                <a hlmBtn variant="ghost" size="sm" [routerLink]="['/p', p.slug, 'configuracoes']" (click)="$event.stopPropagation()">
                  <ng-icon name="lucideSettings" /> Configurar
                </a>
              }
              <ng-icon name="lucideArrowRight" class="text-muted-foreground ms-auto self-center opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />
            </div>
          </li>
        }
      </ul>
    }
  `,
})
export class ProjectsPage {
  protected readonly store = inject(ProjectsStore);
  protected readonly session = inject(SessionService);
  private readonly api = inject(RecordsApi);
  private readonly router = inject(Router);

  protected readonly query = signal('');
  protected readonly showInactive = signal(false);
  protected readonly inactiveCount = computed(() => this.store.items().filter((p) => !p.isActive).length);

  protected readonly visible = computed(() => {
    const q = this.query().trim().toLowerCase();
    return this.store
      .sorted()
      .filter((p) => this.showInactive() || p.isActive)
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.slug.includes(q));
  });

  /** Arrecadado de hoje por projeto (uma consulta leve por projeto ativo). */
  protected readonly today = toSignal(
    toObservable(computed(() => this.store.items().filter((p) => p.isActive).map((p) => p.slug))).pipe(
      switchMap((slugs) => {
        if (!slugs.length) return of({} as Record<string, RecordsSummary>);
        const day = todaySp(Date.now());
        return forkJoin(
          slugs.map((slug) =>
            this.api.query(slug, { page: 1, pageSize: 1, includeFacets: false, dataFrom: day, dataTo: day }).pipe(
              map((r) => [slug, r.summary] as const),
              catchError(() => of([slug, null] as const)),
            ),
          ),
        ).pipe(map((pairs) => Object.fromEntries(pairs.filter(([, s]) => s)) as Record<string, RecordsSummary>));
      }),
    ),
  );

  protected open(p: ProjectItem): void {
    void this.router.navigate(['/p', p.slug, 'visao-geral']);
  }

  protected initials(name: string): string {
    return name
      .split(/\s+/)
      .filter((w) => w.length > 2)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join('');
  }

  protected provider(f: Funnel | null): string {
    if (!f) return '—';
    if (f.donationRegionUs) return 'GiveWP (cartão)';
    return PROVIDER_LABELS[f.webhookProvider] ?? f.webhookProvider;
  }

  protected kind(f: Funnel | null): string {
    return f?.kind === 'infopago_storage' ? 'só armazenar' : 'completo';
  }

  protected modulesLabel(f: Funnel | null): string {
    if (!f) return '';
    const m = resolveModules(f);
    return [
      m.recordViews === 'campaign_split' ? 'visões de campanha' : null,
      m.manualPaymentConfirmation ? 'conferência manual' : null,
      m.manualRecords ? 'registros manuais' : null,
      m.appAttribution ? 'atribuição do app' : null,
    ]
      .filter(Boolean)
      .join(', ');
  }

  protected int = formatInt;
  protected money = (v: number, c: string) => formatMoney(v, c);
}
