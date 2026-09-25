import { DestroyRef, Service, inject } from '@angular/core';
import { ConfirmService } from '@shared/ui/confirm-dialog';

export interface HasUnsavedChanges {
  hasUnsavedChanges(): boolean;
}

/**
 * Telas com edição em andamento. O guard de rota cobre a saída da rota; a
 * troca de projeto reaproveita a mesma rota (só muda o :slug) e por isso
 * pergunta aqui.
 */
@Service()
export class UnsavedChanges {
  private readonly confirm = inject(ConfirmService);
  private readonly sources = new Set<HasUnsavedChanges>();
  /** A próxima navegação já foi confirmada (não perguntar de novo no guard). */
  private confirmed = false;

  add(source: HasUnsavedChanges): void {
    this.sources.add(source);
  }

  delete(source: HasUnsavedChanges): void {
    this.sources.delete(source);
  }

  any(): boolean {
    return [...this.sources].some((s) => s.hasUnsavedChanges());
  }

  /** true = pode sair (nada pendente ou a pessoa confirmou). */
  async confirmLeave(): Promise<boolean> {
    if (this.consumeConfirmed() || !this.any()) return true;
    const ok = await this.ask();
    if (ok) this.confirmed = true;
    return ok;
  }

  /** Usado pelo guard de rota: pergunta só pela tela que está saindo. */
  async confirmFor(source: HasUnsavedChanges | null): Promise<boolean> {
    if (this.consumeConfirmed() || !source?.hasUnsavedChanges()) return true;
    return this.ask();
  }

  /** Fim da navegação confirmada: volta a perguntar nas próximas. */
  reset(): void {
    this.confirmed = false;
  }

  private consumeConfirmed(): boolean {
    const was = this.confirmed;
    this.confirmed = false;
    return was;
  }

  private ask(): Promise<boolean> {
    return this.confirm.ask({
      title: 'Descartar alterações?',
      description: 'Há alterações não salvas. Se sair agora, elas serão perdidas.',
      confirmLabel: 'Sair sem salvar',
      cancelLabel: 'Continuar editando',
      destructive: true,
    });
  }
}

/** Registra a tela enquanto ela existir (chamar no construtor). */
export function trackUnsavedChanges(source: HasUnsavedChanges): void {
  const registry = inject(UnsavedChanges);
  registry.add(source);
  inject(DestroyRef).onDestroy(() => registry.delete(source));
}
