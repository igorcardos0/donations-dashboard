import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import type { IshLunaRecord, RecordFacets, RecordsQueryResult } from '@core/models';
import { RecordsApi } from '@core/api-services/records.api';
import { SessionService } from '@core/auth/session.service';
import { ProjectContext } from '@core/project/project-context';
import { liveQuery } from '@core/realtime/live-query';
import { LiveService } from '@core/realtime/live.service';
import { injectRecordsUrlState } from '@core/state/records-url-state';
import { groupCampaigns } from '@domain/campaign-label';
import { todaySp } from '@domain/dates';
import {
  DEFAULT_FILTERS,
  NONE,
  type RecordsFilters,
  buildQueryParams,
  clearAdvanced,
  defaultView,
  filterChips,
  viewDef,
  viewsFor,
} from '@domain/records-filters';
import { COLUMNS, COLUMN_BY_ID, PRESETS, type ColumnPreset } from './columns';

export const PAGE_SIZE = 50;

interface ColumnState {
  order: string[];
  visible: string[];
  sizes: Record<string, number>;
}

/**
 * Estado da tela Doações. Os filtros vivem na URL; este store monta as
 * consultas, resolve campanhas por rótulo e controla o tempo real.
 */
@Injectable()
export class RecordsStore {
  private readonly api = inject(RecordsApi);
  private readonly ctx = inject(ProjectContext);
  private readonly live = inject(LiveService);
  private readonly session = inject(SessionService);
  readonly url = injectRecordsUrlState();

  readonly filters = this.url.filters;
  readonly slug = this.ctx.slug;
  readonly modules = this.ctx.modules;
  readonly views = computed(() => viewsFor(this.modules()));
  readonly view = computed(() => this.filters().view ?? defaultView(this.modules()));
  readonly viewDef = computed(() => viewDef(this.view()));
  readonly page = computed(() => this.filters().page);
  readonly leadParam = computed(() => this.url.params().get('lead'));
  private readonly today = computed(() => todaySp(this.live.now()));

  // ---------- Campanhas (rótulo → valores crus de utm_campaign) ----------
  private readonly campaignMemory = new Map<string, string[]>();
  readonly campaignGroups = computed(() => groupCampaigns(this.facets.data()?.campaigns ?? []));
  /** null = ainda não dá para resolver (esperando a faceta). */
  private readonly campaignRaw = computed<string[] | null>(() => {
    const labels = this.filters().campaigns.filter((c) => c !== NONE);
    if (!labels.length) return [];
    const groups = this.campaignGroups();
    const loaded = this.facets.data() !== undefined;
    const out: string[] = [];
    for (const label of labels) {
      const raw = groups.get(label) ?? this.campaignMemory.get(label);
      if (raw) out.push(...raw);
      else if (!loaded) return null;
      else out.push(label);
    }
    return out;
  });

  constructor() {
    // Memoriza os valores crus conhecidos de cada rótulo selecionado: se os outros
    // filtros zerarem o rótulo, o filtro continua aplicando o último conjunto.
    effect(() => {
      const groups = this.campaignGroups();
      untracked(() => {
        for (const label of this.filters().campaigns) {
          const raw = groups.get(label);
          if (raw) this.campaignMemory.set(label, raw);
        }
      });
    });
    // Troca de projeto: limpa seleção e memória.
    effect(() => {
      this.slug();
      untracked(() => {
        this.selection.set(new Set());
        this.campaignMemory.clear();
        this.pixFacetRequested.set(false);
        this.columns.set(this.loadColumns());
      });
    });
  }

  /** Parâmetros sem página (base das consultas e da exportação). */
  readonly baseParams = computed(() => {
    this.today();
    const raw = this.campaignRaw();
    if (raw === null) return null;
    return buildQueryParams(this.filters(), {
      nowMs: Date.now(),
      projectUtmifyOffset: this.ctx.utmifyOffset(),
      modules: this.modules(),
      campaignRaw: raw,
    });
  });

