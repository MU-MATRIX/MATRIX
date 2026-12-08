import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ASSET_TYPES, STATUSES } from '../core/models';
import { AssetDraft, InventoryStore, ValidationResult, emptyDraft, fiscalYear } from '../core/store';

@Component({
  selector: 'mx-asset-form',
  imports: [FormsModule, RouterLink],
  template: `
    <a [routerLink]="id() ? ['/assets', id()] : '/assets'" class="mb-4 inline-flex text-sm text-muted hover:text-fg">← Cancel</a>
    <h1 class="h-page mb-1">{{ id() ? 'Edit asset' : 'Add asset' }}</h1>
    <p class="mb-6 text-sm text-muted">Fields marked * are required. Everything else can be filled in later. Until then the asset is flagged as an incomplete record.</p>

    @if (blocked()) {
      <div class="card card-pad text-sm text-muted">You don't have permission to edit this asset.</div>
    } @else {
    <form (ngSubmit)="save()" class="space-y-4" novalidate>
      @if (message()) {
        <div class="card flex flex-wrap items-center gap-3 border-red-400/40 bg-red-400/5 px-4 py-3 text-sm text-red-200" role="alert">
          <span class="flex-1">{{ message() }}</span>
          @if (conflict()) { <button type="button" class="btn btn-sm" (click)="reload()">Reload latest</button> }
        </div>
      }
      @if (v().warnings.length) {
        <ul class="card space-y-1 border-amber-400/30 bg-amber-400/5 px-4 py-3 text-sm text-amber-200">
          @for (w of v().warnings; track w) { <li>⚠ {{ w }}</li> }
        </ul>
      }

      <section class="card card-pad">
        <h2 class="h-card mb-4">Identification</h2>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label>
            <span class="label">Serial number *</span>
            <input class="input font-mono" name="serial" [(ngModel)]="d.serial" [class.invalid]="err('serial')" autocomplete="off" />
            @if (err('serial')) { <span class="field-error">{{ err('serial') }}</span> }
          </label>
          <label>
            <span class="label">Asset tag</span>
            <input class="input font-mono" name="tag" [(ngModel)]="d.tag" placeholder="MU-000000" [class.invalid]="err('tag')" />
            @if (err('tag')) { <span class="field-error">{{ err('tag') }}</span> }
          </label>
          <label>
            <span class="label">Display name</span>
            <input class="input" name="name" [(ngModel)]="d.name" placeholder="CH-310-01" />
          </label>
          <label>
            <span class="label">Type *</span>
            <select class="input" name="type" [(ngModel)]="d.type">@for (t of types; track t) { <option>{{ t }}</option> }</select>
          </label>
          <label>
            <span class="label">Model</span>
            <input class="input" name="model" [(ngModel)]="d.model" placeholder="Dell OptiPlex 7020" />
          </label>
          <label>
            <span class="label">Received date</span>
            <input class="input" type="date" name="receivedDate" [(ngModel)]="d.receivedDate" [class.invalid]="err('receivedDate')" />
            @if (err('receivedDate')) { <span class="field-error">{{ err('receivedDate') }}</span> }
          </label>
        </div>
      </section>

      <section class="card card-pad">
        <h2 class="h-card mb-4">Location, ownership &amp; status</h2>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label>
            <span class="label">Building *</span>
            <select class="input" name="building" [ngModel]="d.building" (ngModelChange)="setBuilding($event)" [class.invalid]="err('building')">
              @for (b of store.refs().buildings; track b.id) { <option [value]="b.id">{{ b.name }}</option> }
            </select>
            @if (err('building')) { <span class="field-error">{{ err('building') }}</span> }
          </label>
          <label>
            <span class="label">Room *</span>
            <select class="input" name="location" [(ngModel)]="d.location" [class.invalid]="err('location')">
              @for (l of store.locationOptions(d.building); track l) { <option [value]="l">{{ store.roomLabel(d.building, l, false) }}</option> }
            </select>
            @if (err('location')) { <span class="field-error">{{ err('location') }}</span> }
          </label>
          <label>
            <span class="label">Status *</span>
            <select class="input" name="status" [(ngModel)]="d.status">@for (s of statuses; track s) { <option>{{ s }}</option> }</select>
          </label>
          <label>
            <span class="label">Usage category *</span>
            <select class="input" name="category" [(ngModel)]="d.category">@for (c of store.refs().categories; track c) { <option>{{ c }}</option> }</select>
          </label>
          <label>
            <span class="label">Custodian *</span>
            <input class="input" name="custodian" list="people" [(ngModel)]="d.custodian" [class.invalid]="err('custodian')" />
            @if (err('custodian')) { <span class="field-error">{{ err('custodian') }}</span> }
          </label>
          <label>
            <span class="label">Assigned user *</span>
            <select class="input" name="assignedUser" [(ngModel)]="d.assignedUser">
              @for (p of assignees(); track p) { <option [value]="p">{{ p }}{{ store.inactivePeople().has(p) ? ' (inactive)' : '' }}</option> }
            </select>
          </label>
          <fieldset>
            <legend class="label">Departments *</legend>
            <div class="flex flex-wrap gap-2">
              @for (dep of store.refs().departments; track dep) {
                <label class="badge cursor-pointer py-1" [class]="d.departments.includes(dep) ? 'border-accent/60 bg-accent/10 text-accent' : 'border-line text-muted'">
                  <input type="checkbox" class="sr-only" [checked]="d.departments.includes(dep)" (change)="toggleDept(dep)" />
                  {{ dep }}
                </label>
              }
            </div>
            @if (err('departments')) { <span class="field-error">{{ err('departments') }}</span> }
          </fieldset>
        </div>
        <datalist id="people">@for (p of store.refs().people; track p.name) { <option [value]="p.name"></option> }</datalist>
      </section>

      <section class="card card-pad">
        <h2 class="h-card mb-4">Replacement</h2>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label>
            <span class="label">Replacement fiscal year</span>
            <input class="input font-mono" type="number" name="replacementFY" [(ngModel)]="d.replacementFY" [placeholder]="'e.g. ' + (fy + 4)" [class.invalid]="err('replacementFY')" />
            @if (err('replacementFY')) { <span class="field-error">{{ err('replacementFY') }}</span> }
          </label>
        </div>
      </section>

      <section class="card card-pad">
        <label>
          <span class="h-card mb-3 block">Notes</span>
          <textarea class="input min-h-24" name="notes" [(ngModel)]="d.notes"></textarea>
        </label>
      </section>

      <div class="flex flex-wrap items-center gap-3">
        <button type="submit" class="btn btn-primary">{{ id() ? 'Save changes' : 'Add asset' }}</button>
        <a [routerLink]="id() ? ['/assets', id()] : '/assets'" class="btn btn-ghost">Cancel</a>
        @if (id()) {
          <button type="button" class="btn btn-ghost btn-sm ml-auto text-muted" (click)="simulate()" title="Demo of NFR-11">
            Demo: simulate another user saving this record
          </button>
        }
      </div>
    </form>
    }
  `,
})
export class AssetFormPage {
  protected readonly store = inject(InventoryStore);
  private readonly router = inject(Router);
  readonly id = input<string>();

