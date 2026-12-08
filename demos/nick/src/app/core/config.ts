import { Building, Room } from './models';

/**
 * App-wide settings. Change the name, tagline or starting buildings here.
 * Buildings and rooms can also be added later in Settings → Buildings / Rooms.
 */
export const APP = {
  name: 'MATRIX',
  tagline: 'Campus Computer Inventory',
  logo: 'MX', // letters shown in the square logo
  organization: 'Marquette University',
  /** Key used to save demo data in the browser. Change it to start fresh. */
  storageKey: 'matrix-demo-v2',
};

/** Buildings loaded with the demo data. */
export const SEED_BUILDINGS: Building[] = [
  { id: 'CU', name: 'Cudahy Hall', short: 'Cudahy' },
  { id: 'OL', name: 'Olin Engineering Center', short: 'Olin' },
  { id: 'RL', name: 'Raynor Library', short: 'Raynor' },
];

/** Rooms loaded with the demo data, grouped by building id. */
export const SEED_ROOMS: Record<string, Omit<Room, 'buildingId'>[]> = {
  CU: [
    { code: '001', floor: 0, label: 'Server Room' },
    { code: '107', floor: 1, label: 'Front Office' },
    { code: '120', floor: 1, label: 'Student Employee Desk' },
    { code: '130', floor: 1, label: 'Checkout Cage' },
    { code: '210', floor: 2 },
    { code: '214', floor: 2 },
    { code: '226', floor: 2 },
    { code: '230', floor: 2, label: 'Department Lab' },
    { code: '310', floor: 3, label: 'Classroom Lab A' },
    { code: '312', floor: 3, label: 'Classroom Lab B' },
    { code: '340', floor: 3 },
    { code: '342', floor: 3 },
    { code: '401', floor: 4, label: 'Research Lab' },
    { code: '405', floor: 4 },
    { code: '412', floor: 4 },
    { code: '420', floor: 4, label: 'Storage' },
  ],
  OL: [
    { code: '130', floor: 1, label: 'CAD Lab' },
    { code: '202', floor: 2, label: 'Embedded Systems Lab' },
    { code: '215', floor: 2 },
    { code: '310', floor: 3, label: 'Storage' },
  ],
  RL: [
    { code: '110', floor: 1, label: 'Public Workstations' },
    { code: '230', floor: 2, label: 'Digital Scholarship Lab' },
    { code: '305', floor: 3 },
  ],
};