  // ---------- Facetas (em paralelo; não entram no polling) ----------
  readonly pixFacetRequested = signal(false);
  private readonly facetParams = computed(() => {
    const slug = this.slug();
    const f = this.filters();
    if (!slug) return null;
    // As facetas usam os filtros atuais, mas campanha resolvida por rótulo não
    // afeta a própria faceta de campanha — por isso a base "crua" basta aqui.
    const base = buildQueryParams(f, {
      nowMs: Date.now(),
      projectUtmifyOffset: this.ctx.utmifyOffset(),
      modules: this.modules(),
      campaignRaw: this.campaignRaw() ?? [],
    });
    return { slug, params: { ...base, page: 1, pageSize: 1, includePixKeyFacet: this.pixFacetRequested() } };
  });
  readonly facets = liveQuery<{ slug: string; params: object }, RecordFacets>({
    params: this.facetParams,
    live: false,
    fetch: (p) => this.api.facets(p.slug, p.params as never),
  });

  // ---------- Registros (tempo real) ----------
  readonly editing = signal<string | null>(null);
  readonly selection = signal<Set<string>>(new Set());
  readonly fresh = signal<Set<string>>(new Set());

  private readonly queryParams = computed(() => {
    const slug = this.slug();
    const base = this.baseParams();
    if (!slug || !base) return null;
    return { slug, params: { ...base, page: this.page(), pageSize: PAGE_SIZE, includeFacets: false } };
  });

  readonly records = liveQuery<{ slug: string; params: object }, RecordsQueryResult>({
    params: this.queryParams,
    fetch: (p) => this.api.query(p.slug, p.params as never),
    // Só aplica o resultado do polling "em silêncio" quando isso não mexe no que
    // a pessoa está fazendo: página 1, sem seleção, sem gaveta e sem edição.
    accept: (next, prev) =>
      !prev ||
      (this.page() === 1 && this.selection().size === 0 && !this.leadParam() && !this.editing()) ||
      sameIds(next.records, prev.records),
    onData: (next, prev, kind) => {
      if (!prev || kind === 'params' || kind === 'initial') return;
      const before = new Set(prev.records.map((r) => r.leadId));
      const added = next.records.filter((r) => !before.has(r.leadId)).map((r) => r.leadId);
      if (added.length) {
        this.fresh.set(new Set(added));
        setTimeout(() => this.fresh.set(new Set()), 2600);
      }
    },
  });

