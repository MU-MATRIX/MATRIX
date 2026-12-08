import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { InventoryStore } from './core/store';
import { APP } from './core/config';
import { FormsModule } from '@angular/forms';
import { Role } from './core/models';

interface NavItem {
  path: string;
  label: string;
  icon: string; // SVG path data (24x24, stroke)
  roles?: Role[];
}

const NAV: NavItem[] = [
  { path: '/dashboard', label: 'Dashboard', icon: 'M4 13h6V4H4zm10 7h6V11h-6zM4 20h6v-4H4zm10-11h6V4h-6z' },
  { path: '/assets', label: 'Assets', icon: 'M3 5h18v11H3zM8 20h8M12 16v4' },
  { path: '/forecast', label: 'Replacement', icon: 'M4 19V9m6 10V5m6 14v-7m4 7H2' },
  { path: '/audit', label: 'Audit log', icon: 'M12 8v4l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0', roles: ['admin', 'editor'] },
  { path: '/admin', label: 'Settings', icon: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4', roles: ['admin'] },
];

const ROLE_LABEL: Record<Role, string> = { admin: 'Administrator', editor: 'Custodian', viewer: 'Read-only' };

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, FormsModule],
  templateUrl: './app.html',
})
export class App {
  protected readonly store = inject(InventoryStore);
  private readonly router = inject(Router);
  protected readonly menuOpen = signal(false);
  protected readonly app = APP;

  protected readonly nav = computed(() => {
    const role = this.store.user()?.role;
    return NAV.filter((n) => !n.roles || (role && n.roles.includes(role)));
  });

  protected readonly roleLabel = computed(() => {
    const u = this.store.user();
    if (!u) return '';
    return ROLE_LABEL[u.role] + (u.department ? ` · ${u.department}` : '');
  });

  protected readonly initials = computed(() =>
    (this.store.user()?.name ?? '')
      .split(' ')
      .map((p) => p[0])
      .join('')
      .slice(0, 2),
  );

  signOut() {
    this.store.signOut();
    this.router.navigate(['/login']);
  }
}
