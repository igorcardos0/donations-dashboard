import { Directive, Pipe, type PipeTransform, TemplateRef, ViewContainerRef, effect, inject, input } from '@angular/core';
import { SessionService } from '../auth/session.service';

/**
 * `*appCan="'pixels.edit'"` ou `*appCan="['a', 'b']"` (qualquer uma).
 * Admin sempre passa (mesma regra do can/canAny do painel antigo).
 */
@Directive({ selector: '[appCan]' })
export class CanDirective {
  readonly appCan = input.required<string | readonly string[]>();
  private readonly session = inject(SessionService);
  private readonly tpl = inject(TemplateRef<unknown>);
  private readonly vcr = inject(ViewContainerRef);
  private shown = false;

  constructor() {
    effect(() => {
      const keys = this.appCan();
      const allowed = this.session.canAny(typeof keys === 'string' ? [keys] : keys);
      if (allowed && !this.shown) this.vcr.createEmbeddedView(this.tpl);
      if (!allowed && this.shown) this.vcr.clear();
      this.shown = allowed;
    });
  }
}

/** `[disabled]="!('abrigos.edit' | can)"` */
@Pipe({ name: 'can', pure: false })
export class CanPipe implements PipeTransform {
  private readonly session = inject(SessionService);
  transform(keys: string | readonly string[]): boolean {
    return this.session.canAny(typeof keys === 'string' ? [keys] : keys);
  }
}
