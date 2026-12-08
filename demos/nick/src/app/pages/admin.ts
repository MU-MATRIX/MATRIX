import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { InventoryStore } from '../core/store';

type Tab = 'buildings' | 'rooms' | 'departments' | 'categories' | 'people' | 'deleted';
type SimpleList = 'departments' | 'categories';

@Component({
  selector: 'mx-admin',
  imports: [FormsModule, RouterLink],
  template: `
    <h1 class="h-page">Settings</h1>
    <p class="mb-6 text-sm text-muted">Reference lists used across the app. Changes take effect immediately and are recorded in the audit log.</p>

    <div class="mb-4 flex flex-wrap gap-1 border-b border-line" role="tablist">
      @for (t of tabs; track t.id) {
        <button role="tab" class="-mb-px border-b-2 px-4 py-2.5 text-sm transition" [attr.aria-selected]="tab() === t.id"
          [class]="tab() === t.id ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg'" (click)="select(t.id)">
          {{ t.label }}
        </button>
      }
    </div>

    @if (error()) {
      <div class="card mb-4 border-red-400/40 bg-red-400/5 px-4 py-3 text-sm text-red-200" role="alert">{{ error() }}</div>
    }

    @switch (tab()) {
      @case ('buildings') {
        <div class="card">
          <form class="flex flex-wrap items-end gap-3 border-b border-line p-4" (ngSubmit)="addBuilding()">
            <label><span class="label">Code</span><input class="input w-24 font-mono uppercase" name="bid" maxlength="6" placeholder="JH" [(ngModel)]="newBuilding.id" /></label>
            <label class="flex-1"><span class="label">Full name</span><input class="input" name="bname" placeholder="Johnston Hall" [(ngModel)]="newBuilding.name" /></label>
            <label><span class="label">Short name</span><input class="input w-36" name="bshort" placeholder="Johnston" [(ngModel)]="newBuilding.short" /></label>
            <button class="btn btn-primary" type="submit">Add building</button>
          </form>
          <p class="border-b border-line px-5 py-3 text-xs text-muted">
            After adding a building, add its rooms on the Rooms tab. The short name appears next to room numbers, e.g. “Cudahy 310”.
          </p>
          <table class="table">
            <thead><tr><th>Code</th><th>Name</th><th>Short name</th><th>Rooms</th><th>Assets</th><th></th></tr></thead>
            <tbody>
              @for (b of store.refs().buildings; track b.id) {
                <tr>
                  <td class="font-mono">{{ b.id }}</td>
                  <td>{{ b.name }}</td>
                  <td>{{ b.short }}</td>
                  <td class="font-mono">{{ roomCount(b.id) }}</td>
                  <td class="font-mono">{{ assetCount(b.id) }}</td>
                  <td class="text-right"><button class="btn btn-ghost btn-sm" (click)="removeBuilding(b.id)">Remove</button></td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
      @case ('rooms') {
        <div class="card">
          <form class="flex flex-wrap items-end gap-3 border-b border-line p-4" (ngSubmit)="addRoom()">
            <label><span class="label">Building</span>
              <select class="input w-56" name="rb" [(ngModel)]="newRoom.buildingId">
                @for (b of store.refs().buildings; track b.id) { <option [value]="b.id">{{ b.name }}</option> }
              </select>
            </label>
            <label><span class="label">Room number</span><input class="input w-28 font-mono" name="code" [(ngModel)]="newRoom.code" /></label>
            <label><span class="label">Floor</span><input class="input w-20" type="number" name="floor" [(ngModel)]="newRoom.floor" /></label>
            <label class="flex-1"><span class="label">Label (optional)</span><input class="input" name="label" [(ngModel)]="newRoom.label" /></label>
            <button class="btn btn-primary" type="submit">Add room</button>
          </form>
          <table class="table">
            <thead><tr><th>Building</th><th>Room</th><th>Floor</th><th>Label</th><th>Assets</th><th></th></tr></thead>
            <tbody>
              @for (r of rooms(); track r.buildingId + r.code) {
                <tr>
                  <td>{{ store.buildingName(r.buildingId) }}</td>
                  <td class="font-mono">{{ r.code }}</td>
                  <td>{{ r.floor }}</td>
                  <td>{{ r.label || '—' }}</td>
                  <td class="font-mono">{{ roomAssets(r.buildingId, r.code) }}</td>
                  <td class="text-right"><button class="btn btn-ghost btn-sm" (click)="removeRoom(r.buildingId, r.code)">Remove</button></td>
                </tr>
              } @empty {
                <tr><td colspan="6" class="py-10 text-center text-muted">No rooms yet in this building.</td></tr>
              }
            </tbody>
          </table>
        </div>
      }
      @case ('people') {
        <div class="card">
          <form class="flex flex-wrap items-end gap-3 border-b border-line p-4" (ngSubmit)="addPerson()">
            <label class="flex-1"><span class="label">Name</span><input class="input" name="person" [(ngModel)]="newItem" /></label>
            <button class="btn btn-primary" type="submit">Add person</button>
          </form>
          <table class="table">
            <thead><tr><th>Name</th><th>Assigned machines</th><th>Status</th><th></th></tr></thead>
            <tbody>
              @for (p of store.refs().people; track p.name) {
                <tr>
                  <td>{{ p.name }}</td>
                  <td class="font-mono">{{ assignedCount(p.name) }}</td>
                  <td>
                    @if (p.inactive) { <span class="badge border-slate-400/30 text-slate-300">Inactive</span> }
                    @else { <span class="badge border-emerald-400/30 text-emerald-300">Active</span> }
                  </td>
                  <td class="text-right">
                    <button class="btn btn-ghost btn-sm" (click)="toggleActive(p.name)">{{ p.inactive ? 'Mark active' : 'Mark inactive' }}</button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
      @case ('deleted') {
        <div class="card">
          <table class="table">
            <thead><tr><th>Asset</th><th>Serial</th><th>Building</th><th>Deleted by</th><th></th></tr></thead>
            <tbody>
              @for (a of store.deletedAssets(); track a.id) {
                <tr>
                  <td><a [routerLink]="['/assets', a.id]" class="text-accent hover:underline">{{ a.name || a.serial }}</a></td>
                  <td class="font-mono text-xs">{{ a.serial }}</td>
                  <td>{{ store.buildingName(a.building) }}</td>
                  <td class="text-muted">{{ a.updatedBy }}</td>
                  <td class="text-right"><button class="btn btn-sm" (click)="store.restore(a.id)">Restore</button></td>
                </tr>
              } @empty {
                <tr><td colspan="5" class="py-10 text-center text-muted">No deleted assets.</td></tr>
              }
            </tbody>
          </table>
        </div>
      }
      @default {
        <div class="card">
          <form class="flex flex-wrap items-end gap-3 border-b border-line p-4" (ngSubmit)="addItem()">
            <label class="flex-1"><span class="label">New value</span><input class="input" name="item" [(ngModel)]="newItem" /></label>
            <button class="btn btn-primary" type="submit">Add</button>
          </form>
          <ul class="divide-y divide-line">
            @for (item of simpleList(); track item) {
              <li class="flex items-center justify-between px-5 py-2.5 text-sm">
                <span>{{ item }}</span>
                <span class="flex items-center gap-4">
                  <span class="font-mono text-xs text-muted">{{ simpleUsage(item) }} assets</span>
                  <button class="btn btn-ghost btn-sm" (click)="removeItem(item)">Remove</button>
                </span>
              </li>
            }
          </ul>
        </div>
      }
    }

  `,
})
export class AdminPage {
  protected readonly store = inject(InventoryStore);
  protected readonly tabs: { id: Tab; label: string }[] = [
    { id: 'buildings', label: 'Buildings' },
    { id: 'rooms', label: 'Rooms' },
    { id: 'departments', label: 'Departments' },
    { id: 'categories', label: 'Usage categories' },
    { id: 'people', label: 'People' },
    { id: 'deleted', label: 'Deleted assets' },
  ];
  protected readonly tab = signal<Tab>('buildings');
  protected readonly error = signal('');
  protected newItem = '';
  protected newBuilding = { id: '', name: '', short: '' };
  protected newRoom = { buildingId: this.store.activeBuilding() || this.store.refs().buildings[0]?.id || '', code: '', floor: 1, label: '' };

