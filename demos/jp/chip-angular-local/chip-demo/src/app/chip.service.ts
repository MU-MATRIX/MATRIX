import { Injectable, computed, signal } from '@angular/core';
import { Asset, LOCATIONS, LogEntry, Role, STATUSES, TYPES, currentFiscalYear } from './model';

/** Demo accounts. A real system would use the university's single sign-on (FR-37). */
export const DEMO_ACCOUNTS: { email: string; password: string; role: Role }[] = [
  { email: 'admin@chip.demo', password: 'admin', role: 'admin' },
  { email: 'custodian@chip.demo', password: 'custodian', role: 'custodian' },
  { email: 'viewer@chip.demo', password: 'viewer', role: 'viewer' },
];

export const CSV_COLUMNS = ['serial', 'tag', 'name', 'type', 'location', 'status', 'assignedUser',
  'department', 'category', 'replacementYear'] as const;

export interface ImportPreview {
  rows: Asset[];
  errors: string[];
  created: number;
  updated: number;
  unchanged: number;
}

const KEY_ASSETS = 'chip.assets';
const KEY_LOG = 'chip.log';
const KEY_SESSION = 'chip.session';

function load<T>(key: string, fallback: T): T {
  try { const s = localStorage.getItem(key); return s ? JSON.parse(s) as T : fallback; } catch { return fallback; }
}
function save(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable: demo keeps working in memory */ }
}

@Injectable({ providedIn: 'root' })
export class ChipService {
  readonly user = signal<{ email: string; role: Role } | null>(null);
  readonly assets = signal<Asset[]>(this.sorted(load<Asset[]>(KEY_ASSETS, [])));
  private readonly logAll = signal<LogEntry[]>(
    load<(Omit<LogEntry, 'at'> & { at: string })[]>(KEY_LOG, []).map(e => ({ ...e, at: new Date(e.at) })));
  /** Newest first, latest 50. There is no method that edits or deletes an entry (FR-36). */
  readonly log = computed(() => [...this.logAll()].reverse().slice(0, 50));

  readonly role = computed(() => this.user()?.role ?? null);
  readonly canEdit = computed(() => this.role() === 'admin' || this.role() === 'custodian');
  readonly isAdmin = computed(() => this.role() === 'admin');

  readonly stats = computed(() => {
    const a = this.assets();
    const fy = currentFiscalYear();
    const byStatus: Record<string, number> = {};
    for (const x of a) byStatus[x.status] = (byStatus[x.status] ?? 0) + 1;
    return {
      total: a.length,
      byStatus,
      needsTag: a.filter(x => !x.tag).length,
      pastReplacement: a.filter(x => x.replacementYear !== null && x.replacementYear <= fy && x.status !== 'Retired').length,
      unknownLocation: a.filter(x => x.location === 'Unknown').length,
    };
  });

  constructor() {
    const email = load<string | null>(KEY_SESSION, null);
    const acct = DEMO_ACCOUNTS.find(a => a.email === email);
    if (acct) this.user.set({ email: acct.email, role: acct.role });
  }

  // ---------- sign-in ----------
  signIn(email: string, password: string): string | null {
    const acct = DEMO_ACCOUNTS.find(a => a.email === email.trim().toLowerCase() && a.password === password);
    if (!acct) return 'Sign-in failed. Check the email and password.';
    this.user.set({ email: acct.email, role: acct.role });
    save(KEY_SESSION, acct.email);
    return null;
  }

  signOut() {
    this.user.set(null);
    save(KEY_SESSION, null);
  }

  // ---------- helpers ----------
  private sorted(a: Asset[]) { return [...a].sort((x, y) => x.serial.localeCompare(y.serial)); }

  private commit(assets: Asset[], entries: Omit<LogEntry, 'id' | 'at' | 'user'>[]) {
    const now = new Date();
    const user = this.user()?.email ?? 'unknown';
    const added = entries.map((e, i) => ({ ...e, id: `${now.getTime()}-${Math.random().toString(36).slice(2, 7)}-${i}`, at: now, user }));
    const logAll = [...this.logAll(), ...added];
    // Assets and log are saved together, so a change never exists without its log entry (FR-35).
    this.assets.set(this.sorted(assets));
    this.logAll.set(logAll);
    save(KEY_ASSETS, this.assets());
    save(KEY_LOG, logAll);
  }

  private check(a: Asset): string | null {
    if (!a.serial) return 'Enter a serial number.';
    if (!TYPES.includes(a.type)) return `Unknown type "${a.type}".`;
    if (!STATUSES.includes(a.status)) return `Unknown status "${a.status}".`;
    if (!LOCATIONS.includes(a.location)) return `Location "${a.location}" is not in the room list.`;
    if (a.replacementYear !== null && !Number.isFinite(a.replacementYear)) return 'Replacement year must be a number.';
    return null;
  }

  // ---------- create and update ----------
  /** FR-1, FR-2, FR-3 */
  addAsset(a: Asset): string | null {
    if (!this.canEdit()) return 'Your role cannot add assets.';
    const asset: Asset = { ...a, serial: a.serial.trim(), tag: a.tag.trim() };
    const bad = this.check(asset);
    if (bad) return bad;
    if (this.assets().some(x => x.serial === asset.serial)) return `Serial ${asset.serial} already exists.`;
    if (asset.tag && this.assets().some(x => x.tag === asset.tag)) return `Asset tag ${asset.tag} is already used.`;
    this.commit([...this.assets(), asset], [{ assetId: asset.serial, action: 'create', before: null, after: { ...asset } }]);
    return null;
  }

