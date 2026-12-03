export type Status = 'In Use' | 'In Transit' | 'In Storage' | 'Under Repair' | 'Missing' | 'Surplus' | 'Retired';
export type Role = 'Administrator' | 'Viewer';

export interface Asset {
  id: number;
  serial: string;            // text, so leading zeros survive
  assetTag: string | null;   // null => "needs tag"
  name: string;
  type: 'Desktop' | 'Laptop';
  model: string;
  room: string;              // from ROOMS list
  assignedUser: string;      // person, Students, Shared, Vacant
  custodian: string;
  department: string;
  status: Status;
  replacementFY: number | null;
  notes: string;
  deleted?: boolean;         // soft-delete
}

export interface LogEntry {
  ts: string; user: string; action: string; assetId: number; before?: unknown; after?: unknown;
}

export const ROOMS = ['Unknown', 'Off-site', 'In Transit', '101', '102', '201', '210', '305'];
export const STATUSES: Status[] = ['In Use','In Transit','In Storage','Under Repair','Missing','Surplus','Retired'];
export const CURRENT_FY = 2027;