  /** Rooms in the building chosen in the header (or every building). */
  protected readonly rooms = computed(() => {
    const b = this.store.activeBuilding();
    return this.store
      .refs()
      .rooms.filter((r) => !b || r.buildingId === b)
      .sort((x, y) => x.buildingId.localeCompare(y.buildingId) || x.code.localeCompare(y.code));
  });

  protected readonly simpleList = computed(() => {
    const t = this.tab();
    return t === 'departments' || t === 'categories' ? this.store.refs()[t] : [];
  });

  select(t: Tab) {
    this.tab.set(t);
    this.error.set('');
    this.newItem = '';
  }

  roomCount(buildingId: string) {
    return this.store.refs().rooms.filter((r) => r.buildingId === buildingId).length;
  }

  assetCount(buildingId: string) {
    return this.store.allAssets().filter((a) => a.building === buildingId && !a.deleted).length;
  }

  roomAssets(buildingId: string, code: string) {
    return this.store.allAssets().filter((a) => a.building === buildingId && a.location === code && !a.deleted).length;
  }

  assignedCount(name: string) {
    return this.store.allAssets().filter((a) => a.assignedUser === name && !a.deleted).length;
  }

  simpleUsage(item: string) {
    const t = this.tab() as SimpleList;
    return this.store.allAssets().filter((a) =>
      t === 'departments' ? a.departments.includes(item) : a.category === item,
    ).length;
  }

