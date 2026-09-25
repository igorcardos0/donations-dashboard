import { Component, computed, input } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCircleCheck, lucideCircleDashed } from '@ng-icons/lucide';
import { HlmTooltip } from '@spartan-ng/helm/tooltip';
import type { IshLunaRecord } from '@core/models';
import { formatWall } from '@domain/dates';

/** Status de envio para Utmify e Meta (ícone + letra, com detalhe no tooltip). */
@Component({
  selector: 'app-send-status',
  imports: [NgIcon, HlmTooltip],
  providers: [provideIcons({ lucideCircleCheck, lucideCircleDashed })],
  host: { class: 'inline-flex items-center gap-2' },
  template: `
    @if (record().event !== 'paid') {
      <span class="text-muted-foreground">—</span>
    } @else {
      <span class="inline-flex items-center gap-0.5 text-xs" [hlmTooltip]="utmifyTip()" [class]="record().utmifySentAt ? 'text-status-good-text' : 'text-muted-foreground'">
        <ng-icon [name]="record().utmifySentAt ? 'lucideCircleCheck' : 'lucideCircleDashed'" class="text-[13px]" />U
      </span>
      <span class="inline-flex items-center gap-0.5 text-xs" [hlmTooltip]="capiTip()" [class]="record().capiSentAt ? 'text-status-good-text' : 'text-muted-foreground'">
        <ng-icon [name]="record().capiSentAt ? 'lucideCircleCheck' : 'lucideCircleDashed'" class="text-[13px]" />M
      </span>
      <span class="sr-only">{{ utmifyTip() }}. {{ capiTip() }}.</span>
    }
  `,
})
export class SendStatus {
  readonly record = input.required<IshLunaRecord>();
  protected readonly utmifyTip = computed(() =>
    this.record().utmifySentAt ? `Utmify: enviado em ${formatWall(this.record().utmifySentAt)}` : 'Utmify: não enviado',
  );
  protected readonly capiTip = computed(() =>
    this.record().capiSentAt ? `Meta: enviado em ${formatWall(this.record().capiSentAt)}` : 'Meta (API de Conversões): não enviado',
  );
}
