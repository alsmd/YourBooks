import type { Routes } from '@angular/router';
import { guestsOnly, requireSession } from './core/auth/session-routing';

export const routes: Routes = [
  {
    path: 'login',
    title: 'Entrar · YourBooks',
    canActivate: [guestsOnly],
    loadComponent: () => import('./features/auth/auth-page').then(module => module.AuthPage),
  },
  {
    path: '',
    canActivate: [requireSession],
    loadComponent: () => import('./shared/layout/app-shell').then(module => module.AppShell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'catalogo' },
      {
        path: 'catalogo', title: 'Catálogo · YourBooks',
        loadComponent: () => import('./features/catalog/catalog-page').then(module => module.CatalogPage),
      },
      {
        path: 'digitalizar', title: 'Digitalizar · YourBooks',
        loadComponent: () => import('./features/scan/scan-page').then(module => module.ScanPage),
      },
      {
        path: 'configuracoes', title: 'Configurações · YourBooks',
        loadComponent: () => import('./features/settings/settings-page').then(module => module.SettingsPage),
      },
    ],
  },
  { path: '**', redirectTo: 'catalogo' },
];
