import { Component, computed, effect, inject, linkedSignal, signal, untracked } from '@angular/core';
import { FormField, form, pattern, required, validate } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { HlmSwitch } from '@spartan-ng/helm/switch';
import { firstValueFrom } from 'rxjs';
import type { ClarityConfig, ClarityConfigPayload } from '@core/models';
import { ClarityApi } from '@core/api-services/clarity.api';
import { type ApiError, toApiError } from '@core/api/api-error';
import { SessionService } from '@core/auth/session.service';
import { ProjectContext } from '@core/project/project-context';
import { type HasUnsavedChanges, trackUnsavedChanges } from '@core/state/unsaved-changes';
import { formatWall } from '@domain/dates';
import { ErrorState } from '@shared/ui/states';
import { SaveBar } from './save-bar';
import { SELECT_CLASS, SETTINGS_UI } from './settings-ui';

interface ClarityModel {
  projectId: string;
  /** Só para trocar: o token salvo nunca volta do servidor. */
  token: string;
  isActive: boolean;
  dailyCallBudget: string;
}

/** Cada coleta usa 3 chamadas: menos que isso, toda coleta sai parcial. */
const BUDGETS = Array.from({ length: 8 }, (_, i) => String(i + 3));
/** Mesmo padrão do backend (DEFAULT_DAILY_BUDGET): folga abaixo do limite de 10 do Clarity. */
const DEFAULT_BUDGET = '8';

function toModel(c: ClarityConfig | null): ClarityModel {
  return c?.configured
    ? { projectId: c.projectId, token: '', isActive: c.isActive, dailyCallBudget: String(c.dailyCallBudget) }
    : { projectId: '', token: '', isActive: true, dailyCallBudget: DEFAULT_BUDGET };
}

/** Microsoft Clarity do projeto: ID, token de exportação e teto de chamadas (PUT /clarity/:slug/config). */
@Component({
  selector: 'app-settings-clarity',
  imports: [FormField, HlmInput, HlmSkeleton, HlmSwitch, RouterLink, SaveBar, ErrorState, SETTINGS_UI],
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
  template: `
    @if (error()) {
      <div class="rounded-xl border"><app-error-state [error]="error()" (retry)="load()" /></div>
    } @else if (config() === null) {
      <div class="flex flex-col gap-4" aria-busy="true" aria-label="Carregando o Clarity">
        <hlm-skeleton class="h-40 w-full rounded-xl" />
      </div>
    } @else {
      <form id="settings-clarity" class="flex flex-col gap-5" novalidate (submit)="save($event)">
        @if (status(); as s) {
          <app-settings-card title="Situação" description="Os números aparecem em Análise → Comportamento na página.">
            <dl class="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <dt class="text-muted-foreground">Integração</dt>
                <dd class="font-medium">{{ s.isActive ? 'Ativa' : 'Desativada' }}</dd>
              </div>
              <div>
                <dt class="text-muted-foreground">Token salvo</dt>
                <dd class="font-mono font-medium">••••{{ s.tokenHint }}</dd>
              </div>
              <div>
                <dt class="text-muted-foreground">Chamadas hoje</dt>
                <dd class="font-medium">{{ s.callsToday }} de {{ s.dailyCallBudget }}</dd>
              </div>
              <div>
                <dt class="text-muted-foreground">Última coleta</dt>
                <dd class="font-medium">{{ s.lastSnapshotDate ? day(s.lastSnapshotDate) : 'nenhuma ainda' }}</dd>
              </div>
            </dl>
            <a routerLink="../../analise/comportamento" class="text-sm font-medium underline underline-offset-4">Ver comportamento na página</a>
          </app-settings-card>
        }

        <fieldset class="contents" [disabled]="!canEdit()">
          <app-settings-card
            title="Microsoft Clarity"
            description="Mostra no painel onde os visitantes travam no site de doação (cliques de raiva, cliques mortos, rolagem, erros). O painel só lê números agregados do Clarity e não envia dados de doação para ele; o que o Clarity grava no site depende do script instalado e do mascaramento configurado lá."
          >
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <app-field label="ID do projeto no Clarity" hint="No Clarity: Configurações → Visão geral (também aparece no endereço do projeto).">
                <input hlmInput id="cl-project" class="font-mono" autocomplete="off" spellcheck="false" [formField]="form.projectId" />
              </app-field>
              <app-field
                [label]="status() ? 'Novo token de exportação' : 'Token de exportação'"
                [optional]="!!status()"
                [hint]="status() ? 'Vazio mantém o atual (••••' + status()!.tokenHint + '). ' + tokenHelp : tokenHelp"
              >
                <!-- Texto (como os outros tokens): type=password faz o navegador oferecer salvar ou preencher com a senha do painel. -->
                <input hlmInput id="cl-token" class="font-mono" autocomplete="off" spellcheck="false" data-1p-ignore data-lpignore="true" [formField]="form.token" />
              </app-field>
              <app-field label="Teto de chamadas por dia" hint="A API do Clarity permite 10 por dia; cada coleta usa 3. A cota renova às 21h de Brasília.">
                <select id="cl-budget" [class]="selectClass" [formField]="form.dailyCallBudget">
                  @for (b of budgets(); track b) {
                    <option [value]="b">{{ b }}{{ +b < 3 ? ' (coleta sempre parcial)' : '' }}</option>
                  }
                </select>
              </app-field>
            </div>
            <app-switch-row labelId="cl-active" label="Coletar dados deste projeto" description="Desligado: o painel mantém as coletas antigas, mas não busca novas.">
              <hlm-switch [formField]="form.isActive" aria-labelledby="cl-active" aria-describedby="cl-active-desc" />
            </app-switch-row>
          </app-settings-card>
        </fieldset>
        @if (!canEdit()) {
          <p class="text-muted-foreground text-sm">Somente leitura: você não tem permissão para editar o Clarity.</p>
        } @else {
          <app-save-bar [dirty]="dirty()" [saving]="saving()" [label]="status() ? 'Salvar alterações' : 'Conectar o Clarity'" (discard)="discard()" />
        }
      </form>
    }
  `,
})
export class ClaritySection implements HasUnsavedChanges {
  private readonly api = inject(ClarityApi);
  private readonly session = inject(SessionService);
  private readonly ctx = inject(ProjectContext);

