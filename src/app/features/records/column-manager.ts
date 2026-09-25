import { CdkDrag, type CdkDragDrop, CdkDragHandle, CdkDropList } from '@angular/cdk/drag-drop';
import { Component, computed, inject } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowDown, lucideArrowUp, lucideCheck, lucideColumns3, lucideGripVertical, lucideRotateCcw } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmPopoverImports } from '@spartan-ng/helm/popover';
import { COLUMN_BY_ID, GROUP_LABELS, PRESETS, type ColumnPreset } from './columns';
import { RecordsStore } from './records.store';

/** Presets de colunas + lista completa (mostrar/ocultar e reordenar). */
@Component({
  selector: 'app-column-manager',
  imports: [HlmButton, HlmPopoverImports, NgIcon, CdkDropList, CdkDrag, CdkDragHandle],
  providers: [provideIcons({ lucideColumns3, lucideCheck, lucideGripVertical, lucideArrowUp, lucideArrowDown, lucideRotateCcw })],
  template: `
    <hlm-popover align="end">
      <button hlmBtn hlmPopoverTrigger variant="outline" type="button" aria-label="Colunas da tabela">
        <ng-icon name="lucideColumns3" /> <span class="hidden lg:inline">Colunas</span>
      </button>
      <hlm-popover-content *hlmPopoverPortal="let ctx" class="w-80 p-0">
        <div class="border-b p-3">
          <p class="mb-2 text-sm font-medium">Conjunto de colunas</p>
          <div class="grid grid-cols-3 gap-1">
            @for (p of presets; track p.key) {
              <button
                hlmBtn
                size="sm"
                type="button"
                [variant]="store.activePreset() === p.key ? 'default' : 'outline'"
                [attr.aria-pressed]="store.activePreset() === p.key"
                [title]="p.hint"
                (click)="store.applyPreset(p.key)"
              >
                {{ p.label }}
              </button>
            }
          </div>
          <p class="text-muted-foreground mt-2 text-xs">{{ presetHint() }}</p>
        </div>
        <div class="max-h-80 overflow-y-auto p-1" cdkDropList (cdkDropListDropped)="drop($event)">
          @for (id of store.columns().order; track id; let i = $index) {
            <!-- A prévia do arrasto vai para o body sem fundo: sem cdkDragPreviewClass o texto se sobrepunha às linhas de baixo. -->
            <div
              class="hover:bg-muted/60 group flex items-center gap-2 rounded-md px-2 py-1"
              cdkDrag
              cdkDragLockAxis="y"
              cdkDragPreviewClass="bg-popover text-popover-foreground rounded-md shadow-lg ring-1 ring-foreground/15"
            >
              <ng-icon name="lucideGripVertical" cdkDragHandle class="text-muted-foreground cursor-grab" aria-hidden="true" />
              <label class="flex min-w-0 flex-1 items-center gap-2 text-sm">
                <input type="checkbox" class="accent-primary size-4" [checked]="isVisible(id)" (change)="store.setVisible(id, $any($event.target).checked)" />
                <span class="truncate">{{ label(id) }}</span>
                <span class="text-muted-foreground ms-auto shrink-0 text-[10px]">{{ group(id) }}</span>
              </label>
              <button type="button" class="text-muted-foreground hover:text-foreground rounded p-0.5 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100" [attr.aria-label]="'Mover ' + label(id) + ' para cima'" (click)="store.moveColumn(id, -1)" [disabled]="i === 0">
                <ng-icon name="lucideArrowUp" class="text-[13px]" />
              </button>
              <button type="button" class="text-muted-foreground hover:text-foreground rounded p-0.5 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100" [attr.aria-label]="'Mover ' + label(id) + ' para baixo'" (click)="store.moveColumn(id, 1)">
                <ng-icon name="lucideArrowDown" class="text-[13px]" />
              </button>
            </div>
          }
        </div>
        <div class="flex justify-between border-t p-2">
          <span class="text-muted-foreground self-center text-xs">Arraste o cabeçalho para ajustar a largura</span>
          <button hlmBtn variant="ghost" size="sm" type="button" (click)="store.resetColumns()"><ng-icon name="lucideRotateCcw" /> Restaurar</button>
        </div>
      </hlm-popover-content>
    </hlm-popover>
  `,
})
export class ColumnManager {
  protected readonly store = inject(RecordsStore);
  protected readonly presets = (Object.keys(PRESETS) as ColumnPreset[]).map((key) => ({ key, ...PRESETS[key] }));
  protected readonly presetHint = computed(() => {
    const p = this.store.activePreset();
    return p ? PRESETS[p].hint : 'Personalizado';
  });

  protected isVisible(id: string): boolean {
    return this.store.columns().visible.includes(id);
  }
  protected label(id: string): string {
    return COLUMN_BY_ID.get(id)?.label ?? id;
  }
  protected group(id: string): string {
    const g = COLUMN_BY_ID.get(id)?.group;
    return g ? GROUP_LABELS[g].split(' ')[0] : '';
  }
  protected drop(e: CdkDragDrop<unknown>): void {
    const order = [...this.store.columns().order];
    const [moved] = order.splice(e.previousIndex, 1);
    order.splice(e.currentIndex, 0, moved);
    this.store.reorder(order);
  }
}
