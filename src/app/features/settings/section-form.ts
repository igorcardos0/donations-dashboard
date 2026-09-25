import { Directive, computed, inject, linkedSignal, signal } from '@angular/core';
import { type FieldTree, submit } from '@angular/forms/signals';
import type { Funnel, UpdateFunnelPayload } from '@core/models';
import { type HasUnsavedChanges, trackUnsavedChanges } from '@core/state/unsaved-changes';
import { changedFields } from '@domain/project-settings';
import { SettingsStore } from './settings.store';

/**
 * Base das seções que editam o próprio projeto (PATCH /funnels/:id).
 * O modelo nasce do projeto salvo e volta a ele depois de salvar ou descartar;
 * "sujo" = o PATCH calculado não está vazio.
 */
@Directive({ host: { '(window:beforeunload)': 'onBeforeUnload($event)' } })
export abstract class SectionForm<M extends object> implements HasUnsavedChanges {
  protected readonly store = inject(SettingsStore);
  protected readonly funnel = computed(() => this.store.funnel()!);
  protected readonly model = linkedSignal(() => this.toModel(this.funnel()));
  protected readonly patch = computed(() => changedFields(this.funnel(), this.toPayload(this.model())));
  protected readonly dirty = computed(() => Object.keys(this.patch()).length > 0);
  protected readonly saving = signal(false);

  protected abstract readonly form: FieldTree<M>;
  protected abstract toModel(funnel: Funnel): M;
  protected abstract toPayload(model: M): UpdateFunnelPayload;

  constructor() {
    trackUnsavedChanges(this);
  }

  hasUnsavedChanges(): boolean {
    return this.dirty();
  }

  protected discard(): void {
    this.model.set(this.toModel(this.funnel()));
    this.form().reset();
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.store.canEdit() || this.saving()) return;
    const ok = await submit(this.form, async () => {
      this.saving.set(true);
      try {
        if (await this.store.save(this.patch())) this.form().reset();
      } finally {
        this.saving.set(false);
      }
      return undefined;
    });
    if (!ok) this.form().errorSummary()[0]?.fieldTree().focusBoundControl();
  }

  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.dirty()) event.preventDefault();
  }
}
