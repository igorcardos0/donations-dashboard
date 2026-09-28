import { Component, computed, effect, inject, output, signal, untracked } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCircleCheck, lucideCircleDashed, lucideExternalLink, lucideLoaderCircle, lucideSend } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmSheetImports } from '@spartan-ng/helm/sheet';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { firstValueFrom } from 'rxjs';
import type { IshLunaRecord } from '@core/models';
import { RecordsApi } from '@core/api-services/records.api';
import { RUNTIME_CONFIG } from '@core/config/runtime-config';
import { ProjectContext } from '@core/project/project-context';
import { LiveService } from '@core/realtime/live.service';
import { campaignLabel } from '@domain/campaign-label';
import { formatInstantSp, formatWall, relativeFromWall } from '@domain/dates';
import { maskPhone } from '@domain/phone';
import {
  donorName,
  funnelEventLabel,
  gatewayLabel,
  isConfirmedPaid,
  isSent,
  matchSourceLabel,
  pixKeyFromGateway,
} from '@domain/record-rules';
import { CopyButton } from '@shared/ui/copy-button';
import { StatusBadge } from '@shared/ui/status-badge';
import { feeLabel, moneyOf, pageLabel } from './columns';
import { RecordsActions } from './records-actions';
import { RecordsStore } from './records.store';

interface Field {
  label: string;
  value: string | null | undefined;
  mono?: boolean;
  href?: string | null;
  copy?: boolean;
}

/**
 * Gaveta do registro (substitui as 40 colunas + linha expansível + modal).
 * Aberta pelo parâmetro `lead` da URL — dá para compartilhar o link.
 */
