import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ASSET_TYPES, Asset, STATUSES } from '../core/models';
import { InventoryStore } from '../core/store';
import { StatusBadge } from '../shared/ui';

type SortKey = 'name' | 'serial' | 'tag' | 'type' | 'location' | 'status' | 'replacementFY' | 'assignedUser';

const FLAGS = [
  { value: '', label: 'Any' },
  { value: 'needsTag', label: 'Needs tag' },
  { value: 'past', label: 'Past replacement year' },
  { value: 'lost', label: 'Unknown location / missing' },
  { value: 'incomplete', label: 'Incomplete record' },
  { value: 'dupName', label: 'Duplicate name' },
  { value: 'unassigned', label: 'Vacant or user inactive' },
];

@Component({
  selector: 'mx-asset-list',
  imports: [FormsModule, RouterLink, StatusBadge],
  template: `
    <div class="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="h-page">Assets</h1>
        <p class="text-sm text-muted">{{ filtered().length }} of {{ store.assets().length }} shown</p>
      </div>
      <div class="flex flex-wrap gap-2">
        @if (store.canCreate()) {
          <a routerLink="/assets/new" class="btn btn-primary">+ Add asset</a>
        }
      </div>
    </div>

    <!-- Search + filters (FR-26) -->
    <div class="card card-pad mb-4 space-y-4">
      <div class="relative">
        <svg class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input
          class="input pl-9"
          type="search"
          [placeholder]="store.canSeeAssignments() ? 'Search serial, tag, name, model, user or room…' : 'Search serial, tag, name, model or room…'"
          aria-label="Search assets"
          [ngModel]="q()"
          (ngModelChange)="q.set($event)"
        />
      </div>
      <div class="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        <label><span class="label">Type</span>
          <select class="input" [ngModel]="type()" (ngModelChange)="type.set($event)"><option value="">Any</option>@for (t of types; track t) {<option>{{ t }}</option>}</select>
        </label>
        <label><span class="label">Status</span>
          <select class="input" [ngModel]="status()" (ngModelChange)="status.set($event)"><option value="">Any</option>@for (s of statuses; track s) {<option>{{ s }}</option>}</select>
        </label>
        <label><span class="label">Department</span>
          <select class="input" [ngModel]="dept()" (ngModelChange)="dept.set($event)"><option value="">Any</option>@for (d of store.refs().departments; track d) {<option>{{ d }}</option>}</select>
        </label>
        <label><span class="label">Category</span>
          <select class="input" [ngModel]="cat()" (ngModelChange)="cat.set($event)"><option value="">Any</option>@for (c of store.refs().categories; track c) {<option>{{ c }}</option>}</select>
        </label>
        <label><span class="label">Location</span>
          <select class="input" [ngModel]="loc()" (ngModelChange)="loc.set($event)"><option value="">Any</option>@for (p of store.placeOptions(); track p.value) {<option [value]="p.value">{{ p.label }}</option>}</select>
        </label>
        <label><span class="label">Flag</span>
          <select class="input" [ngModel]="flag()" (ngModelChange)="flag.set($event)">@for (f of flags; track f.value) {<option [value]="f.value">{{ f.label }}</option>}</select>
        </label>
      </div>
      @if (anyFilter()) {
        <button class="btn btn-ghost btn-sm" (click)="clear()">Clear filters</button>
      }
    </div>

    <!-- Bulk move (FR-10) -->
    @if (selected().size) {
      <div class="card mb-4 flex flex-wrap items-center gap-3 border-accent/40 px-4 py-3">
        <span class="text-sm"><b>{{ selected().size }}</b> selected</span>
        <select class="input w-auto" [(ngModel)]="bulkRoom" aria-label="Move to room">
          <option value="">Move to…</option>
          @for (p of store.placeOptions(); track p.value) {<option [value]="p.value">{{ p.label }}</option>}
        </select>
        <button class="btn btn-primary btn-sm" [disabled]="!bulkRoom" (click)="moveSelected()">Move</button>
        <button class="btn btn-ghost btn-sm" (click)="clearSelection()">Clear</button>
        @if (bulkMsg()) { <span class="text-sm text-amber-300">{{ bulkMsg() }}</span> }
      </div>
    }

    <div class="card overflow-hidden">
      <div class="max-h-[65vh] overflow-auto">
        <table class="table">
          <thead>
            <tr>
              @if (store.canCreate()) {
                <th class="w-10"><input type="checkbox" aria-label="Select all editable" [checked]="allSelected()" (change)="toggleAll()" class="accent-[var(--color-accent)]" /></th>
              }
              @for (c of columns(); track c.key) {
                <th>
                  <button class="inline-flex items-center gap-1 uppercase hover:text-fg" (click)="sortBy(c.key)">
                    {{ c.label }}
                    @if (sort().key === c.key) { <span aria-hidden="true">{{ sort().dir === 1 ? '↑' : '↓' }}</span> }
                  </button>
                </th>
              }
            </tr>
          </thead>
          <tbody>
            @for (a of filtered(); track a.id) {
              <tr class="cursor-pointer" (click)="open(a)">
                @if (store.canCreate()) {
                  <td (click)="$event.stopPropagation()">
                    <input type="checkbox" class="accent-[var(--color-accent)]" [disabled]="!store.canEdit(a)" [checked]="selected().has(a.id)" (change)="toggle(a.id)" [attr.aria-label]="'Select ' + a.name" />
                  </td>
                }
                <td>
                  <div class="font-medium">{{ a.name || '—' }}</div>
                  <div class="text-xs text-muted">{{ a.model }}</div>
                  @if (store.duplicateNames().has(a.name)) { <span class="badge mt-1 border-amber-400/30 text-amber-300">duplicate name</span> }
                </td>
                <td class="font-mono text-xs">{{ a.serial }}</td>
                <td class="font-mono text-xs">
                  @if (a.tag) { {{ a.tag }} } @else { <span class="badge border-amber-400/30 bg-amber-400/10 text-amber-300">needs tag</span> }
                </td>
                <td>{{ a.type }}</td>
                <td>
                  <span [class.text-amber-300]="a.location === 'Unknown'">{{ store.place(a) }}</span>
                </td>
                @if (store.canSeeAssignments()) {
                  <td>
                    {{ a.assignedUser }}
                    @if (store.inactivePeople().has(a.assignedUser)) { <span class="badge ml-1 border-slate-400/30 text-slate-300">inactive</span> }
                  </td>
                }
                <td><mx-status [status]="a.status" /></td>
                <td class="font-mono text-xs" [class.text-red-300]="store.isPastReplacement(a)">
                  {{ a.replacementFY ? 'FY' + a.replacementFY : '—' }}
                </td>
              </tr>
            } @empty {
              <tr><td colspan="9" class="py-10 text-center text-muted">No assets match these filters.</td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class AssetListPage {
  protected readonly store = inject(InventoryStore);
  private readonly router = inject(Router);
  protected readonly types = ASSET_TYPES;
  protected readonly statuses = STATUSES;
  protected readonly flags = FLAGS;

  private readonly qp = inject(ActivatedRoute).snapshot.queryParamMap;
  protected readonly q = signal(this.qp.get('q') ?? '');
  protected readonly type = signal(this.qp.get('type') ?? '');
  protected readonly status = signal(this.qp.get('status') ?? '');
  protected readonly dept = signal(this.qp.get('dept') ?? '');
  protected readonly cat = signal(this.qp.get('cat') ?? '');
  protected readonly loc = signal(this.qp.get('loc') ?? '');
  protected readonly flag = signal(this.qp.get('flag') ?? '');
  protected readonly sort = signal<{ key: SortKey; dir: 1 | -1 }>({ key: 'name', dir: 1 });
  protected readonly selected = signal(new Set<string>());
  protected readonly bulkMsg = signal('');
  protected bulkRoom = '';

  protected readonly columns = computed(() => {
    const cols: { key: SortKey; label: string }[] = [
      { key: 'name', label: 'Name' },
      { key: 'serial', label: 'Serial' },
      { key: 'tag', label: 'Tag' },
      { key: 'type', label: 'Type' },
      { key: 'location', label: 'Room' },
    ];
    if (this.store.canSeeAssignments()) cols.push({ key: 'assignedUser', label: 'Assigned to' });
    cols.push({ key: 'status', label: 'Status' }, { key: 'replacementFY', label: 'Replace' });
    return cols;
  });

  protected readonly anyFilter = computed(
    () => !!(this.q() || this.type() || this.status() || this.dept() || this.cat() || this.loc() || this.flag()),
  );

  protected readonly filtered = computed(() => {
    const q = this.q().trim().toLowerCase();
    const seeUsers = this.store.canSeeAssignments();
    const { key, dir } = this.sort();
    const dup = this.store.duplicateNames();
    const inactive = this.store.inactivePeople();
    return this.store
      .assets()
      .filter((a) => {
        if (q) {
          const hay = [a.serial, a.tag, a.name, a.model, this.store.place(a), this.store.roomLabel(a.building, a.location, true), seeUsers ? a.assignedUser : '']
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (this.type() && a.type !== this.type()) return false;
        if (this.status() && a.status !== this.status()) return false;
        if (this.dept() && !a.departments.includes(this.dept())) return false;
        if (this.cat() && a.category !== this.cat()) return false;
        if (this.loc() && !this.store.atPlace(a, this.loc())) return false;
        switch (this.flag()) {
          case 'needsTag': return !a.tag;
          case 'past': return this.store.isPastReplacement(a);
          case 'lost': return a.location === 'Unknown' || a.status === 'Missing';
          case 'incomplete': return this.store.missingFields(a).length > 0;
          case 'dupName': return dup.has(a.name);
          case 'unassigned': return a.assignedUser === 'Vacant' || (seeUsers && inactive.has(a.assignedUser));
        }
        return true;
      })
      .sort((a, b) => {
        const x = a[key] ?? '';
        const y = b[key] ?? '';
        return (x < y ? -1 : x > y ? 1 : 0) * dir;
      });
  });

  protected readonly allSelected = computed(() => {
    const editable = this.filtered().filter((a) => this.store.canEdit(a));
    return editable.length > 0 && editable.every((a) => this.selected().has(a.id));
  });

  sortBy(key: SortKey) {
    this.sort.update((s) => ({ key, dir: s.key === key ? ((-s.dir) as 1 | -1) : 1 }));
  }

  toggle(id: string) {
    this.selected.update((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  }

  toggleAll() {
    const editable = this.filtered().filter((a) => this.store.canEdit(a));
    this.selected.set(this.allSelected() ? new Set() : new Set(editable.map((a) => a.id)));
  }

  moveSelected() {
    const res = this.store.moveMany([...this.selected()], this.bulkRoom);
    if (res.ok) {
      this.bulkMsg.set('');
      this.selected.set(new Set());
      this.bulkRoom = '';
    } else this.bulkMsg.set(res.message);
  }

  clearSelection() {
    this.selected.set(new Set());
  }

  clear() {
    [this.q, this.type, this.status, this.dept, this.cat, this.loc, this.flag].forEach((s) => s.set(''));
  }

  open(a: Asset) {
    this.router.navigate(['/assets', a.id]);
  }

}