  protected readonly types = ASSET_TYPES;
  protected readonly statuses = STATUSES;
  protected readonly fy = fiscalYear();

  protected d: AssetDraft = emptyDraft();
  private version = 0;
  protected readonly submitted = signal(false);
  protected readonly message = signal('');
  protected readonly conflict = signal(false);
  protected readonly blocked = signal(false);
  /** Bumped on every check so v() recomputes against the current draft object. */
  private readonly tick = signal(0);

  protected readonly assignees = computed(() => {
    const opts = this.store.assigneeOptions();
    this.tick();
    return opts.includes(this.d.assignedUser) ? opts : [...opts, this.d.assignedUser];
  });

  ngOnInit() {
    const id = this.id();
    if (id) this.load(id);
    else {
      const u = this.store.user();
      this.d.building = this.store.activeBuilding() || this.store.refs().buildings[0]?.id || '';
      if (u?.department) this.d.departments = [u.department];
      this.d.custodian = u?.role === 'editor' ? u.name : '';
    }
  }

  private load(id: string) {
    const a = this.store.byId(id);
    if (!a || !this.store.canEdit(a)) {
      this.blocked.set(true);
      return;
    }
    this.d = this.store.toDraft(a);
    this.version = a.version;
    this.tick.update((n) => n + 1);
  }

  protected v(): ValidationResult {
    return this.store.validate(this.normalised(), this.id());
  }

  protected err(field: keyof AssetDraft): string | undefined {
    const e = this.v().errors[field];
    // Duplicate serial/tag errors show straight away; the rest after the first save attempt.
    if (field === 'serial' || field === 'tag') return this.d[field] ? e : this.submitted() ? e : undefined;
    return this.submitted() ? e : undefined;
  }

  setBuilding(id: string) {
    this.d.building = id;
    // Room numbers belong to a building, so clear the room if the new building doesn't have it.
    if (!this.store.locationOptions(id).includes(this.d.location)) this.d.location = 'Unknown';
  }

  toggleDept(dep: string) {
    this.d.departments = this.d.departments.includes(dep)
      ? this.d.departments.filter((x) => x !== dep)
      : [...this.d.departments, dep];
  }

  private normalised(): AssetDraft {
    return {
      ...this.d,
      receivedDate: this.d.receivedDate || null,
      replacementFY: this.d.replacementFY === null || (this.d.replacementFY as unknown) === '' ? null : Number(this.d.replacementFY),
    };
  }

  save() {
    this.submitted.set(true);
    const id = this.id();
    const res = id ? this.store.update(id, this.normalised(), this.version) : this.store.create(this.normalised());
    if (res.ok) {
      this.router.navigate(['/assets', res.id]);
    } else {
      this.message.set(res.message);
      this.conflict.set(res.message.includes('while you were editing'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  reload() {
    this.load(this.id()!);
    this.message.set('');
    this.conflict.set(false);
  }

  simulate() {
    this.store.simulateOtherUserEdit(this.id()!);
    this.message.set('');
  }
}
