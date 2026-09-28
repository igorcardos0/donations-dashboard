import { Component, computed, inject } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucidePause, lucidePlay } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmTooltip } from '@spartan-ng/helm/tooltip';
import { LiveService } from '@core/realtime/live.service';
import { relativeTime } from '@domain/dates';

/** Indicador único de tempo real. Clique pausa/retoma. */
@Component({
  selector: 'app-live-indicator',
  imports: [HlmButton, HlmTooltip, NgIcon],
  providers: [provideIcons({ lucidePause, lucidePlay })],
  template: `
    <button
      hlmBtn
      variant="ghost"
      size="sm"
      type="button"
      class="text-muted-foreground gap-2 font-normal"
      [hlmTooltip]="tooltip()"
      [attr.aria-pressed]="live.paused()"
      (click)="live.toggle()"
    >
      <span class="relative flex size-2.5 items-center justify-center" aria-hidden="true">
        @if (state() === 'live') {
          <span class="bg-status-good absolute inline-flex size-full animate-ping rounded-full opacity-60 motion-reduce:hidden"></span>
        }
        <span class="relative inline-flex size-2 rounded-full" [class]="dotClass()"></span>
      </span>
      <!-- O texto só a partir de xl: com o menu lateral aberto, abaixo disso ele espreme o nome do projeto. -->
      <span class="hidden text-xs xl:inline" aria-live="polite">{{ text() }}</span>
      <span class="sr-only xl:hidden">{{ shortText() }}</span>
      <!-- O display do ng-icon vence o "hidden" do Tailwind: quem esconde é o span. -->
      <span class="hidden xl:inline-flex"><ng-icon [name]="live.paused() ? 'lucidePlay' : 'lucidePause'" class="text-[13px]" /></span>
    </button>
  `,
})
export class LiveIndicator {
  protected readonly live = inject(LiveService);

  protected readonly state = computed(() => {
    if (this.live.paused()) return 'paused';
    if (!this.live.visible()) return 'background';
    if (this.live.hasError()) return 'error';
    return 'live';
  });

  protected readonly text = computed(() => {
    switch (this.state()) {
      case 'paused':
        return 'Atualização pausada';
      case 'background':
        return 'Em pausa (aba em segundo plano)';
      case 'error':
        return 'Sem conexão · tentando de novo';
      default: {
        if (this.live.inflight() > 0 && !this.live.lastUpdatedAt()) return 'Conectando…';
        const at = this.live.lastUpdatedAt();
        return at ? `Ao vivo · atualizado ${relativeTime(at, this.live.now())}` : 'Ao vivo';
      }
    }
  });

  /** Nome do botão quando o texto não aparece (sem o "há N s", que muda a cada segundo). */
  protected readonly shortText = computed(() => {
    switch (this.state()) {
      case 'paused':
        return 'Atualização pausada';
      case 'background':
        return 'Em pausa (aba em segundo plano)';
      case 'error':
        return 'Sem conexão · tentando de novo';
      default:
        return 'Ao vivo';
    }
  });

  protected readonly dotClass = computed(() => {
    switch (this.state()) {
      case 'live':
        return 'bg-status-good';
      case 'error':
        return 'bg-status-critical';
      default:
        return 'bg-muted-foreground/60';
    }
  });

  protected readonly tooltip = computed(() =>
    this.live.paused()
      ? 'Clique para retomar a atualização automática (a cada 8 s).'
      : 'Os dados se atualizam sozinhos a cada 8 s. Clique para pausar.',
  );
}
