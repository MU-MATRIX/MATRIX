import { Injectable, signal, computed } from '@angular/core';
import { Asset, LogEntry, Role, CURRENT_FY } from './models';

@Injectable({ providedIn: 'root' })
export class Inventory {
  role = signal<Role>('Administrator');
  assets = signal<Asset[]>([
    { id: 1, serial: '00412', assetTag: 'MU-1001', name: 'CUD-LAB1-01', type: 'Desktop', model: 'OptiPlex 7090', room: '201', assignedUser: 'Students', custodian: 'J. Smith', department: 'Computer Science', status: 'In Use', replacementFY: 2026, notes: '' },
    { id: 2, serial: 'C02XK1', assetTag: 'MU-1002', name: 'CUD-F-014', type: 'Laptop', model: 'MacBook Pro 14', room: '305', assignedUser: 'Dr. Lee', custodian: 'J. Smith', department: 'Mathematics', status: 'In Use', replacementFY: 2029, notes: '' },
    { id: 3, serial: 'PF3A91', assetTag: null, name: '', type: 'Laptop', model: 'ThinkPad T14', room: 'Unknown', assignedUser: 'Vacant', custodian: 'A. Rivera', department: 'Computer Science', status: 'In Storage', replacementFY: 2028, notes: 'Found in closet' },
    { id: 4, serial: 'D7712', assetTag: 'MU-1004', name: 'CUD-LAB2-03', type: 'Desktop', model: 'OptiPlex 3080', room: '210', assignedUser: 'Shared', custodian: 'A. Rivera', department: 'Data Science', status: 'Under Repair', replacementFY: 2025, notes: '' },
  ]);
  log = signal<LogEntry[]>([]);
  private nextId = 5;

  visible = computed(() => this.assets().filter(a => !a.deleted));
  stats = computed(() => {
    const v = this.visible();
    const count = (f: (a: Asset) => string) =>
      Object.entries(v.reduce((m, a) => ((m[f(a)] = (m[f(a)] ?? 0) + 1), m), {} as Record<string, number>));
    return {
      total: v.length,
      needsTag: v.filter(a => !a.assetTag).length,
      pastReplacement: v.filter(a => a.replacementFY && a.replacementFY < CURRENT_FY).length,
      byStatus: count(a => a.status), byRoom: count(a => a.room), byDept: count(a => a.department),
    };
  });

  private write(action: string, assetId: number, before?: unknown, after?: unknown) {
    // append-only: no update/delete methods exist for the log
    this.log.update(l => [{ ts: new Date().toISOString(), user: this.role(), action, assetId, before, after }, ...l]);
  }

  /** returns an error string, or null on success */
  validate(a: Partial<Asset>, id?: number): string | null {
    const others = this.assets().filter(x => x.id !== id);
    if (!a.serial) return 'Serial number is required.';
    if (others.some(x => x.serial === a.serial)) return `Serial "${a.serial}" already exists.`;
    if (a.assetTag && others.some(x => x.assetTag === a.assetTag)) return `Asset tag "${a.assetTag}" already exists.`;
    if (a.name && others.some(x => x.name === a.name)) return null; // FR-4: warn only (handle in UI if desired)
    return null;
  }

  save(a: Asset): string | null {
    const err = this.validate(a, a.id || undefined);
    if (err) return err;
    if (!a.id) {
      a = { ...a, id: this.nextId++ };
      this.assets.update(l => [...l, a]);
      this.write('create', a.id, undefined, a);
    } else {
      const before = this.assets().find(x => x.id === a.id);
      this.assets.update(l => l.map(x => (x.id === a.id ? a : x)));
      this.write(before?.room !== a.room ? 'move' : before?.status !== a.status ? 'status change' : 'edit', a.id, before, a);
    }
    return null;
  }

  remove(id: number) {
    this.assets.update(l => l.map(x => (x.id === id ? { ...x, deleted: true } : x)));
    this.write('delete (soft)', id);
  }
  restore(id: number) {
    this.assets.update(l => l.map(x => (x.id === id ? { ...x, deleted: false } : x)));
    this.write('restore', id);
  }

  historyFor(id: number) { return this.log().filter(e => e.assetId === id); }

  exportCsv(rows: Asset[]) {
    const showUsers = this.role() === 'Administrator';       // NFR-5
    const cols: (keyof Asset)[] = ['serial','assetTag','name','type','model','room','assignedUser','custodian','department','status','replacementFY','notes'];
    const use = cols.filter(c => showUsers || c !== 'assignedUser');
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [use.join(','), ...rows.map(r => use.map(c => esc(r[c])).join(','))].join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    Object.assign(document.createElement('a'), { href: url, download: 'chip-export.csv' }).click();
  }
}