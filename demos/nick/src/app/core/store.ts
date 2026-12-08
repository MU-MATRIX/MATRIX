import { Injectable, computed, effect, signal } from '@angular/core';
import {
  ASSET_TYPES,
  Asset,
  AuditAction,
  AuditEntry,
  FieldChange,
  LOCATION_STATES,
  REQUIRED_FIELDS,
  ReferenceLists,
  SPECIAL_ASSIGNEES,
  STATUSES,
  User,
} from './models';
import { seedAssets, seedReferenceLists } from './seed';
import { APP } from './config';

/** Editable part of an asset, used by forms and the importer. */
export type AssetDraft = Omit<
  Asset,
  'id' | 'locationHistory' | 'assignmentHistory' | 'deleted' | 'version' | 'updatedAt' | 'updatedBy'
>;

export interface ValidationResult {
  errors: Partial<Record<keyof AssetDraft, string>>;
  warnings: string[];
}

export type SaveResult = { ok: true; id: string } | { ok: false; message: string };

/** Interim sign-in users (SRS 3.3: SSO is Should, so the MVP needs a simple sign-in). */
export const DEMO_USERS: User[] = [
  { id: 'u-admin', name: 'Pat Morgan', role: 'admin' },
  { id: 'u-cs', name: 'Maya Johnson', role: 'editor', department: 'Computer Science' },
  { id: 'u-math', name: 'Ben Alvarez', role: 'editor', department: 'Mathematics' },
  { id: 'u-view', name: 'Sam Rivera', role: 'viewer' },
];

const PLACEHOLDER_DATES = ['1899-12-30', '1900-01-01', '1970-01-01', '2000-01-01', '1111-11-11'];
const STORAGE_KEY = APP.storageKey;

const FIELD_LABELS: Partial<Record<keyof Asset, string>> = {
  serial: 'Serial',
  tag: 'Asset tag',
  name: 'Name',
  building: 'Building',
  type: 'Type',
  model: 'Model',
  location: 'Location',
  custodian: 'Custodian',
  assignedUser: 'Assigned user',
  departments: 'Departments',
  category: 'Usage category',
  status: 'Status',
  receivedDate: 'Received date',
  replacementFY: 'Replacement FY',
  notes: 'Notes',
};

export function fieldLabel(key: string): string {
  return FIELD_LABELS[key as keyof Asset] ?? key;
}

function show(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  return Array.isArray(v) ? v.join(', ') : String(v);
}

/** University fiscal year runs July–June: FY2027 = Jul 2026 – Jun 2027. */
export function fiscalYear(d = new Date()): number {
  return d.getMonth() >= 6 ? d.getFullYear() + 1 : d.getFullYear();
}

export function emptyDraft(): AssetDraft {
  return {
    serial: '',
    tag: '',
    name: '',
    type: 'Desktop',
    model: '',
    building: '',
    location: 'Unknown',
    custodian: '',
    assignedUser: 'Vacant',
    departments: [],
    category: 'Faculty',
    status: 'In Use',
    receivedDate: null,
    replacementFY: null,
    notes: '',
  };
}

interface Persisted {
  assets: Asset[];
  refs: ReferenceLists;
  audit: AuditEntry[];
}

@Injectable({ providedIn: 'root' })
export class InventoryStore {
  // ---------------------------------------------------------------- state
  private readonly _assets = signal<Asset[]>([]);
  private readonly _refs = signal<ReferenceLists>(seedReferenceLists());
  private readonly _audit = signal<AuditEntry[]>([]);
  private readonly _user = signal<User | null>(null);
  /** '' = all buildings. Scopes every list, report and dashboard. */
  private readonly _activeBuilding = signal<string>('');

  readonly refs = this._refs.asReadonly();
  readonly user = this._user.asReadonly();
  /** FR-36: exposed read-only. There is no method that edits or removes an entry. */
  readonly auditLog = this._audit.asReadonly();

  readonly activeBuilding = this._activeBuilding.asReadonly();
  readonly activeBuildingInfo = computed(() => this._refs().buildings.find((b) => b.id === this._activeBuilding()) ?? null);

  /** Every record in every building, including deleted ones (used for uniqueness checks). */
  readonly allAssets = this._assets.asReadonly();
  private readonly inScope = computed(() => {
    const b = this._activeBuilding();
    return b ? this._assets().filter((a) => a.building === b) : this._assets();
  });
  /** Non-deleted assets in the selected building (or all buildings). */
  readonly assets = computed(() => this.inScope().filter((a) => !a.deleted));
  readonly deletedAssets = computed(() => this.inScope().filter((a) => a.deleted));

