import { Component, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCircleAlert, lucideInbox, lucideRefreshCw, lucideSearch, lucideShieldX, lucideWifiOff } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import type { ApiError } from '@core/api/api-error';

/** Estado vazio com ícone, texto e ação opcional (projete botões no conteúdo). */
@Component({
  selector: 'app-empty-state',
  imports: [NgIcon],
  providers: [provideIcons({ lucideInbox, lucideSearch })],
  host: { class: 'flex flex-col items-center justify-center gap-3 px-6 py-12 text-center' },
  template: `
    <div class="bg-muted text-muted-foreground flex size-10 items-center justify-center rounded-lg">
      <ng-icon [name]="icon()" class="text-[20px]" />
    </div>
    <div class="max-w-sm">
      <p class="font-medium">{{ title() }}</p>
      @if (description()) {
        <p class="text-muted-foreground mt-1 text-sm">{{ description() }}</p>
      }
    </div>
    <div class="flex flex-wrap justify-center gap-2"><ng-content /></div>
  `,
})
export class EmptyState {
  readonly title = input.required<string>();
  readonly description = input<string | null>(null);
  readonly icon = input('lucideInbox');
}

/** Erro com "Tentar novamente". Com dados antigos na tela, use a variante compacta. */
@Component({
  selector: 'app-error-state',
  imports: [NgIcon, HlmButton],
  providers: [provideIcons({ lucideCircleAlert, lucideRefreshCw, lucideWifiOff, lucideShieldX })],
  host: { role: 'alert' },
  template: `
    @if (compact()) {
      <div class="border-destructive/30 bg-destructive/5 text-destructive flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
        <ng-icon [name]="icon()" class="shrink-0" />
        <span class="min-w-0 flex-1">{{ message() }}</span>
        <button hlmBtn size="xs" variant="ghost" type="button" (click)="retry.emit()">
          <ng-icon name="lucideRefreshCw" /> Tentar novamente
        </button>
      </div>
    } @else {
      <div class="flex flex-col items-center gap-3 px-6 py-12 text-center">
        <div class="bg-destructive/10 text-destructive flex size-10 items-center justify-center rounded-lg">
          <ng-icon [name]="icon()" class="text-[20px]" />
        </div>
        <div class="max-w-md">
          <p class="font-medium">{{ title() }}</p>
          <p class="text-muted-foreground mt-1 text-sm">{{ message() }}</p>
        </div>
        <button hlmBtn variant="outline" type="button" (click)="retry.emit()">
          <ng-icon name="lucideRefreshCw" /> Tentar novamente
        </button>
      </div>
    }
  `,
})
export class ErrorState {
  readonly error = input<ApiError | null>(null);
  readonly compact = input(false);
  readonly title = input('Não foi possível carregar');
  readonly retry = output<void>();

  protected message(): string {
    const e = this.error();
    if (!e) return 'Tente novamente em instantes.';
    return this.compact() && e.code !== 'network' ? `Não foi possível atualizar — ${e.message}` : e.message;
  }

  protected icon(): string {
    const code = this.error()?.code;
    return code === 'network' || code === 'timeout' ? 'lucideWifiOff' : code === 'forbidden' ? 'lucideShieldX' : 'lucideCircleAlert';
  }
}
