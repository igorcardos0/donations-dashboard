import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideConstruction } from '@ng-icons/lucide';
import { map } from 'rxjs';
import { PageHeader } from '@shared/ui/page-header';

interface SoonData {
  title: string;
  phase: string;
  bullets: string[];
}

/** Telas das próximas fases: mostram o que vai existir, sem quebrar a navegação. */
@Component({
  selector: 'app-coming-soon-page',
  imports: [PageHeader, NgIcon],
  providers: [provideIcons({ lucideConstruction })],
  host: { class: 'flex flex-col gap-6' },
  template: `
    <app-page-header [title]="data().title" description="Esta tela faz parte de uma próxima fase do redesign." />
    <section class="bg-card ring-foreground/10 flex flex-col gap-4 rounded-xl p-6 ring-1 sm:flex-row">
      <div class="bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-lg">
        <ng-icon name="lucideConstruction" class="text-[20px]" />
      </div>
      <div class="min-w-0">
        <p class="font-medium">
          Em construção · fase {{ data().phase }}
        </p>
        @if (data().bullets.length) {
          <ul class="text-muted-foreground mt-2 list-disc space-y-1 ps-5 text-sm">
            @for (b of data().bullets; track b) {
              <li>{{ b }}</li>
            }
          </ul>
        }
        <p class="text-muted-foreground mt-3 text-xs">
          O desenho completo está no plano (docs/ux/04-telas.md). A navegação, as permissões e o backend simulado já cobrem esta rota.
        </p>
      </div>
    </section>
  `,
})
export class ComingSoonPage {
  private readonly route = inject(ActivatedRoute);
  private readonly raw = toSignal(this.route.data.pipe(map((d) => d['soon'] as SoonData | undefined)));
  protected readonly data = computed<SoonData>(() => this.raw() ?? { title: 'Em breve', phase: '—', bullets: [] });
}
