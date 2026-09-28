import { Component, computed, effect, inject, input, linkedSignal, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucidePlus, lucideSearch, lucideStickyNote, lucideTrash2 } from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { firstValueFrom } from 'rxjs';
import type { PanelNote } from '@core/models';
import { NotesApi } from '@core/api-services/notes.api';
import { type ApiError, toApiError } from '@core/api/api-error';
import { type HasUnsavedChanges, trackUnsavedChanges } from '@core/state/unsaved-changes';
import { SessionService } from '@core/auth/session.service';
import { ConfirmService } from '@shared/ui/confirm-dialog';
import { TEXTAREA_CLASS } from '@shared/ui/form';
import { PageHeader } from '@shared/ui/page-header';
import { EmptyState, ErrorState } from '@shared/ui/states';

/** Notas da equipe: lista à esquerda, nota aberta (?nota=chave) à direita. */
@Component({
  selector: 'app-notes-page',
  imports: [HlmButton, HlmInput, HlmSkeleton, HlmSpinner, NgIcon, PageHeader, EmptyState, ErrorState],
  providers: [provideIcons({ lucidePlus, lucideSearch, lucideStickyNote, lucideTrash2 })],
  host: { class: 'flex flex-col gap-5', '(window:beforeunload)': 'onBeforeUnload($event)' },
  template: `
    <app-page-header title="Notas" description="Procedimentos e lembretes operacionais da equipe.">
      @if (canEdit()) {
        <button hlmBtn type="button" (click)="startNew()"><ng-icon name="lucidePlus" /> Nova nota</button>
      }
    </app-page-header>

    @if (status() === 'error') {
      <div class="rounded-xl border"><app-error-state [error]="error()" (retry)="load()" /></div>
    } @else if (status() === 'loading') {
      <div class="grid grid-cols-1 gap-4 md:grid-cols-[18rem_1fr]">
        <hlm-skeleton class="h-64 rounded-xl" />
        <hlm-skeleton class="h-80 rounded-xl" />
      </div>
    } @else {
      <div class="grid grid-cols-1 items-start gap-4 md:grid-cols-[18rem_1fr]">
        <nav aria-label="Notas" class="flex flex-col gap-2">
          <div class="relative">
            <ng-icon name="lucideSearch" class="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2" />
            <input hlmInput type="search" class="w-full ps-8" placeholder="Buscar nas notas" aria-label="Buscar nas notas" [value]="query()" (input)="query.set($any($event.target).value)" />
          </div>
          <ul class="flex flex-col gap-1">
            @for (n of filtered(); track n.key) {
              <li>
                <button
                  type="button"
                  class="focus-visible:ring-ring/50 flex w-full flex-col items-start rounded-lg px-3 py-2 text-left outline-none focus-visible:ring-2"
                  [class]="n.key === selected()?.key ? 'bg-muted' : 'hover:bg-muted/60'"
                  [attr.aria-current]="n.key === selected()?.key ? 'page' : null"
                  (click)="open(n.key)"
                >
                  <span class="w-full truncate text-sm font-medium">{{ n.title }}</span>
                  <span class="text-muted-foreground text-xs">{{ updated(n) }}</span>
                </button>
              </li>
            } @empty {
              <li class="text-muted-foreground px-3 py-2 text-sm">{{ query() ? 'Nenhuma nota encontrada.' : 'Nenhuma nota ainda.' }}</li>
            }
          </ul>
        </nav>

        <section class="bg-card ring-foreground/10 min-w-0 rounded-xl p-5 ring-1" aria-live="polite">
          @if (creating() || selected()) {
            <form class="flex flex-col gap-3" novalidate (submit)="save($event)">
              <label class="sr-only" for="note-title">Título</label>
              <input
                id="note-title"
                hlmInput
                class="h-10 text-base font-semibold"
                placeholder="Título da nota"
                [readOnly]="!canEdit()"
                [value]="title()"
                (input)="title.set($any($event.target).value)"
                [attr.aria-invalid]="titleError() || null"
                [attr.aria-describedby]="titleError() ? 'note-title-error' : null"
              />
              @if (titleError()) {
                <p id="note-title-error" class="text-destructive text-xs" role="alert">{{ titleError() }}</p>
              }
              @if (selected(); as n) {
                <p class="text-muted-foreground text-xs">
                  <span class="font-mono">{{ n.key }}</span> · atualizada {{ updated(n) }}
                </p>
              }
              @if (canEdit()) {
                <label class="sr-only" for="note-content">Conteúdo</label>
                <textarea
                  id="note-content"
                  rows="14"
                  [class]="textareaClass + ' min-h-72 font-sans leading-relaxed'"
                  placeholder="Escreva o procedimento. Texto simples; quebras de linha são mantidas."
                  [value]="content()"
                  (input)="content.set($any($event.target).value)"
                ></textarea>
                <div class="flex flex-wrap items-center gap-2">
                  @if (selected()) {
                    <button hlmBtn variant="ghost" type="button" class="text-destructive" (click)="remove()"><ng-icon name="lucideTrash2" /> Excluir</button>
                  }
                  <span class="ms-auto"></span>
                  @if (dirty()) {
                    <span class="text-muted-foreground text-sm" role="status">Alterações não salvas</span>
                    <button hlmBtn variant="ghost" type="button" (click)="discard()">Descartar</button>
                  }
                  <button hlmBtn type="submit" [disabled]="(!dirty() && !creating()) || saving()">
                    @if (saving()) {
                      <hlm-spinner class="size-4" aria-hidden="true" />
                    }
                    {{ creating() ? 'Criar nota' : 'Salvar' }}
                  </button>
                </div>
              } @else {
                <div class="text-sm leading-relaxed whitespace-pre-wrap">{{ content() || 'Sem conteúdo.' }}</div>
              }
            </form>
          } @else {
            <app-empty-state icon="lucideStickyNote" title="Escolha uma nota" [description]="notes().length ? 'Selecione uma nota na lista para ler ou editar.' : 'Crie a primeira nota da equipe.'" />
          }
        </section>
      </div>
    }
  `,
})
export class NotesPage implements HasUnsavedChanges {
  /** ?nota=chave (withComponentInputBinding). */
  readonly nota = input<string | undefined>();

