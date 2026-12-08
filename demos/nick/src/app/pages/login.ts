import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { DEMO_USERS, InventoryStore } from '../core/store';
import { APP } from '../core/config';

@Component({
  selector: 'mx-login',
  template: `
    <div class="relative grid min-h-screen place-items-center overflow-hidden px-4">
      <div class="pointer-events-none absolute -top-40 left-1/2 h-[30rem] w-[60rem] -translate-x-1/2 rounded-full bg-accent/10 blur-3xl"></div>
      <div class="relative w-full max-w-md">
        <div class="mb-8 text-center">
          <div class="mx-auto mb-4 grid size-12 place-items-center rounded-xl bg-accent font-mono font-bold text-accent-ink">{{ app.logo }}</div>
          <h1 class="text-2xl font-semibold tracking-tight">Sign in to {{ app.name }}</h1>
          <p class="mt-1 text-sm text-muted">{{ app.tagline }} · {{ app.organization }}</p>
        </div>

        <div class="card card-pad">
          <p class="mb-4 text-sm text-muted">
            Interim sign-in for the demo. University single sign-on replaces this later. Pick a user to see what each role can do.
          </p>
          <ul class="space-y-2">
            @for (u of users; track u.id) {
              <li>
                <button
                  class="flex w-full items-center gap-3 rounded-lg border border-line bg-raised px-4 py-3 text-left transition hover:border-accent/60 hover:bg-line"
                  (click)="signIn(u.id)"
                >
                  <span class="grid size-9 shrink-0 place-items-center rounded-full bg-base text-xs font-semibold">
                    {{ initials(u.name) }}
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="block text-sm font-medium">{{ u.name }}</span>
                    <span class="block text-xs text-muted">{{ describe(u.role, u.department) }}</span>
                  </span>
                  <svg class="size-4 text-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 6 6 6-6 6" /></svg>
                </button>
              </li>
            }
          </ul>
        </div>
      </div>
    </div>
  `,
})
export class LoginPage {
  private readonly store = inject(InventoryStore);
  private readonly router = inject(Router);
  protected readonly users = DEMO_USERS;
  protected readonly app = APP;

  initials(n: string) {
    return n.split(' ').map((p) => p[0]).join('');
  }

  describe(role: string, dept?: string) {
    if (role === 'admin') return 'Administrator · full access';
    if (role === 'editor') return `Custodian · edits ${dept} assets`;
    return 'Read-only viewer · no assignment names';
  }

  signIn(id: string) {
    this.store.signIn(id);
    this.router.navigate(['/dashboard']);
  }
}
