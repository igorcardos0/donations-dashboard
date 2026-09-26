import { Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucidePlus, lucideRadar, lucideRefreshCw } from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { firstValueFrom } from 'rxjs';
import type { SentinelAlert, SentinelLaunch } from '@core/models';
import { SentinelApi } from '@core/api-services/sentinel.api';
import { type ApiError, toApiError } from '@core/api/api-error';
import { SessionService } from '@core/auth/session.service';
import { RUNTIME_CONFIG } from '@core/config/runtime-config';
import { ProjectContext } from '@core/project/project-context';
import { ConfirmService } from '@shared/ui/confirm-dialog';
import { PageHeader } from '@shared/ui/page-header';
import { EmptyState, ErrorState } from '@shared/ui/states';
import { LaunchCard } from './launch-card';
import { LaunchDialog } from './launch-dialog';
import { SentinelSwitch } from './sentinel-switch';

/** Com lançamento em observação, relê a cada minuto (o servidor anda a cada 1 min). */
const REFRESH_MS = 60_000;

/**
 * Modo lançamento (docs/futuro/03 §2): páginas novas em observação por 24 h,
 * com o monitor da página e os pareceres de 15 min, 1 h, 6 h e 24 h.
 */
@Component({
  selector: 'app-launches-page',
  imports: [HlmButton, HlmSkeleton, NgIcon, PageHeader, EmptyState, ErrorState, LaunchCard, SentinelSwitch],
  providers: [provideIcons({ lucidePlus, lucideRefreshCw, lucideRadar })],
  host: { class: 'flex flex-col gap-5' },
  template: `
    <app-page-header
      title="Lançamentos em observação"
      description="Toda página nova fica 24 h em observação: o painel confere se ela está no ar a cada 2 minutos, compara as doações com as primeiras 24 h das páginas irmãs e dá um parecer em 15 min, 1 h, 6 h e 24 h. Os avisos também saem no Telegram."
    >
      @if (supported) {
        <button hlmBtn variant="outline" type="button" [disabled]="loading()" (click)="load()">
          <ng-icon name="lucideRefreshCw" [class.animate-spin]="loading()" /> Atualizar
        </button>
        @if (canEdit()) {
          <button hlmBtn type="button" (click)="startLaunch()"><ng-icon name="lucidePlus" /> Monitorar lançamento</button>
        }
      }
    </app-page-header>

    @if (!supported) {
      <div class="rounded-xl border">
        <app-empty-state
          icon="lucideRadar"
          title="Sentinela ainda não está no servidor"
          description="O vigia de pagamentos e o modo lançamento sobem com a atualização do backend (docs/futuro/03). Depois é só ligar a opção sentinel no config.json."
        />
      </div>
    } @else {
      @if (ctx.slug(); as slug) {
        <app-sentinel-switch [slug]="slug" [projectName]="projectName()" (changed)="refreshStatus()" />
      }
      @if (enabled() === false) {
        <p class="bg-muted/60 rounded-lg px-3 py-2 text-sm" role="note">
          A Sentinela está <strong>desligada</strong>: nada está sendo vigiado agora. Lançamentos pedidos aqui só começam quando ela for ligada.
        </p>
      }
      @if (error() && launches()) {
        <app-error-state [compact]="true" [error]="error()" (retry)="load()" />
      }
      @if (!launches()) {
        @if (error()) {
          <div class="rounded-xl border"><app-error-state [error]="error()" (retry)="load()" /></div>
        } @else {
          <div class="flex flex-col gap-4" aria-busy="true" aria-label="Carregando lançamentos">
            <hlm-skeleton class="h-48 rounded-xl" />
            <hlm-skeleton class="h-48 rounded-xl" />
          </div>
        }
      } @else if (!launches()!.length) {
        <div class="rounded-xl border">
          <app-empty-state
            icon="lucideRadar"
            title="Nenhum lançamento ainda"
            description="Páginas novas entram sozinhas em observação no primeiro checkout. Para acompanhar uma página antes disso, use Monitorar lançamento."
          />
        </div>
      } @else {
        <section class="flex flex-col gap-4" aria-labelledby="ln-watching">
          <h2 id="ln-watching" class="text-base font-semibold">Em observação ({{ watching().length }})</h2>
          @for (l of watching(); track l.id) {
            <app-launch-card [launch]="l" [alerts]="alertsFor(l.id)" [now]="now()" [canEdit]="canEdit()" [highlighted]="l.id === selectedId()" (closeWatch)="close($event)" />
          } @empty {
            <p class="text-muted-foreground text-sm">Nenhuma página em observação agora.</p>
          }
        </section>
        @if (finished().length) {
          <section class="flex flex-col gap-4" aria-labelledby="ln-done">
            <h2 id="ln-done" class="text-base font-semibold">Encerrados</h2>
            @for (l of finished(); track l.id) {
              <app-launch-card [launch]="l" [alerts]="alertsFor(l.id)" [now]="now()" [highlighted]="l.id === selectedId()" />
            }
          </section>
        }
      }
    }
  `,
})
export class LaunchesPage {
  /** ?id= (link do aviso no Telegram): destaca e rola até o lançamento. */
  readonly id = input<string>();

