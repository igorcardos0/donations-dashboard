import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCircleCheck, lucideCircleMinus, lucideKeyRound, lucidePencil, lucidePlus, lucideTrash2 } from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { firstValueFrom } from 'rxjs';
import type { Funnel, UtmifyToken } from '@core/models';
import { IntegrationsApi } from '@core/api-services/integrations.api';
import { type ApiError, toApiError } from '@core/api/api-error';
import { SessionService } from '@core/auth/session.service';
import { RUNTIME_CONFIG } from '@core/config/runtime-config';
import { ProjectsStore } from '@core/project/projects.store';
import { type Usage, tokenUsage } from '@domain/pixel-routing';
import { ConfirmService } from '@shared/ui/confirm-dialog';
import { PageHeader } from '@shared/ui/page-header';
import { EmptyState, ErrorState } from '@shared/ui/states';
import { TokenDialog } from './token-dialog';

/** Biblioteca de tokens da Utmify, com os projetos que usam cada um. */
@Component({
  selector: 'app-tokens-page',
  imports: [HlmButton, HlmSkeleton, NgIcon, PageHeader, RouterLink, EmptyState, ErrorState],
  providers: [provideIcons({ lucidePlus, lucidePencil, lucideTrash2, lucideKeyRound, lucideCircleCheck, lucideCircleMinus })],
  host: { class: 'flex flex-col gap-5' },
  template: `
    <app-page-header
      eyebrow="Integrações"
      title="Tokens Utmify"
      description="Cadastre cada token uma vez e escolha pelo apelido nas Configurações dos projetos. Trocar o token aqui vale para todos que o usam."
    >
      @if (session.can('tokens.create')) {
        <button hlmBtn type="button" (click)="edit(null)"><ng-icon name="lucidePlus" /> Novo token</button>
      }
    </app-page-header>

    @if (status() === 'error') {
      <div class="rounded-xl border"><app-error-state [error]="error()" (retry)="load()" /></div>
    } @else if (status() === 'loading') {
      <hlm-skeleton class="h-48 w-full rounded-xl" />
    } @else if (!tokens().length) {
      <div class="rounded-xl border">
        <app-empty-state icon="lucideKeyRound" title="Nenhum token cadastrado" description="Crie o primeiro token para ligar os projetos à Utmify." />
      </div>
    } @else {
      <div class="ring-foreground/10 relative hidden overflow-x-auto rounded-xl ring-1 md:block">
        <table class="w-full text-sm">
          <caption class="sr-only">Tokens da Utmify</caption>
          <thead class="bg-muted/40">
            <tr class="text-muted-foreground text-left text-xs">
              <th scope="col" class="px-4 py-2.5 font-medium">Apelido</th>
              <th scope="col" class="px-4 py-2.5 font-medium">Token</th>
              <th scope="col" class="px-4 py-2.5 font-medium">Status</th>
              @if (hasFunnels()) {
                <th scope="col" class="px-4 py-2.5 font-medium">Usado por</th>
              }
              <th scope="col" class="px-4 py-2.5"><span class="sr-only">Ações</span></th>
            </tr>
          </thead>
          <tbody>
            @for (t of tokens(); track t.id) {
              <tr class="border-t align-top">
                <th scope="row" class="px-4 py-3 text-left font-medium">{{ t.label }}</th>
                <td class="px-4 py-3 font-mono text-xs">{{ t.tokenPreview }}</td>
                <td class="px-4 py-3">
                  <span class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium" [class]="t.isActive ? 'bg-status-good/12 text-status-good-text' : 'bg-muted text-muted-foreground'">
                    <ng-icon [name]="t.isActive ? 'lucideCircleCheck' : 'lucideCircleMinus'" class="text-[12px]" aria-hidden="true" />{{ t.isActive ? 'Ativo' : 'Desativado' }}
                  </span>
                </td>
                @if (hasFunnels()) {
                  <td class="px-4 py-3">
                    @let u = usage().get(t.id) ?? [];
                    @if (u.length) {
                      <ul class="flex flex-col gap-1">
                        @for (p of u; track p.slug) {
                          <li>
                            <a class="font-medium underline underline-offset-2" [routerLink]="['/p', p.slug, 'configuracoes', 'rastreamento']">{{ p.name }}</a>
                            <span class="text-muted-foreground text-xs"> · {{ p.places.join(', ') }}</span>
                          </li>
                        }
                      </ul>
                    } @else {
                      <span class="text-muted-foreground">Nenhum projeto</span>
                    }
                  </td>
                }
                <td class="px-4 py-3">
                  <div class="flex justify-end gap-1">
                    @if (session.can('tokens.edit')) {
                      <button hlmBtn variant="ghost" size="icon-sm" type="button" [attr.aria-label]="'Editar ' + t.label" (click)="edit(t)"><ng-icon name="lucidePencil" /></button>
                    }
                    @if (session.can('tokens.delete')) {
                      <button hlmBtn variant="ghost" size="icon-sm" type="button" class="text-destructive" [attr.aria-label]="'Excluir ' + t.label" (click)="remove(t)">
                        <ng-icon name="lucideTrash2" />
                      </button>
                    }
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>

      <!-- Celular: um card por token (na tabela, o "Usado por" espremia as outras colunas). -->
      <ul class="flex flex-col gap-3 md:hidden">
        @for (t of tokens(); track t.id) {
          <li class="bg-card ring-foreground/10 flex flex-col gap-3 rounded-xl p-4 text-sm ring-1">
            <div class="flex items-start gap-3">
              <div class="min-w-0 flex-1">
                <p class="font-medium break-words">{{ t.label }}</p>
                <p class="text-muted-foreground font-mono text-xs">{{ t.tokenPreview }}</p>
              </div>
              <span class="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium" [class]="t.isActive ? 'bg-status-good/12 text-status-good-text' : 'bg-muted text-muted-foreground'">
                <ng-icon [name]="t.isActive ? 'lucideCircleCheck' : 'lucideCircleMinus'" class="text-[12px]" aria-hidden="true" />{{ t.isActive ? 'Ativo' : 'Desativado' }}
              </span>
            </div>
            @if (hasFunnels()) {
              @let u = usage().get(t.id) ?? [];
              <div>
                <p class="text-muted-foreground mb-1 text-xs">Usado por</p>
                @if (u.length) {
                  <ul class="flex flex-col gap-1">
                    @for (p of u; track p.slug) {
                      <li>
                        <a class="font-medium underline underline-offset-2" [routerLink]="['/p', p.slug, 'configuracoes', 'rastreamento']">{{ p.name }}</a>
                        <span class="text-muted-foreground text-xs"> · {{ p.places.join(', ') }}</span>
                      </li>
                    }
                  </ul>
                } @else {
                  <span class="text-muted-foreground">Nenhum projeto</span>
                }
              </div>
            }
            @if (session.can('tokens.edit') || session.can('tokens.delete')) {
              <div class="flex flex-wrap gap-2 border-t pt-3">
                @if (session.can('tokens.edit')) {
                  <button hlmBtn variant="outline" size="sm" type="button" [attr.aria-label]="'Editar ' + t.label" (click)="edit(t)"><ng-icon name="lucidePencil" /> Editar</button>
                }
                @if (session.can('tokens.delete')) {
                  <button hlmBtn variant="ghost" size="sm" type="button" class="text-destructive" [attr.aria-label]="'Excluir ' + t.label" (click)="remove(t)">
                    <ng-icon name="lucideTrash2" /> Excluir
                  </button>
                }
              </div>
            }
          </li>
        }
      </ul>
      @if (hasFunnels() && !serverUsageLoaded()) {
        <p class="text-muted-foreground text-xs">"Usado por" considera o padrão e os cenários de cada projeto; configurações por domínio e por página não entram.</p>
      }
    }
  `,
})
export class TokensPage {
  protected readonly session = inject(SessionService);
  private readonly api = inject(IntegrationsApi);
  private readonly projects = inject(ProjectsStore);
  private readonly dialog = inject(HlmDialogService);
  private readonly confirm = inject(ConfirmService);

