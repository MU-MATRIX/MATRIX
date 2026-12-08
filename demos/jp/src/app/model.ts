// Reference lists. In the real system these are database tables that administrators edit (NFR-16).
// In this demo they are constants, and firestore.rules repeats them, so keep the two in sync.
export const TYPES = ['Desktop', 'Laptop', 'Tablet', 'Workstation', 'Server', 'All-in-One'];
export const STATUSES = ['In Use', 'In Transit', 'In Storage', 'Under Repair', 'Missing', 'Surplus', 'Retired'];
export const CATEGORIES = ['Faculty', 'Staff', 'Classroom Lab', 'Department Lab', 'Research Lab',
  'Checkout', 'Student Employee', 'Secondary', 'Non-Lab', 'Other'];
// Demo rooms only: replace with the real Cudahy Hall room list.
export const ROOMS = ['Room 101', 'Room 102', 'Room 201', 'Room 204', 'Room 301', 'Room 305'];
// Location states that replace values like "Not Here" (FR-8).
export const LOCATION_STATES = ['Unknown', 'Off-site', 'In Transit'];
export const LOCATIONS = [...ROOMS, ...LOCATION_STATES];

export type Role = 'admin' | 'custodian' | 'viewer';

export interface Asset {
  serial: string;          // text, so leading zeros survive (FR-2); also the document ID
  tag: string;             // empty string = "needs tag" (FR-3)
  name: string;
  type: string;
  location: string;
  status: string;
  assignedUser: string;    // a person, "Students", "Shared" or "Vacant" (FR-12)
  department: string;
  category: string;
  replacementYear: number | null;
}

export interface LogEntry {
  id: string;
  assetId: string;
  action: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  user: string;
  at: Date | null;
}

// Fiscal year starting July 1 (assumption: confirm with ITS).
export function currentFiscalYear(d = new Date()): number {
  return d.getMonth() >= 6 ? d.getFullYear() + 1 : d.getFullYear();
}
