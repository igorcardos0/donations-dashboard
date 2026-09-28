import { Component, inject, viewChild } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { HlmSidebarImports } from '@spartan-ng/helm/sidebar';
import { ProjectsStore } from '@core/project/projects.store';
import { SentinelStore } from '@core/sentinel/sentinel.store';
import { CriticalBanner } from './critical-banner';
import { AppSidebar } from './sidebar';
import { CommandPalette } from './command-palette';
import { Topbar } from './topbar';

/** Estrutura da área logada: menu lateral + topo + conteúdo. */
@Component({
  selector: 'app-shell',
  imports: [HlmSidebarImports, RouterOutlet, AppSidebar, Topbar, CommandPalette, CriticalBanner],
  template: `
    <a
      href="#conteudo"
      class="bg-primary text-primary-foreground sr-only z-50 rounded-md px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >Pular para o conteúdo</a
    >
    <div hlmSidebarWrapper>
      <app-sidebar />
      <main hlmSidebarInset class="min-w-0">
        <app-topbar (openPalette)="palette().setOpen(true)" />
        <div id="conteudo" class="mx-auto w-full max-w-[1400px] flex-1 px-3 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-6 sm:pb-[max(1.5rem,env(safe-area-inset-bottom))]" tabindex="-1">
          <app-critical-banner />
          <router-outlet />
        </div>
      </main>
    </div>
    <app-command-palette />
  `,
})
export class AppShell {
  protected readonly palette = viewChild.required(CommandPalette);

  constructor() {
    void inject(ProjectsStore).ensureLoaded();
    // Um só polling do farol (60 s) alimenta o sino, a faixa e os cartões.
    inject(SentinelStore).start();
  }
}
