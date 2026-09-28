import { Component, Service, computed, inject, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideShare, lucideSquarePlus } from '@ng-icons/lucide';
import { BrnDialogRef } from '@spartan-ng/brain/dialog';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { isIosDevice, isStandalone } from './platform';

/** O convite de instalação do Chrome/Edge (ainda fora do lib.dom do TypeScript). */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

declare global {
  interface Window {
    /** Guardado pelo index.html: o convite pode chegar antes de o Angular subir. */
    __sosInstallPrompt?: Event;
  }
}

/** Passo a passo do iPhone/iPad, onde o navegador não oferece o convite. */
@Component({
  selector: 'app-install-help-dialog',
  imports: [HlmButton, NgIcon],
  providers: [provideIcons({ lucideShare, lucideSquarePlus })],
  host: { class: 'flex flex-col gap-4' },
  template: `
    <div>
      <h2 class="text-base font-semibold">Instalar o Painel SOS</h2>
      <p class="text-muted-foreground mt-1 text-sm">No iPhone e no iPad a instalação é pelo menu do navegador:</p>
    </div>
    <ol class="flex list-decimal flex-col gap-2 ps-5 text-sm">
      <li>
        Toque em <strong class="font-medium">Compartilhar</strong>
        <ng-icon name="lucideShare" class="align-[-2px]" aria-hidden="true" /> (na barra do navegador, embaixo ou no topo).
      </li>
      <li>
        Escolha <strong class="font-medium">Adicionar à Tela de Início</strong>
        <ng-icon name="lucideSquarePlus" class="align-[-2px]" aria-hidden="true" />. Se não aparecer, role a lista até o fim.
      </li>
      <li>Toque em <strong class="font-medium">Adicionar</strong>. O painel passa a abrir pelo ícone, em tela cheia, como um app.</li>
    </ol>
    <div class="flex justify-end">
      <button hlmBtn type="button" (click)="ref.close()">Entendi</button>
    </div>
  `,
})
export class InstallHelpDialog {
  protected readonly ref = inject(BrnDialogRef);
}

/**
 * Painel como app instalável (PWA): guarda o convite do navegador e mostra o
 * caminho certo em cada aparelho. Some quando o painel já está instalado.
 */
@Service()
export class InstallService {
  private readonly dialog = inject(HlmDialogService);
  private readonly ios = isIosDevice(navigator.userAgent, navigator.platform, navigator.maxTouchPoints);
  private readonly deferred = signal<BeforeInstallPromptEvent | null>((window.__sosInstallPrompt as BeforeInstallPromptEvent | undefined) ?? null);
  readonly installed = signal(isStandalone(window));

  /** Há como instalar daqui: convite do navegador (Chrome, Edge, Android) ou o passo a passo do iPhone. */
  readonly available = computed(() => !this.installed() && (!!this.deferred() || this.ios));

  constructor() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferred.set(e as BeforeInstallPromptEvent);
    });
    window.addEventListener('appinstalled', () => {
      this.deferred.set(null);
      this.installed.set(true);
      toast.success('Painel SOS instalado', { description: 'Abra pelo ícone na tela de início ou na lista de apps.' });
    });
  }

  async install(): Promise<void> {
    const prompt = this.deferred();
    if (!prompt) {
      if (this.ios) this.dialog.open(InstallHelpDialog, { contentClass: 'sm:max-w-md' });
      return;
    }
    // O convite só pode ser usado uma vez; o navegador manda outro se a pessoa recusar.
    this.deferred.set(null);
    await prompt.prompt();
    await prompt.userChoice;
  }
}