  private readonly api = inject(NotesApi);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmService);
  private readonly session = inject(SessionService);

  protected readonly canEdit = computed(() => this.session.can('notas.edit'));
  protected readonly textareaClass = TEXTAREA_CLASS;
  protected readonly notes = signal<PanelNote[]>([]);
  protected readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly error = signal<ApiError | null>(null);
  protected readonly query = signal('');
  protected readonly creating = signal(false);
  protected readonly saving = signal(false);
  protected readonly titleError = signal<string | null>(null);

  protected readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    return this.notes().filter((n) => !q || n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q));
  });
  protected readonly selected = computed(() => (this.creating() ? null : (this.notes().find((n) => n.key === this.nota()) ?? null)));

  protected readonly title = linkedSignal(() => this.selected()?.title ?? '');
  protected readonly content = linkedSignal(() => this.selected()?.content ?? '');
  protected readonly dirty = computed(() => {
    const n = this.selected();
    if (this.creating()) return !!(this.title().trim() || this.content().trim());
    return !!n && (this.title() !== n.title || this.content() !== n.content);
  });

  constructor() {
    trackUnsavedChanges(this);
    void this.load();
    // Abrir outra nota pela URL sai do modo "nova nota".
    effect(() => {
      if (this.nota()) untracked(() => this.creating.set(false));
    });
  }

  async load(): Promise<void> {
    this.status.set('loading');
    try {
      this.notes.set(await firstValueFrom(this.api.list()));
      this.status.set('ready');
    } catch (err) {
      this.error.set(toApiError(err));
      this.status.set('error');
    }
  }

  protected updated(n: PanelNote): string {
    return new Date(n.updatedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });
  }

  protected async open(key: string): Promise<void> {
    if (key === this.nota() && !this.creating()) return;
    if (!(await this.canLeave())) return;
    this.creating.set(false);
    void this.router.navigate([], { queryParams: { nota: key } });
  }

  protected async startNew(): Promise<void> {
    if (!(await this.canLeave())) return;
    await this.router.navigate([], { queryParams: { nota: null } });
    this.creating.set(true);
    this.title.set('');
    this.content.set('');
    this.titleError.set(null);
    setTimeout(() => document.getElementById('note-title')?.focus());
  }

  protected discard(): void {
    if (this.creating()) {
      this.creating.set(false);
      return;
    }
    this.title.set(this.selected()?.title ?? '');
    this.content.set(this.selected()?.content ?? '');
    this.titleError.set(null);
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.canEdit() || this.saving()) return;
    const title = this.title().trim();
    if (!title) {
      this.titleError.set('Dê um título à nota.');
      document.getElementById('note-title')?.focus();
      return;
    }
    this.titleError.set(null);
    this.saving.set(true);
    try {
      if (this.creating()) {
        const note = await firstValueFrom(this.api.create(title, this.content()));
        this.notes.update((list) => [...list, note]);
        this.creating.set(false);
        await this.router.navigate([], { queryParams: { nota: note.key } });
        toast.success('Nota criada');
      } else {
        const key = this.selected()!.key;
        const note = await firstValueFrom(this.api.update(key, { title, content: this.content() }));
        this.notes.update((list) => list.map((n) => (n.key === key ? note : n)));
        toast.success('Nota salva');
      }
    } catch (err) {
      toast.error(toApiError(err).message);
    } finally {
      this.saving.set(false);
    }
  }

  protected async remove(): Promise<void> {
    const n = this.selected();
    if (!n) return;
    const ok = await this.confirm.ask({
      title: `Excluir "${n.title}"?`,
      description: 'A nota será apagada para toda a equipe. Não dá para desfazer.',
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.remove(n.key));
      this.notes.update((list) => list.filter((x) => x.key !== n.key));
      await this.router.navigate([], { queryParams: { nota: null } });
      toast.success('Nota excluída');
    } catch (err) {
      toast.error(toApiError(err).message);
    }
  }

  hasUnsavedChanges(): boolean {
    return this.dirty();
  }

  private async canLeave(): Promise<boolean> {
    if (!this.dirty()) return true;
    return this.confirm.ask({
      title: 'Descartar alterações?',
      description: 'A nota aberta tem alterações não salvas.',
      confirmLabel: 'Descartar',
      cancelLabel: 'Continuar editando',
      destructive: true,
    });
  }

  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.dirty()) event.preventDefault();
  }
}
