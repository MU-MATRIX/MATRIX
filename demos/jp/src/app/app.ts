import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ChipService, DEMO_ACCOUNTS, ImportPreview } from './chip.service';
import { Asset, CATEGORIES, LOCATIONS, ROOMS, STATUSES, TYPES, currentFiscalYear } from './model';

const SAMPLE: Asset[] = [
  { serial: '00481736', tag: 'MU-10021', name: 'CUD-LAB1-01', type: 'Desktop', location: 'Room 101', status: 'In Use', assignedUser: 'Students', department: 'Computer Science', category: 'Classroom Lab', replacementYear: 2027 },
  { serial: '00481737', tag: 'MU-10022', name: 'CUD-LAB1-02', type: 'Desktop', location: 'Room 101', status: 'In Use', assignedUser: 'Students', department: 'Computer Science', category: 'Classroom Lab', replacementYear: 2027 },
  { serial: 'C02XK1LMJG5H', tag: 'MU-10230', name: 'CUD-FAC-114', type: 'Laptop', location: 'Room 204', status: 'In Use', assignedUser: 'A. Rivera', department: 'Mathematics', category: 'Faculty', replacementYear: 2029 },
  { serial: 'PF3Q8N2A', tag: '', name: 'CUD-STAFF-07', type: 'Desktop', location: 'Room 102', status: 'In Use', assignedUser: 'Vacant', department: 'Computer Science', category: 'Staff', replacementYear: 2026 },
  { serial: 'MJ0AB9X3', tag: 'MU-10455', name: 'CUD-RES-03', type: 'Workstation', location: 'Room 305', status: 'In Use', assignedUser: 'Dr. Okafor', department: 'Computer Science', category: 'Research Lab', replacementYear: 2030 },
  { serial: 'R90ZT21K', tag: 'MU-10311', name: 'CUD-LOAN-02', type: 'Laptop', location: 'Room 102', status: 'In Storage', assignedUser: 'Shared', department: 'Computer Science', category: 'Checkout', replacementYear: 2028 },
  { serial: 'PF2L7D41', tag: 'MU-09877', name: 'CUD-OLD-11', type: 'Desktop', location: 'Unknown', status: 'Missing', assignedUser: 'Vacant', department: 'Mathematics', category: 'Secondary', replacementYear: 2025 },
  { serial: 'SRV00921', tag: 'MU-10502', name: 'CUD-SRV-01', type: 'Server', location: 'Room 301', status: 'In Use', assignedUser: 'Shared', department: 'Computer Science', category: 'Department Lab', replacementYear: 2031 },
];

@Component({
  selector: 'app-root',
  imports: [FormsModule, DatePipe],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  readonly chip = inject(ChipService);

  readonly types = TYPES;
  readonly statuses = STATUSES;
  readonly categories = CATEGORIES;
  readonly locations = LOCATIONS;
  readonly rooms = ROOMS;
  readonly fy = currentFiscalYear();

  // sign-in form
  email = '';
  password = '';
  readonly signInError = signal('');

  // search and filter (FR-26)
  readonly search = signal('');
  readonly statusFilter = signal('');
  readonly filtered = computed(() => {
    const q = this.search().trim().toLowerCase();
    const s = this.statusFilter();
    return this.chip.assets().filter(a =>
      (!s || a.status === s) &&
      (!q || [a.serial, a.tag, a.name, a.type, a.location, a.assignedUser, a.department]
        .some(v => v.toLowerCase().includes(q))));
  });

  // add-asset form (FR-1)
  form: Asset = this.blank();
  readonly formMsg = signal('');
  readonly toast = signal('');

  private blank(): Asset {
    return { serial: '', tag: '', name: '', type: 'Desktop', location: 'Room 101', status: 'In Use',
      assignedUser: 'Vacant', department: '', category: 'Staff', replacementYear: null };
  }

  readonly accounts = DEMO_ACCOUNTS;

  doSignIn() {
    this.signInError.set('');
    const err = this.chip.signIn(this.email, this.password);
    if (err) this.signInError.set(err);
    else this.password = '';
  }

  fill(email: string, password: string) { this.email = email; this.password = password; }

  add() {
    const serial = this.form.serial.trim();
    const err = this.chip.addAsset({ ...this.form, replacementYear: this.form.replacementYear || null });
    if (err) { this.formMsg.set(err); return; }
    this.formMsg.set('');
    this.flash(`Added ${serial}`);
    this.form = this.blank();
  }

  change(a: Asset, field: 'location' | 'status', value: string) {
    if (a[field] === value) return;
    const err = this.chip.updateAsset(a, { [field]: value }, field === 'location' ? 'move' : 'status');
    if (err) this.flash(err);
  }

  seed() {
    this.chip.seed(SAMPLE);
    this.flash('Sample data loaded');
  }

  // two-click reset so a stray click cannot wipe the demo
  readonly confirmReset = signal(false);
  reset() {
    if (!this.confirmReset()) { this.confirmReset.set(true); setTimeout(() => this.confirmReset.set(false), 4000); return; }
    this.confirmReset.set(false);
    this.chip.resetAll();
    this.flash('Demo data cleared');
  }

  // CSV import with a preview before anything is saved (FR-30, FR-31)
  readonly preview = signal<ImportPreview | null>(null);
  readonly importName = signal('');
  async pickFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.importName.set(file.name);
    this.preview.set(this.chip.previewImport(await file.text()));
    input.value = '';
  }
  applyImport() {
    const p = this.preview();
    if (!p) return;
    const err = this.chip.applyImport(p);
    if (err) { this.flash(err); return; }
    this.flash(`Imported: ${p.created} new, ${p.updated} updated`);
    this.preview.set(null);
  }

  // CSV export in the same column layout (FR-32)
  exportCsv() {
    const blob = new Blob([this.chip.exportCsv()], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'chip-inventory.csv'; a.click();
    URL.revokeObjectURL(url);
  }

  isDue(a: Asset) {
    return a.replacementYear !== null && a.replacementYear <= this.fy && a.status !== 'Retired';
  }

  /** NFR-5 (demo only): viewers do not see names. Real enforcement belongs in the rules or API. */
  shownUser(a: Asset) {
    if (this.chip.role() !== 'viewer') return a.assignedUser;
    return ['Students', 'Shared', 'Vacant'].includes(a.assignedUser) ? a.assignedUser : 'Hidden';
  }

  summary(o: Record<string, unknown> | null) {
    return o ? Object.entries(o).map(([k, v]) => `${k}: ${v ?? '-'}`).join(', ') : '-';
  }

  private flash(msg: string) {
    this.toast.set(msg);
    setTimeout(() => this.toast.set(''), 3000);
  }
}
