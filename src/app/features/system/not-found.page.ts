import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HlmButton } from '@spartan-ng/helm/button';
import { EmptyState } from '@shared/ui/states';

@Component({
  selector: 'app-not-found-page',
  imports: [EmptyState, HlmButton, RouterLink],
  template: `
    <app-empty-state icon="lucideSearch" title="Página não encontrada" description="O endereço pode ter mudado no novo painel.">
      <a hlmBtn variant="outline" routerLink="/">Ir para o início</a>
    </app-empty-state>
  `,
})
export class NotFoundPage {}
