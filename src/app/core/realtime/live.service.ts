import { DestroyRef, Service, computed, inject, signal } from '@angular/core';

const PAUSE_KEY = 'ui:livePaused';

/**
 * Estado global do "tempo real": pausa manual, aba visível e última atualização.
 * Um único indicador no topo ("Ao vivo · atualizado há 3s") substitui os três
 * indicadores do painel antigo.
 */
@Service()
export class LiveService {
  readonly paused = signal(readPaused());
  readonly visible = signal(typeof document === 'undefined' ? true : !document.hidden);
  readonly active = computed(() => !this.paused() && this.visible());
  readonly lastUpdatedAt = signal<number | null>(null);
  /** Relógio de 1 s para textos relativos. */
  readonly now = signal(Date.now());
  /** Consultas ao vivo em andamento. */
  readonly inflight = signal(0);
  readonly hasError = signal(false);

  constructor() {
    const onVisibility = () => this.visible.set(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    const tick = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(tick);
    });
  }

  toggle(): void {
    this.paused.update((p) => !p);
    try {
      localStorage.setItem(PAUSE_KEY, this.paused() ? '1' : '0');
    } catch {
      /* ignore */
    }
  }

  markUpdated(): void {
    this.lastUpdatedAt.set(Date.now());
    this.hasError.set(false);
  }
}

function readPaused(): boolean {
  try {
    return localStorage.getItem(PAUSE_KEY) === '1';
  } catch {
    return false;
  }
}
