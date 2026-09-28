import { Service, inject } from '@angular/core';
import { SwUpdate, type VersionReadyEvent } from '@angular/service-worker';
import { toast } from '@spartan-ng/brain/sonner';
import { filter } from 'rxjs';

/** O app instalado fica aberto por dias: procura versão nova de tempos em tempos e ao voltar para ele. */
const CHECK_EVERY_MS = 30 * 60_000;

/**
 * Versões novas do painel (service worker, só no build de produção). Não
 * recarrega sozinho: a pessoa pode estar no meio de uma edição, então o aviso
 * fica na tela até ela escolher atualizar.
 */
@Service()
export class AppUpdates {
  private readonly sw = inject(SwUpdate);

  start(): void {
    if (!this.sw.isEnabled) return;
    this.sw.versionUpdates.pipe(filter((e): e is VersionReadyEvent => e.type === 'VERSION_READY')).subscribe(() => {
      toast.info('Nova versão do painel', {
        description: 'Atualize para usar a versão mais recente.',
        duration: Infinity,
        action: { label: 'Atualizar', onClick: () => location.reload() },
      });
    });
    // Cache do navegador limpo no meio do caminho: a versão aberta não consegue mais carregar partes que faltam.
    this.sw.unrecoverable.subscribe(() => {
      toast.error('O painel precisa recarregar', {
        description: 'Parte desta versão não está mais disponível.',
        duration: Infinity,
        action: { label: 'Recarregar', onClick: () => location.reload() },
      });
    });
    const check = () => void this.sw.checkForUpdate().catch(() => undefined);
    setInterval(check, CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check();
    });
  }
}
