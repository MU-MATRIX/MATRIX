// ---------------------------------------------------------------------------
// MATRIX domain model (mirrors the SRS, Chapter 3)
// ---------------------------------------------------------------------------

export type Role = 'admin' | 'editor' | 'viewer';

export interface User {
  id: string;
  name: string;
  role: Role;
  /** Custodian/Editors may only edit assets in this department (FR-38). */
  department?: string;
}

/** FR-5: Desktop & Laptop are Must; the rest are Should but cheap to include. */
export const ASSET_TYPES = ['Desktop', 'Laptop', 'Tablet', 'Workstation', 'Server', 'All-in-One'] as const;
export type AssetType = (typeof ASSET_TYPES)[number];

/** FR-17 */
export const STATUSES = [
  'In Use',
  'In Transit',
  'In Storage',
  'Under Repair',
  'Missing',
  'Surplus',
  'Retired',
] as const;
export type Status = (typeof STATUSES)[number];

/** FR-8: location states that replace free-typed values like "Not Here" / "3XX". */
export const LOCATION_STATES = ['Unknown', 'Off-site', 'In Transit'] as const;

/** FR-12: special assigned-user values. */
export const SPECIAL_ASSIGNEES = ['Students', 'Shared', 'Vacant'] as const;

/** NFR-18: every building is just a row in this list. Add one in Settings → Buildings. */
export interface Building {
  id: string; // short stable code, e.g. "CU"
  name: string; // e.g. "Cudahy Hall"
  short: string; // shown next to room numbers, e.g. "Cudahy"
}

export interface Room {
  buildingId: string;
  code: string; // e.g. "310" (unique within its building)
  floor: number;
  label?: string; // e.g. "Classroom Lab"
}

export interface Person {
  name: string;
  /** Inactive people can't be picked for new assignments (FR-15). */
  inactive: boolean;
}

export interface LocationEvent {
  date: string; // ISO timestamp
  from: string;
  to: string;
  by: string;
}

export interface AssignmentEvent {
  date: string;
  field: 'Assigned user' | 'Custodian';
  from: string;
  to: string;
  by: string;
}

export interface Asset {
  id: string;
  serial: string; // FR-2: stored as text so leading zeros survive
  tag: string | null; // FR-3: may be missing -> "needs tag"
  name: string;
  type: AssetType;
  model: string;
  /** Building the asset belongs to (id from the building list). */
  building: string;
  /** A room code in that building, or one of LOCATION_STATES (FR-7, FR-8). */
  location: string;
  custodian: string;
  assignedUser: string;
  departments: string[];
  category: string;
  status: Status;
  receivedDate: string | null; // yyyy-mm-dd
  replacementFY: number | null;
  notes: string;

  locationHistory: LocationEvent[];
  assignmentHistory: AssignmentEvent[];

  deleted: boolean; // FR-39 soft delete
  /** Incremented on every save; used to stop silent overwrites (NFR-11). */
  version: number;
  updatedAt: string;
  updatedBy: string;
}

export type AuditAction =
  | 'create'
  | 'edit'
  | 'move'
  | 'assign'
  | 'status'
  | 'import'
  | 'delete'
  | 'restore'
  | 'settings';

export interface FieldChange {
  field: string;
  before: string;
  after: string;
}

/** FR-35: extends the form_id / user / timestamp / action pattern of the logs sheet. */
export interface AuditEntry {
  readonly id: number;
  readonly timestamp: string;
  readonly user: string;
  readonly action: AuditAction;
  readonly assetId: string | null;
  readonly summary: string;
  readonly changes: readonly FieldChange[];
}

export interface ReferenceLists {
  buildings: Building[];
  rooms: Room[];
  departments: string[];
  categories: string[];
  people: Person[];
}

/** Fields that make a record "complete" (FR-29). */
export const REQUIRED_FIELDS: { key: keyof Asset; label: string }[] = [
  { key: 'tag', label: 'Asset tag' },
  { key: 'location', label: 'Room' },
  { key: 'model', label: 'Model' },
  { key: 'custodian', label: 'Custodian' },
  { key: 'receivedDate', label: 'Received date' },
  { key: 'replacementFY', label: 'Replacement FY' },
];
