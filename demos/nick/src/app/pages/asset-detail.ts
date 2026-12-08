import { Component, computed, inject, input, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { STATUSES, Status } from '../core/models';
import { InventoryStore } from '../core/store';
import { StatusBadge } from '../shared/ui';

@Component({
  selector: 'mx-asset-detail',
  imports: [RouterLink, StatusBadge, DatePipe, FormsModule],
  template: `
    @if (asset(); as a) {
      <a routerLink="/assets" class="mb-4 inline-flex text-sm text-muted hover:text-fg">← All assets</a>

      @if (a.deleted) {
        <div class="card mb-4 border-red-400/40 bg-red-400/5 px-4 py-3 text-sm text-red-200">
          This asset was deleted. An administrator can restore it from Settings → Deleted assets.
        </div>
      }

      <div class="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div class="flex flex-wrap items-center gap-3">
            <h1 class="h-page">{{ a.name || a.serial }}</h1>
            <mx-status [status]="a.status" />
            @if (!a.tag) { <span class="badge border-amber-400/30 bg-amber-400/10 text-amber-300">needs tag</span> }
            @if (store.isPastReplacement(a)) { <span class="badge border-red-400/30 bg-red-400/10 text-red-300">past replacement year</span> }
          </div>
          <p class="mt-1 text-sm text-muted">{{ a.type }} · {{ a.model || 'Model not recorded' }}</p>
        </div>
        @if (editable()) {
          <div class="flex gap-2">
            <a [routerLink]="['/assets', a.id, 'edit']" class="btn btn-primary">Edit</a>
            <button class="btn btn-danger" (click)="confirmDelete.set(true)">Delete</button>
          </div>
        }
      </div>

      @if (confirmDelete()) {
        <div class="card mb-4 flex flex-wrap items-center gap-3 border-red-400/40 px-4 py-3" role="alertdialog">
          <span class="text-sm">Delete this asset? It is hidden from lists but an administrator can restore it.</span>
          <button class="btn btn-danger btn-sm" (click)="remove()">Delete</button>
          <button class="btn btn-ghost btn-sm" (click)="confirmDelete.set(false)">Cancel</button>
        </div>
      }

      @if (quickError()) {
        <div class="card mb-4 border-red-400/40 bg-red-400/5 px-4 py-3 text-sm text-red-200" role="alert">{{ quickError() }}</div>
      }

      @if (missing().length) {
        <div class="card mb-4 border-amber-400/30 bg-amber-400/5 px-4 py-3 text-sm text-amber-200">
          <b>Incomplete record.</b> Missing: {{ missing().join(', ') }}.
        </div>
      }

      <div class="grid gap-4 lg:grid-cols-3">
        <div class="space-y-4 lg:col-span-2">
          <section class="card card-pad">
            <h2 class="h-card mb-4">Identification</h2>
            <dl class="grid grid-cols-2 gap-x-6 gap-y-4 text-sm sm:grid-cols-3">
              <div><dt class="label">Serial number</dt><dd class="font-mono">{{ a.serial }}</dd></div>
              <div><dt class="label">Asset tag</dt><dd class="font-mono">{{ a.tag || '—' }}</dd></div>
              <div><dt class="label">Display name</dt><dd>{{ a.name || '—' }}</dd></div>
              <div><dt class="label">Type</dt><dd>{{ a.type }}</dd></div>
              <div><dt class="label">Model</dt><dd>{{ a.model || '—' }}</dd></div>
              <div><dt class="label">Received</dt><dd>{{ a.receivedDate ? (a.receivedDate | date: 'mediumDate') : '—' }}</dd></div>
            </dl>
          </section>

          <section class="card card-pad">
            <h2 class="h-card mb-4">Ownership &amp; use</h2>
            <dl class="grid grid-cols-2 gap-x-6 gap-y-4 text-sm sm:grid-cols-3">
              <div><dt class="label">Custodian</dt><dd>{{ a.custodian || '—' }}</dd></div>
              <div>
                <dt class="label">Assigned user</dt>
                <dd>
                  @if (store.canSeeAssignments()) {
                    {{ a.assignedUser }}
                    @if (store.inactivePeople().has(a.assignedUser)) { <span class="badge ml-1 border-slate-400/30 text-slate-300">inactive</span> }
                  } @else {
                    <span class="text-muted italic">Hidden for your role</span>
                  }
                </dd>
              </div>
              <div><dt class="label">Departments</dt><dd>{{ a.departments.join(', ') }}</dd></div>
              <div><dt class="label">Usage category</dt><dd>{{ a.category }}</dd></div>
            </dl>
          </section>

          <section class="card card-pad">
            <h2 class="h-card mb-4">Replacement</h2>
            <dl class="grid grid-cols-2 gap-x-6 gap-y-4 text-sm sm:grid-cols-3">
              <div>
                <dt class="label">Replacement FY</dt>
                <dd class="font-mono" [class.text-red-300]="store.isPastReplacement(a)">{{ a.replacementFY ? 'FY' + a.replacementFY : '—' }}</dd>
              </div>
            </dl>
          </section>

          <section class="card card-pad">
            <h2 class="h-card mb-3">Notes</h2>
            <p class="whitespace-pre-line text-sm" [class.text-muted]="!a.notes">{{ a.notes || 'No notes.' }}</p>
          </section>
        </div>

        <!-- Side column -->
        <div class="space-y-4">
          <section class="card card-pad">
            <h2 class="h-card mb-3">Location</h2>
            <div class="text-lg font-medium">{{ store.roomLabel(a.building, a.location, false) }}</div>
            <div class="text-xs text-muted">{{ store.buildingName(a.building) }}</div>
            @if (editable()) {
              <div class="mt-4 flex gap-2">
                <select class="input" [(ngModel)]="moveTo" aria-label="Move to">
                  @for (p of moveOptions(); track p.value) { <option [value]="p.value">{{ p.label }}</option> }
                </select>
                <button class="btn" [disabled]="store.atPlace(a, moveTo)" (click)="move()">Move</button>
              </div>
            }
          </section>

          @if (editable()) {
            <section class="card card-pad">
              <h2 class="h-card mb-3">Status</h2>
              <div class="flex gap-2">
                <select class="input" [(ngModel)]="statusTo" aria-label="Change status">
                  @for (s of statuses; track s) { <option [value]="s">{{ s }}</option> }
                </select>
                <button class="btn" [disabled]="statusTo === a.status" (click)="quick('status', statusTo)">Set</button>
              </div>
            </section>
          }

          <section class="card">
            <div class="flex border-b border-line text-sm" role="tablist">
              @for (t of tabs(); track t.id) {
                <button role="tab" [attr.aria-selected]="tab() === t.id" class="flex-1 px-3 py-2.5 transition"
                  [class]="tab() === t.id ? 'border-b-2 border-accent text-fg' : 'text-muted hover:text-fg'" (click)="tab.set(t.id)">{{ t.label }}</button>
              }
            </div>
            <ol class="max-h-96 space-y-3 overflow-auto p-4 text-sm">
              @switch (tab()) {
                @case ('loc') {
                  @for (h of a.locationHistory; track $index) {
                    <li class="border-l-2 border-line pl-3">
                      <div><span class="text-muted">{{ h.from }}</span> → <b>{{ h.to }}</b></div>
                      <div class="text-xs text-muted">{{ h.date | date: 'medium' }} · {{ h.by }}</div>
                    </li>
                  } @empty { <li class="text-muted">No moves recorded.</li> }
                }
                @case ('assign') {
                  @for (h of a.assignmentHistory; track $index) {
                    <li class="border-l-2 border-line pl-3">
                      <div class="text-xs text-muted">{{ h.field }}</div>
                      <div><span class="text-muted">{{ h.from }}</span> → <b>{{ h.to }}</b></div>
                      <div class="text-xs text-muted">{{ h.date | date: 'medium' }} · {{ h.by }}</div>
                    </li>
                  } @empty { <li class="text-muted">No changes recorded.</li> }
                }
                @case ('log') {
                  @for (e of log(); track e.id) {
                    <li class="border-l-2 border-line pl-3">
                      <div>{{ e.summary }}</div>
                      <div class="text-xs text-muted">{{ e.timestamp | date: 'medium' }} · {{ e.user }}</div>
                    </li>
                  } @empty { <li class="text-muted">No log entries since import.</li> }
                }
              }
            </ol>
          </section>

          <p class="text-xs text-muted">Last saved {{ a.updatedAt | date: 'medium' }} by {{ a.updatedBy }} · version {{ a.version }}</p>
        </div>
      </div>
    } @else {
      <div class="card card-pad text-center text-muted">Asset not found. <a routerLink="/assets" class="text-accent">Back to assets</a></div>
    }
  `,
})
export class AssetDetailPage {
  protected readonly store = inject(InventoryStore);
  private readonly router = inject(Router);
  readonly id = input.required<string>();

  protected readonly statuses = STATUSES;
  protected readonly asset = computed(() => this.store.byId(this.id()));
  protected readonly editable = computed(() => {
    const a = this.asset();
    return !!a && !a.deleted && this.store.canEdit(a);
  });
  protected readonly missing = computed(() => (this.asset() ? this.store.missingFields(this.asset()!) : []));
  protected readonly log = computed(() => this.store.auditLog().filter((e) => e.assetId === this.id()));
  protected readonly confirmDelete = signal(false);
  protected readonly quickError = signal('');
  protected readonly tab = signal<'loc' | 'assign' | 'log'>('loc');
  protected readonly tabs = computed(() => {
    const t: { id: 'loc' | 'assign' | 'log'; label: string }[] = [{ id: 'loc', label: 'Moves' }];
    if (this.store.canSeeAssignments()) t.push({ id: 'assign', label: 'Assignments' });
    if (this.store.canViewAudit()) t.push({ id: 'log', label: 'Log' });
    return t;
  });

  protected moveTo = '';
  protected statusTo: Status = 'In Use';

  ngOnInit() {
    const a = this.asset();
    if (a) {
      const roomValue = `${a.building}|${a.location}`;
      this.moveTo = this.moveOptions().some((p) => p.value === roomValue) ? roomValue : a.location;
      this.statusTo = a.status;
    }
  }

  /** Rooms in every building, so a machine can move between buildings. */
  protected readonly moveOptions = computed(() =>
    this.store.refs().rooms
      .slice()
      .sort((x, y) => x.buildingId.localeCompare(y.buildingId) || x.code.localeCompare(y.code))
      .map((r) => ({ value: `${r.buildingId}|${r.code}`, label: this.store.roomLabel(r.buildingId, r.code, true) }))
      .concat(['Unknown', 'Off-site', 'In Transit'].map((s) => ({ value: s, label: s }))),
  );

  move() {
    const a = this.asset()!;
    const [building, location] = this.moveTo.includes('|') ? this.moveTo.split('|') : [a.building, this.moveTo];
    const res = this.store.update(a.id, { ...this.store.toDraft(a), building, location }, a.version);
    this.quickError.set(res.ok ? '' : res.message + ' Open Edit to see which field needs fixing.');
  }

  quick(field: 'status', value: Status) {
    const a = this.asset()!;
    const draft = { ...this.store.toDraft(a), status: value };
    const res = this.store.update(a.id, draft, a.version);
    this.quickError.set(res.ok ? '' : res.message + ' Open Edit to see which field needs fixing.');
  }

  remove() {
    this.store.softDelete(this.id());
    this.router.navigate(['/assets']);
  }
}
