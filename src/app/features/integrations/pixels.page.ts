import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowRight, lucidePencil, lucidePlus, lucideTarget, lucideTrash2, lucideX } from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { firstValueFrom } from 'rxjs';
import type { Funnel, PixelRoute } from '@core/models';
import { IntegrationsApi } from '@core/api-services/integrations.api';
import { type ApiError, toApiError } from '@core/api/api-error';
import { SessionService } from '@core/auth/session.service';
import { ProjectsStore } from '@core/project/projects.store';
import { type PixelCard, groupPixelRoutes, keywordOf, pixelGroupUsage, routingSummary, simulateRouting } from '@domain/pixel-routing';
import { ConfirmService } from '@shared/ui/confirm-dialog';
import { SELECT_CLASS } from '@shared/ui/form';
import { PageHeader } from '@shared/ui/page-header';
import { EmptyState, ErrorState } from '@shared/ui/states';
import { PixelCreateDialog, PixelEditDialog } from './pixel-dialogs';

/** Grupos de pixels da Meta: pixels, condições por palavra-chave e simulador de roteamento. */
@Component({
  selector: 'app-pixels-page',
  imports: [HlmButton, HlmInput, HlmSkeleton, NgIcon, PageHeader, RouterLink, EmptyState, ErrorState],
  providers: [provideIcons({ lucidePlus, lucidePencil, lucideTrash2, lucideTarget, lucideX, lucideArrowRight })],
  host: { class: 'flex flex-col gap-5' },
  template: `
    <app-page-header eyebrow="Integrações" title="Pixels Meta" description="Para cada grupo, um ou mais pixels; cada pixel tem condições (palavras-chave procuradas no utm_campaign).">
      @if (session.can('pixels.create')) {
        <button hlmBtn type="button" (click)="create('')"><ng-icon name="lucidePlus" /> Novo pixel</button>
      }
    </app-page-header>

    <details class="bg-muted/40 rounded-xl border p-4 text-sm">
      <summary class="cursor-pointer font-medium">Como o evento escolhe o pixel</summary>
      <ol class="text-muted-foreground mt-2 list-inside list-decimal space-y-1">
        <li>Se o utm_campaign <strong class="text-foreground">contém</strong> a palavra-chave de uma condição ativa, o evento vai <strong class="text-foreground">só</strong> para esse pixel. Mais de uma casa: vence a primeira cadastrada.</li>
        <li>Se nenhuma casa (ou o utm_campaign vem vazio), vai para <strong class="text-foreground">todos</strong> os pixels ativos do grupo — inclusive os que têm palavra-chave.</li>
        <li>Condição sem palavra-chave: o pixel só recebe no caso "nada casou". Grupo sem pixel ativo: o servidor usa o pixel padrão do .env.</li>
      </ol>
    </details>

    @if (status() === 'error') {
      <div class="rounded-xl border"><app-error-state [error]="error()" (retry)="load()" /></div>
    } @else if (status() === 'loading') {
      <hlm-skeleton class="h-40 w-full rounded-xl" />
      <hlm-skeleton class="h-64 w-full rounded-xl" />
    } @else {
      <!-- Simulador -->
      <section class="bg-card ring-foreground/10 flex flex-col gap-3 rounded-xl p-5 ring-1" aria-labelledby="sim-title">
        <h2 id="sim-title" class="text-base font-semibold">Simulador de roteamento</h2>
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-[14rem_1fr]">
          <label class="flex flex-col gap-1.5 text-sm font-medium">
            Grupo
            <select [class]="selectClass" (change)="simGroup.set($any($event.target).value)">
              @for (g of groupNames(); track g) {
                <option [value]="g" [selected]="g === simGroup()">{{ g }}</option>
              }
            </select>
          </label>
          <label class="flex flex-col gap-1.5 text-sm font-medium">
            utm_campaign
            <input hlmInput class="font-mono" placeholder="RESGATE LUNA CBO 12 | AD 03" [value]="simUtm()" (input)="simUtm.set($any($event.target).value)" />
          </label>
        </div>
        <div class="bg-muted/40 rounded-lg border p-3 text-sm" aria-live="polite" data-testid="sim-result">
          @let r = sim();
          @if (r.kind === 'match') {
            <p>Vai <strong>só</strong> para o pixel <span class="font-mono font-medium">{{ r.route.pixelId }}</span> — o utm_campaign contém "{{ r.keyword }}".</p>
          } @else if (r.kind === 'all') {
            <p>
              {{ r.reason === 'empty' ? 'Sem utm_campaign' : 'Nenhuma palavra-chave contida' }}: vai para <strong>todos</strong> os pixels ativos —
              @for (p of r.pixels; track p.pixelId + p.tokenPreview; let last = $last) {
                <span class="font-mono font-medium">{{ p.pixelId }}</span>{{ last ? '.' : ', ' }}
              }
            </p>
          } @else {
            <p>Nenhum pixel ativo neste grupo: o servidor usa o pixel padrão do .env.</p>
          }
        </div>
      </section>

      @if (!groups().length) {
        <div class="rounded-xl border">
          <app-empty-state icon="lucideTarget" title="Nenhum pixel cadastrado" description="Sem pixels, os eventos vão para o pixel padrão do servidor (.env)." />
        </div>
      }

      @for (g of groups(); track g.group) {
        <section class="bg-card ring-foreground/10 flex flex-col gap-4 rounded-xl p-5 ring-1" [attr.aria-labelledby]="'grp-' + g.group">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="min-w-0">
              <h2 class="font-mono text-base font-semibold" [id]="'grp-' + g.group">{{ g.group }}</h2>
              @if (hasFunnels()) {
                <p class="text-muted-foreground mt-0.5 text-sm">
                  @let u = usage(g.group);
                  @if (u.length) {
                    Usado por
                    @for (p of u; track p.slug; let last = $last) {
                      <a class="text-foreground underline underline-offset-2" [routerLink]="['/p', p.slug, 'configuracoes', 'rastreamento']">{{ p.name }}</a>
                      ({{ p.places.join(', ') }}){{ last ? '' : '; ' }}
                    }
                  } @else {
                    Nenhum projeto aponta para este grupo.
                  }
                </p>
              }
            </div>
            @if (session.can('pixels.create')) {
              <button hlmBtn variant="outline" size="sm" type="button" (click)="create(g.group)"><ng-icon name="lucidePlus" /> Pixel neste grupo</button>
            }
          </div>

          <div class="rounded-lg border p-3">
            <p class="mb-2 text-xs font-medium tracking-wide uppercase">Para onde vai o evento</p>
            @let lines = summary(g.group);
            @if (lines.length) {
              <ol class="flex flex-col gap-1.5 text-sm">
                @for (l of lines; track $index) {
                  <li class="flex flex-wrap items-center gap-x-2">
                    <span [class.text-muted-foreground]="!l.keyword">{{ l.when }}</span>
                    <ng-icon name="lucideArrowRight" class="text-muted-foreground" aria-label="vai para" />
                    <span class="font-mono">{{ l.pixels.join(', ') }}</span>
                  </li>
                }
              </ol>
            } @else {
              <p class="text-muted-foreground text-sm">Nenhum pixel ativo — cai no pixel padrão do .env.</p>
            }
          </div>

          <ul class="flex flex-col gap-3">
            @for (c of g.cards; track c.pixelId) {
              <li class="rounded-lg border">
                <div class="flex flex-wrap items-center gap-x-4 gap-y-1 border-b px-3 py-2">
                  <span class="text-sm">Pixel <span class="font-mono font-medium">{{ c.pixelId }}</span></span>
                  <span class="text-muted-foreground font-mono text-xs">{{ c.tokenPreview }}</span>
                  <span class="rounded-full px-2 py-0.5 text-xs font-medium" [class]="c.active === 'none' ? 'bg-muted text-muted-foreground' : 'bg-status-good/12 text-status-good-text'">
                    {{ c.active === 'all' ? 'Ativo' : c.active === 'some' ? 'Parcial' : 'Desativado' }}
                  </span>
                  @if (c.mixedToken) {
                    <span class="text-status-serious-text text-xs">Tokens diferentes entre as condições — edite para unificar.</span>
                  }
                  <span class="ms-auto flex gap-1">
                    @if (session.can('pixels.edit')) {
                      <button hlmBtn variant="ghost" size="icon-sm" type="button" [attr.aria-label]="'Editar pixel ' + c.pixelId" (click)="edit(c)"><ng-icon name="lucidePencil" /></button>
                    }
                    @if (session.can('pixels.delete')) {
                      <button hlmBtn variant="ghost" size="icon-sm" type="button" class="text-destructive" [attr.aria-label]="'Excluir pixel ' + c.pixelId" (click)="removeCard(c)">
                        <ng-icon name="lucideTrash2" />
                      </button>
                    }
                  </span>
                </div>
                <ul class="divide-y">
                  @for (r of c.routes; track r.id) {
                    <li class="flex items-center gap-2 px-3 py-1.5 text-sm" [class.text-muted-foreground]="!r.isActive">
                      @if (keyword(r); as k) {
                        <span>contém <code class="bg-muted rounded px-1">{{ k }}</code></span>
                      } @else {
                        <span class="italic">sem palavra-chave (recebe quando nada casa)</span>
                      }
                      @if (!r.isActive) {
                        <span class="text-xs">(inativa)</span>
                      }
                      @if (session.can('pixels.delete') && c.routes.length > 1) {
                        <button hlmBtn variant="ghost" size="icon-xs" type="button" class="ms-auto" [attr.aria-label]="'Remover condição ' + (keyword(r) ?? 'sem palavra-chave')" (click)="removeCondition(c, r)">
                          <ng-icon name="lucideX" />
                        </button>
                      }
                    </li>
                  }
                </ul>
                @if (session.can('pixels.create')) {
                  <form class="flex flex-wrap gap-2 border-t px-3 py-2" (submit)="addCondition($event, c)">
                    <label class="sr-only" [for]="'cond-' + c.group + c.pixelId">Nova palavra-chave para o pixel {{ c.pixelId }}</label>
                    <input hlmInput [id]="'cond-' + c.group + c.pixelId" class="h-7 min-w-40 flex-1 text-xs" placeholder="nova palavra-chave (ex.: CASTRA)" [value]="drafts()[c.group + c.pixelId] ?? ''" (input)="setDraft(c, $any($event.target).value)" />
                    <button hlmBtn variant="outline" size="xs" type="submit" [disabled]="!(drafts()[c.group + c.pixelId] ?? '').trim()">Adicionar condição</button>
                  </form>
                }
              </li>
            }
          </ul>
        </section>
      }
    }
  `,
})
export class PixelsPage {
  protected readonly session = inject(SessionService);
  private readonly api = inject(IntegrationsApi);
  private readonly projects = inject(ProjectsStore);
  private readonly dialog = inject(HlmDialogService);
  private readonly confirm = inject(ConfirmService);
  protected readonly selectClass = SELECT_CLASS;

