import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Inventory } from './inventory';
import { Role } from './models';
import { AssetList } from './asset-list/asset-list';
import { Dashboard } from './dashboard/dashboard';
import { AuditLog } from './audit-log/audit-log';

@Component({
  imports: [FormsModule, AssetList, Dashboard, AuditLog],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly title = signal('cipher-demo');
  inv = inject(Inventory);
  tab = signal<'assets' | 'dashboard' | 'log'>('assets');
  roles: Role[] = ['Administrator', 'Viewer'];
}