  addBuilding() {
    const id = this.newBuilding.id.trim().toUpperCase();
    const name = this.newBuilding.name.trim();
    const short = this.newBuilding.short.trim() || name.split(' ')[0];
    if (!/^[A-Z0-9]{1,6}$/.test(id)) return this.error.set('Enter a short code of 1–6 letters or digits, e.g. JH.');
    if (!name) return this.error.set('Enter the building name.');
    const list = this.store.refs().buildings;
    if (list.some((b) => b.id === id)) return this.error.set(`Code ${id} is already used.`);
    if (list.some((b) => b.name.toLowerCase() === name.toLowerCase())) return this.error.set(`${name} is already in the list.`);
    this.store.updateRefs((r) => r.buildings.push({ id, name, short }), `Added building ${name} (${id})`);
    this.newBuilding = { id: '', name: '', short: '' };
    this.newRoom.buildingId = id;
    this.error.set('');
  }

  removeBuilding(id: string) {
    const n = this.store.allAssets().filter((a) => a.building === id).length;
    if (n) return this.error.set(`${this.store.buildingName(id)} still has ${n} asset(s), including deleted ones. Move them to another building first.`);
    const name = this.store.buildingName(id);
    this.store.updateRefs((r) => {
      r.buildings = r.buildings.filter((b) => b.id !== id);
      r.rooms = r.rooms.filter((x) => x.buildingId !== id);
    }, `Removed building ${name} and its rooms`);
    if (this.store.activeBuilding() === id) this.store.setActiveBuilding('');
    this.error.set('');
  }

  addRoom() {
    const code = this.newRoom.code.trim();
    const b = this.newRoom.buildingId;
    if (!b) return this.error.set('Add a building first.');
    if (!code) return this.error.set('Enter a room number.');
    if (this.store.refs().rooms.some((r) => r.buildingId === b && r.code === code))
      return this.error.set(`Room ${code} is already listed in ${this.store.buildingName(b)}.`);
    this.store.updateRefs(
      (r) => r.rooms.push({ buildingId: b, code, floor: Number(this.newRoom.floor) || 0, label: this.newRoom.label.trim() || undefined }),
      `Added room ${code} in ${this.store.buildingName(b)}`,
    );
    this.newRoom = { ...this.newRoom, code: '', label: '' };
    this.error.set('');
  }

  removeRoom(buildingId: string, code: string) {
    const n = this.store.allAssets().filter((a) => a.building === buildingId && a.location === code).length;
    if (n) return this.error.set(`Room ${code} still has ${n} asset(s). Move them to another room first.`);
    this.store.updateRefs(
      (r) => (r.rooms = r.rooms.filter((x) => !(x.buildingId === buildingId && x.code === code))),
      `Removed room ${code} in ${this.store.buildingName(buildingId)}`,
    );
    this.error.set('');
  }

  addItem() {
    const t = this.tab() as SimpleList;
    const v = this.newItem.trim();
    if (!v) return;
    if (this.store.refs()[t].includes(v)) return this.error.set(`"${v}" is already in the list.`);
    this.store.updateRefs((r) => r[t].push(v), `Added "${v}" to ${t}`);
    this.newItem = '';
    this.error.set('');
  }

  removeItem(item: string) {
    const t = this.tab() as SimpleList;
    const n = this.simpleUsage(item);
    if (n) return this.error.set(`"${item}" is used by ${n} asset(s), so it can't be removed. Change those assets first.`);
    this.store.updateRefs((r) => (r[t] = r[t].filter((x) => x !== item)), `Removed "${item}" from ${t}`);
    this.error.set('');
  }

  addPerson() {
    const v = this.newItem.trim();
    if (!v) return;
    if (this.store.refs().people.some((p) => p.name === v)) return this.error.set(`${v} is already listed.`);
    this.store.updateRefs((r) => r.people.push({ name: v, inactive: false }), `Added person ${v}`);
    this.newItem = '';
    this.error.set('');
  }

  toggleActive(name: string) {
    const wasInactive = this.store.refs().people.find((x) => x.name === name)?.inactive;
    this.store.updateRefs((r) => {
      const p = r.people.find((x) => x.name === name)!;
      p.inactive = !p.inactive;
    }, `Marked ${name} as ${wasInactive ? 'active' : 'inactive'}`);
  }

}