  protected readonly selectClass = SELECT_CLASS;
  protected readonly tokenHelp = 'No Clarity: Configurações → Exportação de dados → Gerar novo token.';

  /** null = carregando. */
  protected readonly config = signal<ClarityConfig | null>(null);
  protected readonly error = signal<ApiError | null>(null);
  protected readonly saving = signal(false);
  protected readonly status = computed(() => {
    const c = this.config();
    return c?.configured ? c : null;
  });
  protected readonly canEdit = computed(() => this.session.can('clarity.edit'));
  /** Teto salvo abaixo de 3 (feito fora do painel) continua aparecendo para não ser trocado sem querer. */
  protected readonly budgets = computed(() => {
    const saved = this.status()?.dailyCallBudget;
    return saved && saved < 3 ? [String(saved), ...BUDGETS] : BUDGETS;
  });

  private readonly model = linkedSignal(() => toModel(this.config()));
  protected readonly form = form(this.model, (p) => {
    required(p.projectId, { message: 'Informe o ID do projeto no Clarity.' });
    pattern(p.projectId, /^\s*[A-Za-z0-9]{4,32}\s*$/, { message: 'Use só letras e números (4 a 32).' });
    required(p.token, { message: 'Cole o token de exportação do Clarity.', when: () => !this.status() });
    validate(p.token, ({ value }) => {
      const t = value().trim();
      if (!t) return undefined;
      if (/\s/.test(t)) return { kind: 'spaces', message: 'O token não tem espaços nem quebras de linha.' };
      return t.length < 20 ? { kind: 'short', message: 'Token muito curto — confira o token de exportação.' } : undefined;
    });
  });
  protected readonly dirty = computed(() => {
    const a = this.model();
    const b = toModel(this.config());
    return !!a.token.trim() || a.projectId.trim() !== b.projectId || a.isActive !== b.isActive || a.dailyCallBudget !== b.dailyCallBudget;
  });

  constructor() {
    trackUnsavedChanges(this);
    effect(() => {
      const slug = this.ctx.slug();
      if (slug) untracked(() => void this.load());
    });
  }

  hasUnsavedChanges(): boolean {
    return this.dirty();
  }

  protected async load(): Promise<void> {
    const slug = this.ctx.slug();
    if (!slug) return;
    this.error.set(null);
    this.config.set(null);
    try {
      const c = await firstValueFrom(this.api.config(slug));
      if (this.ctx.slug() === slug) this.config.set(c);
    } catch (err) {
      if (this.ctx.slug() === slug) this.error.set(toApiError(err));
    }
  }

  protected discard(): void {
    this.model.set(toModel(this.config()));
    this.form().reset();
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    const slug = this.ctx.slug();
    if (!slug || !this.canEdit() || this.saving()) return;
    this.form().markAsTouched();
    if (this.form().invalid()) {
      this.form().errorSummary()[0]?.fieldTree().focusBoundControl();
      return;
    }
    const m = this.model();
    const token = m.token.trim();
    const payload: ClarityConfigPayload = {
      projectId: m.projectId.trim(),
      isActive: m.isActive,
      dailyCallBudget: Number(m.dailyCallBudget),
      ...(token ? { token } : {}),
    };
    const first = !this.status();
    this.saving.set(true);
    try {
      const saved = await firstValueFrom(this.api.saveConfig(slug, payload));
      // Trocou de projeto durante o salvar: não mostrar a config do anterior na tela do atual.
      if (this.ctx.slug() !== slug) return;
      this.config.set(saved);
      this.form().reset();
      toast.success(first ? 'Clarity conectado' : 'Clarity atualizado', {
        description: first && this.session.can('clarity.sync') ? 'Use "Coletar agora" em Análise → Comportamento para trazer as últimas 24 horas.' : undefined,
      });
    } catch (err) {
      toast.error(toApiError(err).message);
    } finally {
      this.saving.set(false);
    }
  }

  protected day(value: string): string {
    return formatWall(value, 'date');
  }

  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.dirty()) event.preventDefault();
  }
}