@Component({
  selector: 'app-record-drawer',
  imports: [HlmButton, HlmSheetImports, HlmSkeleton, NgIcon, CopyButton, StatusBadge],
  providers: [provideIcons({ lucideSend, lucideCircleCheck, lucideCircleDashed, lucideExternalLink, lucideLoaderCircle })],
  template: `
    <hlm-sheet side="right" [state]="leadId() ? 'open' : 'closed'" (stateChanged)="$event === 'closed' && closed.emit()">
      <!-- Com o prefixo data-[side=right]: o do Spartan (w-3/4, sm:max-w-sm) é mais específico e venceria. -->
      <hlm-sheet-content *hlmSheetPortal="let ctx" class="flex flex-col gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
        @if (record(); as r) {
          <hlm-sheet-header class="gap-3 border-b p-5">
            <div class="flex items-start gap-3 pe-8">
              <div class="min-w-0 flex-1">
                <h2 hlmSheetTitle class="truncate text-lg">{{ name(r) }}</h2>
                <p hlmSheetDescription class="flex flex-wrap items-center gap-x-2 text-xs">
                  <span>{{ wall(r.data) }}</span>
                  <span>· {{ ago(r) }}</span>
                </p>
              </div>
              <div class="text-right">
                <p class="tabular text-xl font-semibold">{{ money(r) }}</p>
                <app-status-badge [event]="r.event" />
              </div>
            </div>
            <div class="text-muted-foreground flex items-center gap-1 text-xs">
              ID do lead <span class="text-foreground truncate font-mono">{{ r.leadId }}</span>
              <app-copy-button [value]="r.leadId" label="ID do lead" />
            </div>
            <div class="flex flex-wrap gap-2">
              @if (store.canConfirmPayments() && !confirmed(r)) {
                <button hlmBtn size="sm" type="button" (click)="markPaid(r)">Marcar como pago</button>
              }
              @if (r.event === 'paid' && (!r.utmifySentAt || !r.capiSentAt)) {
                <button hlmBtn size="sm" [variant]="store.canConfirmPayments() && !confirmed(r) ? 'outline' : 'default'" type="button" [disabled]="busy()" (click)="dispatch(r)">
                  <ng-icon [name]="busy() ? 'lucideLoaderCircle' : 'lucideSend'" [class.animate-spin]="busy()" /> Enviar pendentes
                </button>
              }
            </div>
          </hlm-sheet-header>

          <div class="flex-1 space-y-6 overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-sm">
            <section>
              <h3 class="mb-3 font-medium">Jornada do doador</h3>
              @if (r.funnelEvents?.length) {
                <ol class="relative ms-2 border-s ps-5">
                  @for (e of r.funnelEvents; track $index) {
                    <li class="relative pb-3 last:pb-0">
                      <span
                        class="ring-background absolute top-1 -left-[1.6rem] size-2.5 rounded-full ring-4"
                        [class]="e.event === 'payment_confirmed' ? 'bg-status-good' : 'bg-muted-foreground/50'"
                      ></span>
                      <p class="flex items-baseline gap-2">
                        <span class="flex-1">{{ eventLabel(e.event) }}</span>
                        <span class="text-muted-foreground tabular text-xs">{{ time(e.ts) }}</span>
                      </p>
                      @if (e.extra) {
                        <p class="text-muted-foreground font-mono text-xs">{{ extra(e.extra) }}</p>
                      }
                    </li>
                  }
                </ol>
              } @else {
                <p class="text-muted-foreground">Sem jornada registrada para este registro (o site não envia os eventos ou o pagamento foi direto).</p>
              }
            </section>

            @for (section of sections(); track section.title) {
              <section>
                <h3 class="mb-2 font-medium">{{ section.title }}</h3>
                <dl class="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)] gap-x-4 gap-y-2">
                  @for (f of section.fields; track f.label) {
                    <dt class="text-muted-foreground">{{ f.label }}</dt>
                    <dd class="flex min-w-0 items-center gap-1 break-words" [class.font-mono]="f.mono" [class.text-xs]="f.mono">
                      @if (f.href && f.value) {
                        <a class="text-primary inline-flex min-w-0 items-center gap-1 underline-offset-2 hover:underline" [href]="f.href" target="_blank" rel="noopener">
                          <span class="truncate">{{ f.value }}</span><ng-icon name="lucideExternalLink" class="shrink-0 text-[12px]" />
                        </a>
                      } @else {
                        <span class="min-w-0" [class.truncate]="f.copy" [class.break-words]="!f.copy" [class.text-muted-foreground]="!f.value" [title]="f.value ?? ''">{{ f.value || '—' }}</span>
                      }
                      @if (f.copy && f.value) {
                        <app-copy-button [value]="f.value" [label]="f.label.toLowerCase()" />
                      }
                    </dd>
                  }
                </dl>
              </section>
            }

            <section>
              <h3 class="mb-2 font-medium">Integrações</h3>
              <ul class="space-y-2">
                <li class="flex items-center gap-2">
                  <ng-icon [name]="r.utmifySentAt ? 'lucideCircleCheck' : 'lucideCircleDashed'" [class]="r.utmifySentAt ? 'text-status-good-text' : 'text-muted-foreground'" />
                  <span class="flex-1">Utmify</span>
                  <span class="text-muted-foreground text-xs">{{ r.utmifySentAt ? 'enviado em ' + wall(r.utmifySentAt) : r.event === 'paid' ? 'não enviado' : 'só após o pagamento' }}</span>
                </li>
                <li class="flex items-center gap-2">
                  <ng-icon [name]="r.capiSentAt ? 'lucideCircleCheck' : 'lucideCircleDashed'" [class]="r.capiSentAt ? 'text-status-good-text' : 'text-muted-foreground'" />
                  <span class="flex-1">Meta (API de Conversões)</span>
                  <span class="text-muted-foreground text-xs">{{ r.capiSentAt ? 'enviado em ' + wall(r.capiSentAt) : r.event === 'paid' ? 'não enviado' : 'só após o pagamento' }}</span>
                </li>
              </ul>
              @if (sent(r)) {
                <p class="text-muted-foreground mt-2 text-xs">Já enviado: valor e telefone ficam travados para não divergir do que foi reportado.</p>
              }
            </section>
          </div>
        } @else if (loading()) {
          <div class="space-y-3 p-5">
            <hlm-skeleton class="h-6 w-2/3" />
            <hlm-skeleton class="h-4 w-1/3" />
            <hlm-skeleton class="h-40 w-full" />
          </div>
        } @else {
          <div class="p-5">
            <h2 hlmSheetTitle>Registro não encontrado</h2>
            <p hlmSheetDescription>Ele pode ter sido excluído ou pertencer a outro projeto.</p>
          </div>
        }
      </hlm-sheet-content>
    </hlm-sheet>
  `,
})
export class RecordDrawer {
  protected readonly store = inject(RecordsStore);
  private readonly actions = inject(RecordsActions);
  private readonly api = inject(RecordsApi);
  private readonly recordById = inject(RUNTIME_CONFIG).features.recordById;
  private readonly ctx = inject(ProjectContext);
  private readonly live = inject(LiveService);
  readonly closed = output<void>();

  protected readonly leadId = this.store.leadParam;
  private readonly fetched = signal<IshLunaRecord | null>(null);
  protected readonly loading = signal(false);
  protected readonly busy = signal(false);

