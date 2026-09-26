import { DestroyRef, Service, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { SentinelStatus } from '@core/models';
import { SentinelApi } from '../api-services/sentinel.api';
import { SessionService } from '../auth/session.service';
import { RUNTIME_CONFIG } from '../config/runtime-config';

/**
 * Farol da Sentinela (docs/futuro/03 §3): um só lugar lê `GET /sentinel/status`,
 * e o sino do topo, o farol da Visão geral e dos Projetos e a faixa de crítico
 * leem daqui.
 *
 * Intervalo de 60 s, não os 8 s do resto do painel: a varredura do servidor roda
 * a cada 5 min, então perguntar mais rápido só gasta consulta.
 */
const POLL_MS = 60_000;

@Service()
export class SentinelStore {
  private readonly api = inject(SentinelApi);
  private readonly session = inject(SessionService);
  private readonly supported = inject(RUNTIME_CONFIG).features.sentinel;

  readonly status = signal<SentinelStatus | null>(null);

  /** true quando o usuário pode ver alertas e o backend tem as rotas. */
  readonly available = computed(() => this.supported && this.session.can('alertas.view'));
  /** Total de alertas abertos nos projetos visíveis (o contador do sino). */
  readonly openCount = computed(() => (this.status()?.projects ?? []).reduce((sum, p) => sum + p.openAlerts, 0));
  readonly hasCritical = computed(() => (this.status()?.projects ?? []).some((p) => p.level === 'critical') || this.status()?.api?.level === 'critical');
  /** Vigia desligado (pelo interruptor ou pelo `.env`): o farol não quer dizer nada. */
  readonly off = computed(() => this.status()?.enabled === false);

  private timer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  /** Começa a acompanhar (idempotente). Chamado pela casca do painel. */
  start(): void {
    if (!this.available() || this.timer) return;
    void this.refresh();
    this.timer = setInterval(() => void this.refresh(), POLL_MS);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Farol de um projeto. `null` = sem dado ainda (o farol fica escondido). */
  projectLevel(slug: string): 'ok' | 'warning' | 'critical' | null {
    return this.status()?.projects.find((p) => p.slug === slug)?.level ?? null;
  }

  openFor(slug: string): number {
    return this.status()?.projects.find((p) => p.slug === slug)?.openAlerts ?? 0;
  }

  async refresh(): Promise<void> {
    if (!this.available()) return;
    try {
      this.status.set(await firstValueFrom(this.api.status()));
    } catch {
      // O farol é acessório: uma falha aqui não pode virar erro em tela nenhuma.
      // Mantém o último estado conhecido.
    }
  }
}