  readonly rows = computed(() => this.records.data()?.records ?? []);
  readonly total = computed(() => this.records.data()?.total ?? 0);
  /** Resumo mais recente (inclui o resultado retido pela pílula "N novos"). */
  readonly summary = computed(() => (this.records.pending() ?? this.records.data())?.summary);
  readonly newCount = computed(() => {
    const pending = this.records.pending();
    const data = this.records.data();
    if (!pending || !data) return 0;
    return Math.max(1, pending.total - data.total);
  });
  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / PAGE_SIZE)));
  readonly currency = computed(() => this.summary()?.currency ?? this.ctx.currency());

  readonly chips = computed(() => filterChips(this.filters(), this.currency()));
  readonly lockedChips = computed(() => {
    const def = this.viewDef();
    return def.key === 'todos' ? [] : [`Visão: ${def.label}`];
  });

  readonly canConfirmPayments = computed(
    () => this.modules().manualPaymentConfirmation && this.session.can('registros.edit'),
  );

  // ---------- Ações de filtro ----------
  update(patch: Partial<RecordsFilters>): void {
    this.url.update(patch);
  }

  clearAll(): void {
    this.url.replace(clearAdvanced(this.filters()));
  }

  resetEverything(): void {
    this.url.replace({ ...DEFAULT_FILTERS, view: this.filters().view });
  }

  goToPage(page: number): void {
    this.url.update({ page: Math.min(Math.max(1, page), this.pageCount()) });
  }

  showNew(): void {
    this.selection.set(new Set());
    if (this.page() !== 1) this.url.update({ page: 1 });
    else this.records.applyPending();
  }

  openRecord(leadId: string | null): void {
    this.url.setParam('lead', leadId);
  }

  // ---------- Seleção (Shift+clique seleciona intervalo) ----------
  private lastClicked: string | null = null;

  toggle(leadId: string, shift = false): void {
    const ids = this.rows().map((r) => r.leadId);
    const next = new Set(this.selection());
    if (shift && this.lastClicked && ids.includes(this.lastClicked)) {
      const [a, b] = [ids.indexOf(this.lastClicked), ids.indexOf(leadId)].sort((x, y) => x - y);
      const select = !next.has(leadId);
      for (const id of ids.slice(a, b + 1)) {
        if (select) next.add(id);
        else next.delete(id);
      }
    } else if (next.has(leadId)) next.delete(leadId);
    else next.add(leadId);
    this.lastClicked = leadId;
    this.selection.set(next);
  }

  toggleAll(): void {
    const ids = this.rows().map((r) => r.leadId);
    const all = ids.length > 0 && ids.every((id) => this.selection().has(id));
    this.selection.set(all ? new Set() : new Set(ids));
  }

  clearSelection(): void {
    this.selection.set(new Set());
  }

  /** Atualiza um registro na página atual (após marcar como pago, editar ou enviar). */
  patchRecord(record: IshLunaRecord): void {
    const data = this.records.data();
    if (!data) return;
    this.records.set({ ...data, records: data.records.map((r) => (r.leadId === record.leadId ? record : r)) });
  }

  // ---------- Colunas (ordem, visibilidade e largura por projeto) ----------
  readonly columns = signal<ColumnState>(this.loadColumns());
  readonly activePreset = computed<ColumnPreset | null>(() => {
    const visible = this.columns().visible;
    for (const [key, preset] of Object.entries(PRESETS) as [ColumnPreset, (typeof PRESETS)[ColumnPreset]][]) {
      if (preset.columns.length === visible.length && preset.columns.every((c) => visible.includes(c))) return key;
    }
    return null;
  });

  applyPreset(preset: ColumnPreset): void {
    const cols = PRESETS[preset].columns;
    this.saveColumns({ ...this.columns(), visible: [...cols], order: mergeOrder(cols, this.columns().order) });
  }

  setVisible(id: string, visible: boolean): void {
    const cur = this.columns();
    const set = new Set(cur.visible);
    if (visible) set.add(id);
    else set.delete(id);
    this.saveColumns({ ...cur, visible: cur.order.filter((c) => set.has(c)) });
  }

  moveColumn(id: string, delta: number): void {
    const order = [...this.columns().order];
    const i = order.indexOf(id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    this.saveColumns({ ...this.columns(), order });
  }

  reorder(order: string[]): void {
    this.saveColumns({ ...this.columns(), order });
  }

  setSizes(sizes: Record<string, number>): void {
    this.saveColumns({ ...this.columns(), sizes });
  }

  resetColumns(): void {
    try {
      localStorage.removeItem(this.storageKey());
    } catch {
      /* ignore */
    }
    this.columns.set(this.defaultColumns());
  }

  private storageKey(): string {
    return `records:cols:${this.slug() ?? '_'}`;
  }

  private defaultColumns(): ColumnState {
    const visible = [...PRESETS.essencial.columns];
    return { visible, order: mergeOrder(visible, COLUMNS.filter((c) => !c.fixed).map((c) => c.id)), sizes: {} };
  }

  private loadColumns(): ColumnState {
    try {
      const raw = localStorage.getItem(this.storageKey());
      if (raw) {
        const parsed = JSON.parse(raw) as ColumnState;
        const known = (ids: string[]) => ids.filter((id) => COLUMN_BY_ID.has(id) && !COLUMN_BY_ID.get(id)!.fixed);
        const order = mergeOrder(known(parsed.order), COLUMNS.filter((c) => !c.fixed).map((c) => c.id));
        return { order, visible: known(parsed.visible), sizes: parsed.sizes ?? {} };
      }
    } catch {
      /* ignore */
    }
    return this.defaultColumns();
  }

  private saveColumns(state: ColumnState): void {
    this.columns.set(state);
    try {
      localStorage.setItem(this.storageKey(), JSON.stringify(state));
    } catch {
      /* ignore */
    }
  }
}

/** Ordem preferida primeiro, depois o resto na ordem padrão. */
function mergeOrder(preferred: string[], all: string[]): string[] {
  return [...preferred.filter((id) => all.includes(id)), ...all.filter((id) => !preferred.includes(id))];
}

function sameIds(a: IshLunaRecord[], b: IshLunaRecord[]): boolean {
  return a.length === b.length && a.every((r, i) => r.leadId === b[i].leadId);
}