  protected readonly tokens = signal<UtmifyToken[]>([]);
  protected readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly error = signal<ApiError | null>(null);

  private readonly funnels = computed(() => this.projects.items().map((p) => p.funnel).filter((f): f is Funnel => !!f));
  protected readonly hasFunnels = computed(() => !!this.serverUsage() || this.funnels().length > 0);
  /** "Usado por" do servidor (inclui domínio e página) quando disponível; senão, calculado aqui. */
  private readonly serverUsage = signal<Map<number, Usage[]> | null>(null);
  protected readonly serverUsageLoaded = computed(() => !!this.serverUsage());
  private readonly useServerUsage = inject(RUNTIME_CONFIG).features.tokenUsage;
  protected readonly usage = computed(
    () => this.serverUsage() ?? new Map<number, Usage[]>(this.tokens().map((t) => [t.id, tokenUsage(this.funnels(), t.id)])),
  );

  constructor() {
    void this.load();
    void this.projects.ensureLoaded();
  }

  async load(): Promise<void> {
    this.status.set('loading');
    try {
      const tokens = await firstValueFrom(this.api.utmifyTokens());
      this.tokens.set(tokens);
      this.status.set('ready');
      if (this.useServerUsage) void this.loadUsage(tokens);
    } catch (err) {
      this.error.set(toApiError(err));
      this.status.set('error');
    }
  }

  private async loadUsage(tokens: UtmifyToken[]): Promise<void> {
    try {
      const lists = await Promise.all(tokens.map((t) => firstValueFrom(this.api.tokenUsage(t.id))));
      this.serverUsage.set(new Map(tokens.map((t, i) => [t.id, lists[i]])));
    } catch {
      this.serverUsage.set(null); // fica o cálculo local
    }
  }

  protected async edit(token: UtmifyToken | null): Promise<void> {
    const ref = this.dialog.open<UtmifyToken | undefined, { token: UtmifyToken | null }>(TokenDialog, {
      context: { token },
      contentClass: 'sm:max-w-md',
    });
    const saved = await firstValueFrom(ref.closed$);
    if (!saved) return;
    toast.success(token ? 'Token salvo' : 'Token criado');
    await this.load();
  }

  protected async remove(t: UtmifyToken): Promise<void> {
    const used = this.usage().get(t.id) ?? [];
    const ok = await this.confirm.ask({
      title: `Excluir o token "${t.label}"?`,
      description: used.length
        ? `${used.map((u) => u.name).join(', ')} perde${used.length > 1 ? 'm' : ''} o vínculo: continua${used.length > 1 ? 'm' : ''} com o último valor aplicado, mas deixa${used.length > 1 ? 'm' : ''} de acompanhar trocas.`
        : 'Nenhum projeto usa este token.',
      confirmLabel: 'Excluir token',
      destructive: true,
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.removeToken(t.id));
      toast.success('Token excluído');
      await this.load();
      if (used.length) void this.projects.load();
    } catch (err) {
      toast.error(toApiError(err).message);
    }
  }
}
