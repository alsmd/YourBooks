import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SessionStore } from '../../core/auth/session-store';
import { Brand } from '../ui/brand';
import { Icon } from '../ui/icon';

@Component({
  selector: 'app-shell',
  imports: [Brand, Icon, RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <div class="shell">
      <header class="mobile-header">
        <a routerLink="/catalogo" aria-label="YourBooks · Catálogo"><app-brand /></a>
        <a class="icon-btn profile" routerLink="/configuracoes" aria-label="Minha conta"><app-icon name="user-round" /></a>
      </header>

      <aside class="sidebar" aria-label="Menu">
        <a class="sidebar-brand" routerLink="/catalogo" aria-label="YourBooks · Catálogo"><app-brand /></a>
        <nav class="desktop-nav" aria-label="Navegação principal">
          @for (item of navigation; track item.path) {
            <a [routerLink]="item.path" routerLinkActive="selected" ariaCurrentWhenActive="page">
              <app-icon [name]="item.icon" /> {{ item.label }}
            </a>
          }
        </nav>
        <div class="sidebar-account">
          <span class="avatar"><app-icon name="user-round" [size]="18" /></span>
          <span class="account-email" [title]="session.user()?.email ?? ''">{{ session.user()?.email }}</span>
          <button class="icon-btn" type="button" title="Sair" aria-label="Sair" (click)="signOut()"><app-icon name="log-out" [size]="18" /></button>
        </div>
      </aside>

      <main id="content" class="workspace"><router-outlet /></main>

      <nav class="mobile-nav" aria-label="Navegação principal">
        @for (item of navigation; track item.path) {
          <a [routerLink]="item.path" routerLinkActive="selected" ariaCurrentWhenActive="page">
            <app-icon [name]="item.icon" [size]="21" />
            <span>{{ item.label }}</span>
          </a>
        }
      </nav>
    </div>
  `,
  styleUrl: './app-shell.scss',
})
export class AppShell {
  protected readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  protected readonly navigation = [
    { path: '/catalogo', label: 'Catálogo', icon: 'library-big' },
    { path: '/digitalizar', label: 'Digitalizar', icon: 'scan-line' },
    { path: '/configuracoes', label: 'Configurações', icon: 'settings' },
  ];

  protected signOut(): void {
    this.session.clear();
    void this.router.navigate(['/login']);
  }
}
