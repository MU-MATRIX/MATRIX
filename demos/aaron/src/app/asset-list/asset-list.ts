import { Component, inject, signal, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Inventory } from '../inventory';
import { Asset, ROOMS, STATUSES, CURRENT_FY } from '../models';

@Component({
  selector: 'app-asset-list',
  imports: [FormsModule],
  templateUrl: './asset-list.html',
})
export class AssetList {
  inv = inject(Inventory);
  rooms = ROOMS; statuses = STATUSES; fy = CURRENT_FY;
  q = signal(''); roomFilter = signal(''); statusFilter = signal('');
  editing = signal<Asset | null>(null);
  error = signal<string | null>(null);

  isAdmin = computed(() => this.inv.role() === 'Administrator');

  rows = computed(() => {
    const q = this.q().toLowerCase();
    return this.inv.visible().filter(a =>
      (!q || [a.serial, a.assetTag, a.name, a.model, a.assignedUser, a.room].join(' ').toLowerCase().includes(q)) &&
      (!this.roomFilter() || a.room === this.roomFilter()) &&
      (!this.statusFilter() || a.status === this.statusFilter()));
  });

  newAsset() {
    this.error.set(null);
    this.editing.set({ id: 0, serial: '', assetTag: null, name: '', type: 'Desktop', model: '', room: 'Unknown',
      assignedUser: 'Vacant', custodian: '', department: '', status: 'In Use', replacementFY: null, notes: '' });
  }
  edit(a: Asset) { this.error.set(null); this.editing.set({ ...a }); }
  save() {
    const a = this.editing()!;
    if (!a.assetTag) a.assetTag = null;
    const err = this.inv.save(a);
    this.error.set(err);
    if (!err) this.editing.set(null);
  }
}