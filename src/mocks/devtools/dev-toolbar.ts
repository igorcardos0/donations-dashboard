import { Component, computed, inject, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideFlaskConical, lucideX } from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmSwitch } from '@spartan-ng/helm/switch';
import { ProjectContext } from '../../app/core/project/project-context';
import { SessionService } from '../../app/core/auth/session.service';
import { db } from '../db/db';
import { now } from '../db/clock';
import type { LatencyMode, SimSpeed } from '../db/settings';
import { donationSpike } from '../simulator';

/**
 * Painel do simulador (só em builds com mock): controla latência, erros,
 * sessão, simulador ao vivo e reset dos dados demo.
 */
@Component({
  selector: 'app-dev-toolbar',
  imports: [HlmButton, HlmSwitch, NgIcon],
  providers: [provideIcons({ lucideFlaskConical, lucideX })],
  template: `
    @if (!open()) {
      <button
        hlmBtn
        variant="outline"
        size="sm"
        type="button"
        class="bg-background fixed bottom-4 left-4 z-40 shadow-md"
        (click)="open.set(true)"
        aria-label="Abrir o painel do simulador"
      >
        <ng-icon name="lucideFlaskConical" /> Simulador
      </button>
    } @else {
      <section
        class="bg-popover text-popover-foreground ring-foreground/10 fixed bottom-4 left-4 z-40 flex max-h-[80vh] w-[min(22rem,calc(100vw-2rem))] flex-col gap-4 overflow-y-auto rounded-xl p-4 text-sm shadow-xl ring-1"
        aria-label="Painel do simulador"
      >
        <header class="flex items-center gap-2">
          <ng-icon name="lucideFlaskConical" />
          <h2 class="flex-1 font-semibold">Backend simulado</h2>
          <button hlmBtn variant="ghost" size="icon-sm" type="button" aria-label="Fechar" (click)="open.set(false)">
            <ng-icon name="lucideX" />
          </button>
        </header>

        <div class="flex items-center justify-between gap-3">
          <div>
            <p class="font-medium">Doações ao vivo</p>
            <p class="text-muted-foreground text-xs">Novos checkouts; ~30% viram pagos em até 3 min.</p>
          </div>
          <hlm-switch [checked]="s().simulatorOn" (checkedChange)="set({ simulatorOn: !!$event })" ariaLabel="Doações ao vivo" />
        </div>
        <fieldset class="flex flex-col gap-1.5">
          <legend class="text-muted-foreground mb-1 text-xs">Velocidade</legend>
          <div class="flex gap-1">
            @for (o of speeds; track o.value) {
              <button hlmBtn size="xs" type="button" [variant]="s().simulatorSpeed === o.value ? 'default' : 'outline'" (click)="set({ simulatorSpeed: o.value })">
                {{ o.label }}
              </button>
            }
          </div>
        </fieldset>
        <button hlmBtn variant="outline" size="sm" type="button" (click)="spike()">Pico de doações (20 pagas em 30 s)</button>

        <fieldset class="flex flex-col gap-1.5">
          <legend class="text-muted-foreground mb-1 text-xs">Latência da API</legend>
          <div class="flex flex-wrap gap-1">
            @for (o of latencies; track o.value) {
              <button hlmBtn size="xs" type="button" [variant]="s().latency === o.value ? 'default' : 'outline'" (click)="set({ latency: o.value })">
                {{ o.label }}
              </button>
            }
          </div>
        </fieldset>
        <fieldset class="flex flex-col gap-1.5">
          <legend class="text-muted-foreground mb-1 text-xs">Erros simulados (HTTP 500)</legend>
          <div class="flex gap-1">
            @for (r of rates; track r) {
              <button hlmBtn size="xs" type="button" [variant]="s().errorRate === r ? 'default' : 'outline'" (click)="set({ errorRate: r })">
                {{ r * 100 }}%
              </button>
            }
          </div>
        </fieldset>
        <div class="flex items-center justify-between gap-3">
          <div>
            <p class="font-medium">Falha na Utmify</p>
            <p class="text-muted-foreground text-xs">"Enviar" devolve falha para a Utmify.</p>
          </div>
          <hlm-switch [checked]="s().utmifyFailure" (checkedChange)="set({ utmifyFailure: !!$event })" ariaLabel="Falha na Utmify" />
        </div>

        <div class="flex flex-wrap gap-2 border-t pt-3">
          <button hlmBtn variant="outline" size="sm" type="button" (click)="expire()">Expirar sessão</button>
          <button hlmBtn variant="destructive" size="sm" type="button" (click)="reset()">Resetar dados</button>
        </div>
        <p class="text-muted-foreground text-xs">
          {{ liveCount() }} registros criados ao vivo · usuário: {{ session.user()?.email ?? '—' }}
        </p>
      </section>
    }
  `,
})
export class DevToolbar {
  protected readonly session = inject(SessionService);
  private readonly ctx = inject(ProjectContext);
  protected readonly open = signal(false);
  private readonly version = signal(0);
  protected readonly s = computed(() => {
    this.version();
    return { ...db.settings };
  });
  protected readonly liveCount = computed(() => {
    this.version();
    return Object.values(db.state.liveSeeds).reduce((n, list) => n + list.length, 0);
  });

  protected readonly speeds: { value: SimSpeed; label: string }[] = [
    { value: 'slow', label: 'Lento' },
    { value: 'normal', label: 'Normal' },
    { value: 'fast', label: 'Rápido' },
  ];
  protected readonly latencies: { value: LatencyMode; label: string }[] = [
    { value: 'none', label: '0' },
    { value: 'normal', label: '150–400 ms' },
    { value: 'slow', label: '1–2 s' },
    { value: 'very-slow', label: '3 s' },
  ];
  protected readonly rates = [0, 0.05, 0.2, 1];

  constructor() {
    db.onChange(() => this.version.update((v) => v + 1));
  }

  protected set(patch: Parameters<typeof db.updateSettings>[0]): void {
    db.updateSettings(patch);
  }

  protected spike(): void {
    donationSpike(this.ctx.slug() ?? 'patas-do-sol');
    toast.info('Pico iniciado: 20 doações pagas nos próximos 30 s.');
  }

  protected expire(): void {
    db.state.revokedBeforeSec = Math.floor(now() / 1000) + 1;
    db.save();
    toast.info('Sessão invalidada no servidor. A próxima requisição volta para o login.');
  }

  protected reset(): void {
    if (!confirm('Apagar todas as alterações feitas no ambiente demo?')) return;
    db.reset();
    location.reload();
  }
}
