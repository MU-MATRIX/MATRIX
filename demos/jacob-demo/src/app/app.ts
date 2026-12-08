import { Component, computed, effect, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

const STATUSES = ['In use', 'Available', 'In repair', 'Retired'] as const;

interface Computer {
  id: string;
  name: string;
  type: string;
  model: string;
  serial: string;
  os: string;
  owner: string;
  location: string;
  status: (typeof STATUSES)[number];
  purchased: string;
  notes: string;
}

const KEY = 'computer-tracker';

const blank = (): Computer => ({
  id: '', name: '', type: 'Laptop', model: '', serial: '', os: '',
  owner: '', location: '', status: 'Available', purchased: '', notes: '',
});

function load(): Computer[] {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

@Component({
  selector: 'app-root',
  imports: [FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  readonly statuses = STATUSES;
  readonly types = ['Laptop', 'Desktop', 'Server', 'Other'];

  computers = signal<Computer[]>(load());
  search = signal('');
  filter = signal('All');
  draft: Computer | null = null;
  error = '';

  visible = computed(() => {
    const q = this.search().trim().toLowerCase();
    return this.computers().filter(
      (c) =>
        (this.filter() === 'All' || c.status === this.filter()) &&
        [c.name, c.type, c.model, c.serial, c.os, c.owner, c.location, c.notes]
          .join(' ').toLowerCase().includes(q),
    );
  });

  constructor() {
    effect(() => {
      const data = JSON.stringify(this.computers());
      try { localStorage.setItem(KEY, data); } catch { /* storage unavailable */ }
    });
  }

  count(status: string) {
    return this.computers().filter((c) => c.status === status).length;
  }

  edit(c?: Computer) {
    this.error = '';
    this.draft = c ? { ...c } : blank();
  }

  save() {
    const d = this.draft!;
    d.name = d.name.trim();
    d.serial = d.serial.trim();
    if (!d.name) {
      this.error = 'Name is required.';
      return;
    }
    const duplicate = this.computers().some(
      (c) => c.id !== d.id && d.serial && c.serial.toLowerCase() === d.serial.toLowerCase(),
    );
    if (duplicate) {
      this.error = 'Another computer already has that serial number.';
      return;
    }
    this.computers.update((list) =>
      d.id
        ? list.map((c) => (c.id === d.id ? d : c))
        : [...list, { ...d, id: Date.now().toString(36) + Math.random().toString(36).slice(2) }],
    );
    this.draft = null;
  }

  remove(c: Computer) {
    if (!confirm(`Delete ${c.name}?`)) return;
    this.computers.update((list) => list.filter((x) => x.id !== c.id));
    if (this.draft?.id === c.id) this.draft = null;
  }
}
