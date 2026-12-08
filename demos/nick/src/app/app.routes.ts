import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { InventoryStore } from './core/store';
import { Role } from './core/models';

const signedIn: CanActivateFn = () =>
  inject(InventoryStore).user() ? true : inject(Router).createUrlTree(['/login']);

const roles =
  (...allowed: Role[]): CanActivateFn =>
  () => {
    const u = inject(InventoryStore).user();
    return u && allowed.includes(u.role) ? true : inject(Router).createUrlTree(['/dashboard']);
  };

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./pages/login').then((m) => m.LoginPage), title: 'Sign in · MATRIX' },
  {
    path: '',
    canActivate: [signedIn],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', loadComponent: () => import('./pages/dashboard').then((m) => m.DashboardPage), title: 'Dashboard · MATRIX' },
      { path: 'assets', loadComponent: () => import('./pages/asset-list').then((m) => m.AssetListPage), title: 'Assets · MATRIX' },
      {
        path: 'assets/new',
        canActivate: [roles('admin', 'editor')],
        loadComponent: () => import('./pages/asset-form').then((m) => m.AssetFormPage),
        title: 'New asset · MATRIX',
      },
      { path: 'assets/:id', loadComponent: () => import('./pages/asset-detail').then((m) => m.AssetDetailPage), title: 'Asset · MATRIX' },
      {
        path: 'assets/:id/edit',
        canActivate: [roles('admin', 'editor')],
        loadComponent: () => import('./pages/asset-form').then((m) => m.AssetFormPage),
        title: 'Edit asset · MATRIX',
      },
      { path: 'forecast', loadComponent: () => import('./pages/forecast').then((m) => m.ForecastPage), title: 'Replacement forecast · MATRIX' },
      {
        path: 'audit',
        canActivate: [roles('admin', 'editor')],
        loadComponent: () => import('./pages/audit-log').then((m) => m.AuditLogPage),
        title: 'Audit log · MATRIX',
      },
      {
        path: 'admin',
        canActivate: [roles('admin')],
        loadComponent: () => import('./pages/admin').then((m) => m.AdminPage),
        title: 'Settings · MATRIX',
      },
    ],
  },
  { path: '**', redirectTo: 'dashboard' },
];