  readonly currentFY = fiscalYear();

  readonly isAdmin = computed(() => this._user()?.role === 'admin');
  readonly isViewer = computed(() => this._user()?.role === 'viewer');
  /** NFR-5: only admins and custodians see who is assigned to a machine. */
  readonly canSeeAssignments = computed(() => !!this._user() && this._user()!.role !== 'viewer');
  readonly canViewAudit = computed(() => !!this._user() && this._user()!.role !== 'viewer');
  readonly canCreate = computed(() => !!this._user() && this._user()!.role !== 'viewer');

  /** Rooms of a building plus the location states, for a <select>. */
  locationOptions(buildingId: string): string[] {
    return [
      ...this._refs()
        .rooms.filter((r) => r.buildingId === buildingId)
        .sort((a, b) => a.code.localeCompare(b.code))
        .map((r) => r.code),
      ...LOCATION_STATES,
    ];
  }

  /**
   * Every place an asset can be, across the buildings in scope.
   * Values look like "CU|310"; location states are plain ("Unknown").
   */
  readonly placeOptions = computed(() => {
    const b = this._activeBuilding();
    const rooms = this._refs()
      .rooms.filter((r) => !b || r.buildingId === b)
      .sort((x, y) => x.buildingId.localeCompare(y.buildingId) || x.code.localeCompare(y.code));
    return [
      ...rooms.map((r) => ({ value: `${r.buildingId}|${r.code}`, label: this.roomLabel(r.buildingId, r.code) })),
      ...LOCATION_STATES.map((st) => ({ value: st as string, label: st as string })),
    ];
  });

  /** True when the asset is at the place chosen in placeOptions(). */
  atPlace(a: Asset, place: string) {
    return place.includes('|') ? `${a.building}|${a.location}` === place : a.location === place;
  }

  readonly assigneeOptions = computed(() => [
    ...SPECIAL_ASSIGNEES,
    ...this._refs()
      .people.filter((p) => !p.inactive)
      .map((p) => p.name),
  ]);

  readonly duplicateNames = computed(() => {
    const counts = new Map<string, number>();
    for (const a of this.assets()) if (a.name) counts.set(a.name, (counts.get(a.name) ?? 0) + 1);
    return new Set([...counts].filter(([, c]) => c > 1).map(([n]) => n));
  });

  readonly inactivePeople = computed(
    () => new Set(this._refs().people.filter((p) => p.inactive).map((p) => p.name)),
  );

  private nextAuditId = 1;