  /** Da página atual (atualiza ao vivo) ou buscado pelo ID (link direto). */
  protected readonly record = computed(() => {
    const id = this.leadId();
    if (!id) return null;
    return this.store.rows().find((r) => r.leadId === id) ?? (this.fetched()?.leadId === id ? this.fetched() : null);
  });

  constructor() {
    effect(() => {
      const id = this.leadId();
      const inPage = this.store.rows().some((r) => r.leadId === id);
      const slug = this.ctx.slug();
      if (!id || inPage || !slug || this.fetched()?.leadId === id) return;
      untracked(() => void this.fetch(slug, id));
    });
  }

  private async fetch(slug: string, id: string): Promise<void> {
    this.loading.set(true);
    try {
      if (this.recordById) {
        this.fetched.set(await firstValueFrom(this.api.get(slug, id)));
      } else {
        const res = await firstValueFrom(this.api.query(slug, { page: 1, pageSize: 5, search: id, includeFacets: false }));
        this.fetched.set(res.records.find((r) => r.leadId === id) ?? null);
      }
    } catch {
      this.fetched.set(null);
    } finally {
      this.loading.set(false);
    }
  }

  protected readonly sections = computed<{ title: string; fields: Field[] }[]>(() => {
    const r = this.record();
    if (!r) return [];
    const pix = pixKeyFromGateway(r.gateway);
    return [
      {
        title: 'Doador',
        fields: [
          { label: 'Nome', value: donorName(r) },
          { label: 'E-mail', value: r.email, copy: true },
          { label: 'Telefone', value: maskPhone(r.phone), copy: true },
          { label: 'Cidade', value: [r.city, r.state].filter(Boolean).join(' / ') },
          { label: 'CEP', value: r.zip },
          { label: 'País', value: r.country },
          { label: 'Causa', value: r.cause },
          { label: 'Mensagem', value: r.message },
          { label: 'Taxa coberta', value: feeLabel(r) === '—' ? null : feeLabel(r) },
        ],
      },
      {
        title: 'Pagamento',
        fields: [
          { label: 'Meio', value: gatewayLabel(r.gateway) },
          { label: 'Gateway (cru)', value: r.gateway, mono: true },
          ...(pix ? [{ label: 'Chave Pix', value: pix, copy: true }] : []),
          { label: 'Identificação', value: matchSourceLabel(r.matchSource) },
          { label: 'Pago em', value: r.paidAt ? formatWall(r.paidAt) : null },
          { label: 'ID da integração', value: r.integrationId, mono: true, copy: true },
        ],
      },
      {
        title: 'Atribuição',
        fields: [
          { label: 'Campanha', value: campaignLabel(r.utmCampaign) },
          { label: 'utm_campaign', value: r.utmCampaign, mono: true },
          { label: 'utm_source / medium', value: [r.utmSource, r.utmMedium].filter(Boolean).join(' / '), mono: true },
          { label: 'utm_content / term', value: [r.utmContent, r.utmTerm].filter(Boolean).join(' / '), mono: true },
          { label: 'Página', value: pageLabel(r), href: r.pageUrl },
          { label: 'Redirecionamento', value: r.redirect, href: r.redirect },
          { label: 'fbclid', value: r.fbclid, mono: true },
          { label: 'fbc', value: r.fbc, mono: true },
          { label: 'fbp', value: r.fbp, mono: true },
        ],
      },
      {
        title: 'Técnico',
        fields: [
          { label: 'IP', value: r.ip, mono: true },
          { label: 'Navegador', value: r.userAgent, mono: true },
          { label: 'Event time', value: r.eventTime ? formatInstantSp(new Date(r.eventTime * 1000).toISOString()) : null },
          { label: 'Atualizado em', value: formatWall(r.updatedAt) },
        ],
      },
    ];
  });

  protected async markPaid(r: IshLunaRecord): Promise<void> {
    const saved = await this.actions.markPaid(r);
    if (saved) this.fetched.set(saved);
  }

  protected async dispatch(r: IshLunaRecord): Promise<void> {
    this.busy.set(true);
    await this.actions.dispatch(r);
    this.busy.set(false);
  }

  protected name = donorName;
  protected money = moneyOf;
  protected wall = (v: string | null) => formatWall(v, 'datetimeSeconds');
  protected ago = (r: IshLunaRecord) => relativeFromWall(r.data, this.live.now());
  protected time = (ts: string) => formatInstantSp(ts, true);
  protected eventLabel = funnelEventLabel;
  protected extra = (e: Record<string, unknown>) =>
    Object.entries(e)
      .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
      .join(' · ');
  protected confirmed = isConfirmedPaid;
  protected sent = isSent;
}