  private readonly api = inject(SentinelApi);
  protected readonly ctx = inject(ProjectContext);
  private readonly session = inject(SessionService);
  private readonly dialog = inject(HlmDialogService);
  private readonly confirm = inject(ConfirmService);
  protected readonly supported = inject(RUNTIME_CONFIG).features.sentinel;

  protected readonly launches = signal<SentinelLaunch[] | null>(null);
  private readonly alerts = signal<SentinelAlert[]>([]);
  protected readonly enabled = signal<boolean | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<ApiError | null>(null);
  protected readonly now = signal(Date.now());

  protected readonly canEdit = computed(() => this.session.can('alertas.edit'));
  protected readonly projectName = computed(() => this.ctx.project()?.name ?? 'este projeto');
  protected readonly selectedId = computed(() => Number(this.id()) || null);
  protected readonly watching = computed(() => (this.launches() ?? []).filter((l) => l.status === 'watching'));
  protected readonly finished = computed(() => (this.launches() ?? []).filter((l) => l.status !== 'watching'));
  private seq = 0;

  constructor() {
    effect(() => {
      const slug = this.ctx.slug();
      if (slug && this.supported) untracked(() => void this.load());
    });
    if (this.supported) {
      void this.refreshStatus();
      const timer = setInterval(() => {
        this.now.set(Date.now());
        if (this.watching().length && !this.loading()) void this.load();
      }, REFRESH_MS);
      inject(DestroyRef).onDestroy(() => clearInterval(timer));
    }
    // Chegou pelo link do aviso: rola até o lançamento depois de desenhar (uma vez).
    let scrolled = false;
    effect(() => {
      const id = this.selectedId();
      if (scrolled || !id || !this.launches()) return;
      scrolled = true;
      setTimeout(() => document.getElementById(`lancamento-${id}`)?.scrollIntoView({ block: 'start' }));
    });
  }

  /** Relê o farol depois de mexer no interruptor (a faixa "desligada" acompanha). */
  protected async refreshStatus(): Promise<void> {
    try {
      const s = await firstValueFrom(this.api.status());
      this.enabled.set(s.enabled);
    } catch {
      // O farol é acessório: a lista de lançamentos já mostra o erro.
    }
  }

  protected alertsFor(launchId: number): SentinelAlert[] {
    return this.alerts().filter((a) => a.launchId === launchId);
  }

  protected async load(): Promise<void> {
    const slug = this.ctx.slug();
    if (!slug) return;
    const id = ++this.seq;
    this.loading.set(true);
    this.error.set(null);
    try {
      const [launches, alerts] = await Promise.all([
        firstValueFrom(this.api.launches({ slug, status: 'all' })),
        firstValueFrom(this.api.alerts({ slug, status: 'all', limit: 200 })),
      ]);
      if (id !== this.seq || this.ctx.slug() !== slug) return;
      this.launches.set(launches);
      this.alerts.set(alerts.filter((a) => a.launchId !== null));
      this.now.set(Date.now());
    } catch (err) {
      if (id === this.seq) this.error.set(toApiError(err));
    } finally {
      if (id === this.seq) this.loading.set(false);
    }
  }

  protected async startLaunch(): Promise<void> {
    const slug = this.ctx.slug();
    if (!slug) return;
    const ref = this.dialog.open<SentinelLaunch | undefined, { slug: string }>(LaunchDialog, { context: { slug }, contentClass: 'sm:max-w-lg' });
    const created = await firstValueFrom(ref.closed$);
    if (!created) return;
    toast.success('Página em observação por 24 h', { description: created.url });
    await this.load();
  }

  protected async close(l: SentinelLaunch): Promise<void> {
    const go = await this.confirm.ask({
      title: 'Encerrar a observação?',
      description: `${l.url} deixa de ser vigiada como lançamento agora. Os marcos que faltam não serão avaliados; o vigia normal do projeto continua.`,
      confirmLabel: 'Encerrar',
    });
    if (!go) return;
    try {
      await firstValueFrom(this.api.closeLaunch(l.id));
      toast.success('Observação encerrada');
      await this.load();
    } catch (err) {
      toast.error(toApiError(err).message);
    }
  }
}
