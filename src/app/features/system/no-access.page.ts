import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HlmButton } from '@spartan-ng/helm/button';
import { EmptyState } from '@shared/ui/states';

@Component({
  selector: 'app-no-access-page',
  imports: [EmptyState, HlmButton, RouterLink],
  template: `
    <app-empty-state
      icon="lucideSearch"
      title="Você não tem acesso a esta área"
      description="Peça a um administrador para liberar a permissão na tela Equipe."
    >
      <a hlmBtn variant="outline" routerLink="/">Voltar ao início</a>
    </app-empty-state>
  `,
})
export class NoAccessPage {}