  protected readonly routes = signal<PixelRoute[]>([]);
  protected readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly error = signal<ApiError | null>(null);
  protected readonly drafts = signal<Record<string, string>>({});

  protected readonly groups = computed(() => groupPixelRoutes(this.routes()));
  protected readonly groupNames = computed(() => this.groups().map((g) => g.group));
  private readonly funnels = computed(() => this.projects.items().map((p) => p.funnel).filter((f): f is Funnel => !!f));
  protected readonly hasFunnels = computed(() => this.funnels().length > 0);
  /** Sugestões de grupo: os existentes + as chaves dos projetos. */
  private readonly groupSuggestions = computed(() =>
    [...new Set([...this.groupNames(), ...this.funnels().flatMap((f) => [f.funnelKey, f.leadMatchPixelKey ?? ''])])].filter(Boolean).sort(),
  );

  protected readonly simGroup = linkedSignal(() => this.groupNames()[0] ?? '');
  protected readonly simUtm = signal('');
  protected readonly sim = computed(() => simulateRouting(this.routes(), this.simGroup(), this.simUtm()));

  constructor() {
    void this.load();
    void this.projects.ensureLoaded();
  }

  async load(): Promise<void> {
    if (!this.routes().length) this.status.set('loading');
    try {
      this.routes.set(await firstValueFrom(this.api.pixelRoutes()));
      this.status.set('ready');
    } catch (err) {
      this.error.set(toApiError(err));
      this.status.set('error');
    }
  }