  /** FR-9, FR-17 */
  updateAsset(asset: Asset, changes: Partial<Asset>, action: string): string | null {
    if (!this.canEdit()) return 'Your role cannot edit assets.';
    const next = { ...asset, ...changes };
    const bad = this.check(next);
    if (bad) return bad;
    const before: Record<string, unknown> = {};
    for (const k of Object.keys(changes)) before[k] = (asset as any)[k] ?? null;
    this.commit(this.assets().map(x => x.serial === asset.serial ? next : x),
      [{ assetId: asset.serial, action, before, after: { ...changes } }]);
    return null;
  }

  // ---------- sample data ----------
  seed(rows: Asset[]) {
    if (!this.isAdmin()) return;
    this.commit(rows, rows.map(r => ({ assetId: r.serial, action: 'import', before: null, after: { ...r } })));
  }

  /** Admin only: wipe the demo data, including the log. */
  resetAll() {
    if (!this.isAdmin()) return;
    this.assets.set([]);
    this.logAll.set([]);
    save(KEY_ASSETS, []);
    save(KEY_LOG, []);
  }

  // ---------- CSV import and export (FR-30, FR-31, FR-32) ----------
  parseCsv(text: string): string[][] {
    const rows: string[][] = [];
    let row: string[] = [], cell = '', quoted = false;
    const t = text.replace(/^﻿/, '');
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (quoted) {
        if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"') quoted = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && t[i + 1] === '\n') i++;
        row.push(cell); cell = '';
        if (row.some(x => x.trim() !== '')) rows.push(row);
        row = [];
      } else cell += c;
    }
    row.push(cell);
    if (row.some(x => x.trim() !== '')) rows.push(row);
    return rows;
  }

  /** Validate every row and show what would change, without saving anything. */
  previewImport(text: string): ImportPreview {
    const out: ImportPreview = { rows: [], errors: [], created: 0, updated: 0, unchanged: 0 };
    const table = this.parseCsv(text);
    if (table.length === 0) { out.errors.push('The file is empty.'); return out; }
    const header = table[0].map(h => h.trim());
    const missing = CSV_COLUMNS.filter(c => !header.includes(c));
    if (missing.length) { out.errors.push(`Missing column(s): ${missing.join(', ')}.`); return out; }
    const seenSerial = new Set<string>();
    const tagOwner = new Map<string, string>(this.assets().filter(a => a.tag).map(a => [a.tag, a.serial]));
    table.slice(1).forEach((cells, i) => {
      const n = i + 2; // row number as shown in a spreadsheet
      const get = (c: string) => (cells[header.indexOf(c)] ?? '').trim();
      const yr = get('replacementYear');
      const asset: Asset = {
        serial: get('serial'), tag: get('tag'), name: get('name'), type: get('type'),
        location: get('location'), status: get('status'), assignedUser: get('assignedUser'),
        department: get('department'), category: get('category'),
        replacementYear: yr === '' ? null : Number(yr),
      };
      const bad = this.check(asset);
      if (bad) { out.errors.push(`Row ${n}: ${bad}`); return; }
      if (seenSerial.has(asset.serial)) { out.errors.push(`Row ${n}: serial ${asset.serial} appears twice in the file.`); return; }
      seenSerial.add(asset.serial);
      if (asset.tag) {
        const owner = tagOwner.get(asset.tag);
        if (owner && owner !== asset.serial) { out.errors.push(`Row ${n}: tag ${asset.tag} already belongs to serial ${owner}.`); return; }
        tagOwner.set(asset.tag, asset.serial);
      }
      const existing = this.assets().find(a => a.serial === asset.serial);
      if (!existing) out.created++;
      else if (CSV_COLUMNS.some(c => (existing as any)[c] !== (asset as any)[c])) out.updated++;
      else out.unchanged++;
      out.rows.push(asset);
    });
    return out;
  }

  /** Match on serial number: new serials are created, known serials are updated, nothing is duplicated. */
  applyImport(p: ImportPreview): string | null {
    if (!this.canEdit()) return 'Your role cannot import.';
    if (p.errors.length) return 'Fix the errors in the file first.';
    const map = new Map(this.assets().map(a => [a.serial, a]));
    const entries: Omit<LogEntry, 'id' | 'at' | 'user'>[] = [];
    for (const r of p.rows) {
      const old = map.get(r.serial);
      if (!old) entries.push({ assetId: r.serial, action: 'import', before: null, after: { ...r } });
      else {
        const before: Record<string, unknown> = {}, after: Record<string, unknown> = {};
        for (const c of CSV_COLUMNS) if ((old as any)[c] !== (r as any)[c]) { before[c] = (old as any)[c] ?? null; after[c] = (r as any)[c] ?? null; }
        if (Object.keys(after).length) entries.push({ assetId: r.serial, action: 'import', before, after });
      }
      map.set(r.serial, r);
    }
    this.commit([...map.values()], entries);
    return null;
  }

  /** Same column layout the import reads. Viewers get names hidden (NFR-5). */
  exportCsv(): string {
    const esc = (v: unknown) => {
      const s = v === null || v === undefined ? '' : String(v);
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const hide = this.role() === 'viewer';
    const lines = [CSV_COLUMNS.join(',')];
    for (const a of this.assets()) {
      const row: Asset = hide && !['Students', 'Shared', 'Vacant'].includes(a.assignedUser) ? { ...a, assignedUser: 'Hidden' } : a;
      lines.push(CSV_COLUMNS.map(c => esc((row as any)[c])).join(','));
    }
    return lines.join('\r\n') + '\r\n';
  }
}