  constructor() {
    this.load();
    effect(() => {
      const data: Persisted = { assets: this._assets(), refs: this._refs(), audit: this._audit() };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      } catch {
        /* storage unavailable: demo keeps working in memory */
      }
    });
  }

  // ------------------------------------------------------------- session
  signIn(userId: string) {
    const u = DEMO_USERS.find((x) => x.id === userId) ?? null;
    this._user.set(u);
    try {
      if (u) sessionStorage.setItem('matrix-user', u.id);
    } catch {}
  }

  signOut() {
    this._user.set(null);
    try {
      sessionStorage.removeItem('matrix-user');
    } catch {}
  }

  // --------------------------------------------------------- permissions
  /** FR-38 / NFR-4: department-scoped editing. (The real server must enforce this too.) */
  canEdit(asset: Pick<Asset, 'departments'>): boolean {
    const u = this._user();
    if (!u) return false;
    if (u.role === 'admin') return true;
    if (u.role === 'editor') return asset.departments.includes(u.department!);
    return false;
  }

  // ------------------------------------------------------------- queries
  byId(id: string) {
    return this._assets().find((a) => a.id === id);
  }

  missingFields(a: Asset): string[] {
    const out: string[] = [];
    for (const f of REQUIRED_FIELDS) {
      const v = a[f.key];
      if (v === null || v === '' || v === undefined) out.push(f.label);
      else if (f.key === 'location' && LOCATION_STATES.includes(v as never)) out.push(f.label);
    }
    return out;
  }

  isPastReplacement(a: Asset) {
    return a.replacementFY !== null && a.replacementFY < this.currentFY && a.status !== 'Retired' && a.status !== 'Surplus';
  }

  buildingName(id: string) {
    return this._refs().buildings.find((b) => b.id === id)?.name ?? id;
  }

  /** "310 · Classroom Lab A", prefixed with the building ("Cudahy 310 · …") when showing all buildings. */
  roomLabel(buildingId: string, code: string, withBuilding = !this._activeBuilding()) {
    const r = this._refs().rooms.find((x) => x.buildingId === buildingId && x.code === code);
    const b = this._refs().buildings.find((x) => x.id === buildingId);
    const prefix = withBuilding && b && r ? b.short + ' ' : '';
    return r ? `${prefix}${r.code}${r.label ? ' · ' + r.label : ''}` : code;
  }

  /** Short place text for tables and history: "Cudahy 310" or "Unknown". */
  placeText(buildingId: string, code: string) {
    const isRoom = this._refs().rooms.some((x) => x.buildingId === buildingId && x.code === code);
    const b = this._refs().buildings.find((x) => x.id === buildingId);
    return isRoom && b ? `${b.short} ${code}` : code;
  }

  /** Where an asset is, for tables: "310" inside one building, "Cudahy 310" across all. */
  place(a: Pick<Asset, 'building' | 'location'>) {
    return this._activeBuilding() ? a.location : this.placeText(a.building, a.location);
  }

  setActiveBuilding(id: string) {
    this._activeBuilding.set(id);
    try {
      localStorage.setItem(STORAGE_KEY + '-building', id);
    } catch {}
  }

  // ---------------------------------------------------------- validation
  validate(d: AssetDraft, existingId?: string): ValidationResult {
    const errors: ValidationResult['errors'] = {};
    const warnings: string[] = [];
    const refs = this._refs();
    const others = this._assets().filter((a) => a.id !== existingId);

    const serial = d.serial.trim();
    if (!serial) errors.serial = 'Serial number is required.';
    else if (others.some((a) => a.serial.toLowerCase() === serial.toLowerCase()))
      errors.serial = `Serial "${serial}" already belongs to another asset. Serial numbers must be unique.`;

    const tag = (d.tag ?? '').trim();
    if (tag && others.some((a) => (a.tag ?? '').toLowerCase() === tag.toLowerCase()))
      errors.tag = `Asset tag "${tag}" is already used. Leave it blank to flag this asset as "needs tag".`;
    if (!tag) warnings.push('No asset tag: this asset will be flagged as "needs tag".');

    if (d.name && others.some((a) => !a.deleted && a.name === d.name.trim()))
      warnings.push(`Another asset is already named "${d.name.trim()}".`);

    if (!ASSET_TYPES.includes(d.type)) errors.type = 'Choose a type from the list.';
    if (!refs.buildings.some((b) => b.id === d.building)) errors.building = 'Choose a building from the list.';
    else if (!this.locationOptions(d.building).includes(d.location))
      errors.location = `Choose a room in ${this.buildingName(d.building)}, or Unknown / Off-site / In Transit.`;
    if (!d.custodian.trim()) errors.custodian = 'Every asset needs a custodian.';
    if (!d.assignedUser.trim())
      errors.assignedUser = 'Choose a person, or Students / Shared / Vacant.';
    if (!d.departments.length) errors.departments = 'Choose at least one department.';
    else if (d.departments.some((x) => !refs.departments.includes(x)))
      errors.departments = 'One of the departments is not in the department list.';
    if (!refs.categories.includes(d.category)) errors.category = 'Choose a usage category from the list.';
    if (!STATUSES.includes(d.status)) errors.status = 'Choose a status from the list.';

    if (d.receivedDate) {
      const date = new Date(d.receivedDate + 'T00:00:00');
      if (isNaN(date.getTime())) errors.receivedDate = 'Enter the date as YYYY-MM-DD.';
      else if (PLACEHOLDER_DATES.includes(d.receivedDate) || date.getFullYear() < 1990)
        errors.receivedDate = `${d.receivedDate} looks like a placeholder. Enter the real received date or leave it blank.`;
      else if (date > new Date()) errors.receivedDate = 'Received date cannot be in the future.';
    }

    if (d.replacementFY !== null && (d.replacementFY < 2000 || d.replacementFY > 2100))
      errors.replacementFY = 'Enter a four-digit fiscal year, e.g. 2029.';

    const u = this._user();
    if (u?.role === 'editor' && !d.departments.includes(u.department!))
      errors.departments = `As a ${u.department} custodian you can only save assets that include ${u.department}.`;

    return { errors, warnings };
  }

  // --------------------------------------------------------------- writes
  create(d: AssetDraft): SaveResult {
    const u = this._user();
    if (!u || u.role === 'viewer') return { ok: false, message: 'You do not have permission to add assets.' };
    const v = this.validate(d);
    if (Object.keys(v.errors).length) return { ok: false, message: 'Fix the highlighted fields.' };
    const asset = this.build(d);
    this._assets.update((list) => [asset, ...list]);
    this.log('create', asset.id, `Created ${asset.name || asset.serial}`, this.diff(null, asset));
    return { ok: true, id: asset.id };
  }

  update(id: string, d: AssetDraft, expectedVersion: number): SaveResult {
    const cur = this.byId(id);
    if (!cur) return { ok: false, message: 'Asset not found.' };
    if (!this.canEdit(cur)) return { ok: false, message: 'You do not have permission to edit this asset.' };
    // NFR-11: optimistic concurrency
    if (cur.version !== expectedVersion)
      return {
        ok: false,
        message: `${cur.updatedBy} saved changes to this asset while you were editing. Reload it to see their changes, then make yours again.`,
      };
    const v = this.validate(d, id);
    if (Object.keys(v.errors).length) return { ok: false, message: 'Fix the highlighted fields.' };
    this.apply(cur, d, 'edit');
    return { ok: true, id };
  }

  /** Bulk move (FR-10), atomic: all or nothing (NFR-10). */
  moveMany(ids: string[], place: string): SaveResult {
    const targets = ids.map((id) => this.byId(id)!).filter(Boolean);
    const [toBuilding, toRoom] = place.includes('|') ? place.split('|') : [null, place];
    if (!this.placeOptions().some((p) => p.value === place)) return { ok: false, message: 'Choose a valid room.' };
    const blocked = targets.filter((a) => !this.canEdit(a));
    if (blocked.length)
      return { ok: false, message: `You cannot move ${blocked.length} of the selected assets (other departments). Nothing was moved.` };
    for (const a of targets) {
      if (!this.atPlace(a, place))
        this.apply(a, { ...this.toDraft(a), building: toBuilding ?? a.building, location: toRoom }, 'move');
    }
    return { ok: true, id: '' };
  }

  softDelete(id: string) {
    const a = this.byId(id);
    if (!a || !this.canEdit(a)) return;
    this.patch(id, { deleted: true });
    this.log('delete', id, `Deleted ${a.name || a.serial} (can be restored)`, []);
  }

  restore(id: string) {
    const a = this.byId(id);
    if (!a || !this.isAdmin()) return;
    this.patch(id, { deleted: false });
    this.log('restore', id, `Restored ${a.name || a.serial}`, []);
  }

  // ------------------------------------------------- reference lists (admin)
  updateRefs(mutator: (r: ReferenceLists) => void, summary: string) {
    if (!this.isAdmin()) return;
    const copy: ReferenceLists = structuredClone(this._refs());
    mutator(copy);
    this._refs.set(copy);
    this.log('settings', null, summary, []);
  }

  resetDemo() {
    const refs = seedReferenceLists();
    this._activeBuilding.set('');
    this._refs.set(refs);
    this._assets.set(seedAssets(refs));
    this.nextAuditId = 1;
    this._audit.set([]);
    this.log('import', null, 'Initial load of ITS spreadsheet (demo seed data)', [], 'ITS spreadsheet import');
  }

  // -------------------------------------------------------------- helpers
  toDraft(a: Asset): AssetDraft {
    const { id, locationHistory, assignmentHistory, deleted, version, updatedAt, updatedBy, ...draft } = a;
    return structuredClone(draft);
  }

  private build(d: AssetDraft): Asset {
    const now = new Date().toISOString();
    return {
      ...structuredClone(d),
      serial: d.serial.trim(),
      tag: d.tag?.trim() || null,
      name: d.name.trim(),
      id: 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      locationHistory: [],
      assignmentHistory: [],
      deleted: false,
      version: 1,
      updatedAt: now,
      updatedBy: this._user()?.name ?? 'system',
    };
  }

  /** Returns a new asset with the draft applied and history recorded. */
  private applied(cur: Asset, d: AssetDraft): Asset {
    const now = new Date().toISOString();
    const by = this._user()?.name ?? 'system';
    const next: Asset = {
      ...cur,
      ...structuredClone(d),
      tag: d.tag?.trim() || null,
      locationHistory: [...cur.locationHistory],
      assignmentHistory: [...cur.assignmentHistory],
      version: cur.version + 1,
      updatedAt: now,
      updatedBy: by,
    };
    if (cur.location !== next.location || cur.building !== next.building)
      next.locationHistory.unshift({
        date: now,
        from: this.placeText(cur.building, cur.location),
        to: this.placeText(next.building, next.location),
        by,
      });
    if (cur.assignedUser !== next.assignedUser)
      next.assignmentHistory.unshift({ date: now, field: 'Assigned user', from: cur.assignedUser, to: next.assignedUser, by });
    if (cur.custodian !== next.custodian)
      next.assignmentHistory.unshift({ date: now, field: 'Custodian', from: cur.custodian, to: next.custodian, by });
    return next;
  }

  private apply(cur: Asset, d: AssetDraft, kind: 'edit' | 'move') {
    const next = this.applied(cur, d);
    const changes = this.diff(cur, next);
    if (!changes.length) return;
    this._assets.update((list) => list.map((a) => (a.id === cur.id ? next : a)));
    const label = cur.name || cur.serial;
    const only = (f: string) => changes.every((c) => c.field === f);
    let action: AuditAction = kind;
    let summary = `Edited ${label}`;
    if (changes.every((c) => c.field === 'Location' || c.field === 'Building')) {
      action = 'move';
      summary = `Moved ${label} from ${this.placeText(cur.building, cur.location)} to ${this.placeText(next.building, next.location)}`;
    } else if (only('Status')) {
      action = 'status';
      summary = `${label}: status ${cur.status} → ${next.status}`;
    } else if (changes.every((c) => c.field === 'Assigned user' || c.field === 'Custodian')) {
      action = 'assign';
      summary = `Reassigned ${label}`;
    }
    this.log(action, cur.id, summary, changes);
  }

  private patch(id: string, p: Partial<Asset>) {
    this._assets.update((list) =>
      list.map((a) =>
        a.id === id
          ? { ...a, ...p, version: a.version + 1, updatedAt: new Date().toISOString(), updatedBy: this._user()?.name ?? 'system' }
          : a,
      ),
    );
  }

  private diff(before: Asset | null, after: Asset): FieldChange[] {
    const out: FieldChange[] = [];
    for (const key of Object.keys(FIELD_LABELS) as (keyof Asset)[]) {
      const fmt = (x: Asset) => (key === 'building' ? this.buildingName(x.building) : show(x[key]));
      const b = before ? fmt(before) : '—';
      const a = fmt(after);
      if (b !== a) out.push({ field: fieldLabel(key), before: b, after: a });
    }
    return out;
  }

  private log(action: AuditAction, assetId: string | null, summary: string, changes: FieldChange[], user?: string) {
    const entry: AuditEntry = Object.freeze({
      id: this.nextAuditId++,
      timestamp: new Date().toISOString(),
      user: user ?? this._user()?.name ?? 'system',
      action,
      assetId,
      summary,
      changes: Object.freeze(changes),
    });
    // Append-only: new array with the new entry first, nothing else touched.
    this._audit.update((log) => [entry, ...log]);
  }

  private load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const data = JSON.parse(raw) as Persisted;
        this._refs.set(data.refs);
        this._assets.set(data.assets);
        this._audit.set(data.audit);
        this.nextAuditId = Math.max(0, ...data.audit.map((e) => e.id)) + 1;
      } else this.resetDemo();
      const ab = localStorage.getItem(STORAGE_KEY + '-building') ?? '';
      if (this._refs().buildings.some((b) => b.id === ab)) this._activeBuilding.set(ab);
      const uid = sessionStorage.getItem('matrix-user');
      if (uid) this.signIn(uid);
    } catch {
      this.resetDemo();
    }
  }

  /** Demo-only helper to show NFR-11: pretend someone else saved the record. */
  simulateOtherUserEdit(id: string) {
    const a = this.byId(id);
    if (!a) return;
    const other = 'Grace Kim (another session)';
    this._assets.update((list) =>
      list.map((x) =>
        x.id === id
          ? { ...x, notes: (x.notes ? x.notes + '\n' : '') + 'Checked during room walk.', version: x.version + 1, updatedAt: new Date().toISOString(), updatedBy: other }
          : x,
      ),
    );
    this.log('edit', id, `Edited ${a.name || a.serial}`, [{ field: 'Notes', before: show(a.notes), after: show(a.notes + ' Checked during room walk.') }], other);
  }
}
