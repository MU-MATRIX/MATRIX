import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuditAction } from '../core/models';
import { InventoryStore } from '../core/store';

const ACTION_STYLE: Record<AuditAction, string> = {
  create: 'border-emerald-400/30 text-emerald-300',
  edit: 'border-sky-400/30 text-sky-300',
  move: 'border-indigo-400/30 text-indigo-300',
  assign: 'border-fuchsia-400/30 text-fuchsia-300',
  status: 'border-amber-400/30 text-amber-300',
  import: 'border-teal-400/30 text-teal-300',
  delete: 'border-red-400/30 text-red-300',
  restore: 'border-lime-400/30 text-lime-300',
  settings: 'border-slate-400/30 text-slate-300',
};

@Component({
  selector: 'mx-audit-log',
  imports: [DatePipe, FormsModule, RouterLink],
  template: `
    <div class="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="h-page">Audit log</h1>
        <p class="text-sm text-muted">Every create, edit, move, status change, import and deletion. Entries are append-only and cannot be edited or deleted.</p>
      </div>
    </div>

    <div class="card card-pad mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <label class="lg:col-span-2"><span class="label">Search</span>
        <input class="input" type="search" placeholder="Asset, field or value…" [ngModel]="q()" (ngModelChange)="q.set($event)" />
      </label>
      <label><span class="label">Action</span>
        <select class="input" [ngModel]="action()" (ngModelChange)="action.set($event)">
          <option value="">Any</option>
          @for (a of actions; track a) { <option>{{ a }}</option> }
        </select>
      </label>
      <label><span class="label">User</span>
        <select class="input" [ngModel]="user()" (ngModelChange)="user.set($event)">
          <option value="">Anyone</option>
          @for (u of users(); track u) { <option>{{ u }}</option> }
        </select>
      </label>
      <label><span class="label">Since</span>
        <input class="input" type="date" [ngModel]="since()" (ngModelChange)="since.set($event)" />
      </label>
    </div>

    <div class="card overflow-hidden">
      <ul class="divide-y divide-line">
        @for (e of filtered(); track e.id) {
          <li class="px-5 py-3">
            <button class="flex w-full flex-wrap items-center gap-x-3 gap-y-1 text-left" (click)="toggle(e.id)" [attr.aria-expanded]="open().has(e.id)">
              <span class="badge {{ style[e.action] }}">{{ e.action }}</span>
              <span class="min-w-0 flex-1 text-sm">{{ e.summary }}</span>
              <span class="text-xs text-muted">{{ e.user }} · {{ e.timestamp | date: 'MMM d, y, h:mm a' }}</span>
              @if (e.changes.length) { <span class="text-xs text-muted">{{ open().has(e.id) ? '▾' : '▸' }} {{ e.changes.length }} field(s)</span> }
            </button>
            @if (open().has(e.id) && e.changes.length) {
              <table class="mt-3 w-full text-xs">
                <thead class="text-muted"><tr><th class="py-1 text-left font-medium">Field</th><th class="text-left font-medium">Before</th><th class="text-left font-medium">After</th></tr></thead>
                <tbody>
                  @for (c of e.changes; track c.field) {
                    <tr class="border-t border-line/60">
                      <td class="py-1.5 pr-4 text-muted">{{ c.field }}</td>
                      <td class="pr-4 text-red-300/90">{{ c.before }}</td>
                      <td class="text-emerald-300/90">{{ c.after }}</td>
                    </tr>
                  }
                </tbody>
              </table>
              @if (e.assetId) { <a [routerLink]="['/assets', e.assetId]" class="mt-2 inline-block text-xs text-accent hover:underline">Open asset →</a> }
            }
          </li>
        } @empty {
          <li class="px-5 py-10 text-center text-sm text-muted">No entries match.</li>
        }
      </ul>
    </div>
    <p class="mt-2 text-xs text-muted">Retention: 7 years (configurable). Showing {{ filtered().length }} of {{ store.auditLog().length }} entries.</p>
  `,
})
export class AuditLogPage {
  protected readonly store = inject(InventoryStore);
  protected readonly style = ACTION_STYLE;
  protected readonly actions = Object.keys(ACTION_STYLE) as AuditAction[];
  protected readonly q = signal('');
  protected readonly action = signal('');
  protected readonly user = signal('');
  protected readonly since = signal('');
  protected readonly open = signal(new Set<number>());

  protected readonly users = computed(() => [...new Set(this.store.auditLog().map((e) => e.user))].sort());

  protected readonly filtered = computed(() => {
    const q = this.q().toLowerCase();
    return this.store.auditLog().filter((e) => {
      if (this.action() && e.action !== this.action()) return false;
      if (this.user() && e.user !== this.user()) return false;
      if (this.since() && e.timestamp < this.since()) return false;
      if (q) {
        const hay = (e.summary + ' ' + e.changes.map((c) => `${c.field} ${c.before} ${c.after}`).join(' ')).toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  });

  toggle(id: number) {
    this.open.update((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  }

}