  protected keyword = keywordOf;
  protected usage(group: string) {
    return pixelGroupUsage(this.funnels(), group);
  }
  protected summary(group: string) {
    return routingSummary(this.routes(), group);
  }

  protected setDraft(c: PixelCard, value: string): void {
    this.drafts.update((d) => ({ ...d, [c.group + c.pixelId]: value }));
  }

  protected async create(group: string): Promise<void> {
    const ref = this.dialog.open<boolean, { group: string; groups: string[] }>(PixelCreateDialog, {
      context: { group, groups: this.groupSuggestions() },
      contentClass: 'sm:max-w-lg',
    });
    if (await firstValueFrom(ref.closed$)) {
      toast.success('Pixel criado');
      await this.load();
    }
  }

  protected async edit(card: PixelCard): Promise<void> {
    const ref = this.dialog.open<boolean, { card: PixelCard; groups: string[]; canReveal: boolean }>(PixelEditDialog, {
      context: { card, groups: this.groupSuggestions(), canReveal: this.session.can('pixels.edit') },
      contentClass: 'sm:max-w-md',
    });
    if (await firstValueFrom(ref.closed$)) {
      toast.success('Pixel salvo');
      await this.load();
    }
  }

  protected async addCondition(event: Event, c: PixelCard): Promise<void> {
    event.preventDefault();
    const value = (this.drafts()[c.group + c.pixelId] ?? '').trim();
    if (!value) return;
    try {
      const created = await firstValueFrom(this.api.addConditions(c.routes[0].id, [value]));
      this.setDraft(c, '');
      if (created.length) toast.success(`Condição "${value}" adicionada`);
      else toast.info(`O pixel já tem a condição "${value}".`);
      await this.load();
    } catch (err) {
      toast.error(toApiError(err).message);
    }
  }

  protected async removeCondition(c: PixelCard, r: PixelRoute): Promise<void> {
    const k = keywordOf(r);
    const ok = await this.confirm.ask({
      title: 'Remover condição?',
      description: k ? `O pixel ${c.pixelId} deixa de receber quando o utm_campaign contém "${k}".` : `Remove a condição sem palavra-chave do pixel ${c.pixelId}.`,
      confirmLabel: 'Remover',
      destructive: true,
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.removePixel(r.id));
      await this.load();
    } catch (err) {
      toast.error(toApiError(err).message);
    }
  }

  protected async removeCard(c: PixelCard): Promise<void> {
    const ok = await this.confirm.ask({
      title: `Excluir o pixel ${c.pixelId}?`,
      description: `Remove o pixel do grupo ${c.group} e suas ${c.routes.length} condiç${c.routes.length > 1 ? 'ões' : 'ão'}. Não dá para desfazer.`,
      confirmLabel: 'Excluir pixel',
      destructive: true,
    });
    if (!ok) return;
    try {
      for (const r of c.routes) await firstValueFrom(this.api.removePixel(r.id));
      toast.success('Pixel excluído');
    } catch (err) {
      toast.error(toApiError(err).message);
    }
    await this.load();
  }
}
