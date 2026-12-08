import { Asset, AssetType, ReferenceLists, Status } from './models';
import { SEED_BUILDINGS, SEED_ROOMS } from './config';

// Deterministic pseudo-random numbers so the demo data is the same every reset.
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

export function seedReferenceLists(): ReferenceLists {
  return {
    buildings: SEED_BUILDINGS.map((b) => ({ ...b })),
    rooms: Object.entries(SEED_ROOMS).flatMap(([buildingId, rooms]) => rooms.map((r) => ({ ...r, buildingId }))),
    departments: ['Computer Science', 'Mathematics', 'Statistics', 'Data Science', 'ITS', 'Dean’s Office', 'Engineering', 'Libraries'],
    categories: [
      'Faculty',
      'Staff',
      'Classroom Lab',
      'Department Lab',
      'Research Lab',
      'Checkout',
      'Student Employee',
      'Secondary',
      'Non-Lab',
      'Other',
    ],
    people: [
      { name: 'Dr. Elena Brooks', inactive: false },
      { name: 'Dr. Marcus Okafor', inactive: false },
      { name: 'Dr. Priya Raman', inactive: false },
      { name: 'Dr. Thomas Kell', inactive: true },
      { name: 'Dr. Hannah Weiss', inactive: false },
      { name: 'Dr. Luis Ortega', inactive: false },
      { name: 'Grace Kim', inactive: false },
      { name: 'Owen Fitzgerald', inactive: true },
      { name: 'Maya Johnson', inactive: false },
      { name: 'Ben Alvarez', inactive: false },
      { name: 'Dr. Ruth Novak', inactive: false },
      { name: 'Dr. Sean Byrne', inactive: true },
      { name: 'Jordan Lee', inactive: false },
      { name: 'Alicia Moreno', inactive: false },
    ],
  };
}

const MODELS: Record<AssetType, string[]> = {
  Desktop: ['Dell OptiPlex 7010', 'Dell OptiPlex 7020', 'HP EliteDesk 800 G9', 'Lenovo ThinkCentre M90q'],
  Laptop: ['Dell Latitude 5440', 'Lenovo ThinkPad T14', 'MacBook Air M2', 'MacBook Pro 14 M3'],
  Tablet: ['iPad Air 5', 'Surface Pro 9'],
  Workstation: ['Dell Precision 3660', 'HP Z4 G5'],
  Server: ['Dell PowerEdge R650'],
  'All-in-One': ['iMac 24 M3', 'HP EliteOne 800 G8'],
};

export function seedAssets(refs: ReferenceLists): Asset[] {
  const r = rng(327);
  const pick = <T>(arr: readonly T[]) => arr[Math.floor(r() * arr.length)];
  const assets: Asset[] = [];
  const now = new Date().toISOString();

  // Each plan line: [count, room, category, type, assignee mode, department, building]
  type Mode = 'person' | 'Students' | 'Shared' | 'Vacant';
  const plan: [number, string, string, AssetType, Mode, string, string?][] = [
    [14, '310', 'Classroom Lab', 'Desktop', 'Students', 'Computer Science'],
    [12, '312', 'Classroom Lab', 'All-in-One', 'Students', 'Mathematics'],
    [6, '230', 'Department Lab', 'Desktop', 'Shared', 'Statistics'],
    [5, '401', 'Research Lab', 'Workstation', 'person', 'Computer Science'],
    [3, '001', 'Non-Lab', 'Server', 'Shared', 'ITS'],
    [6, '130', 'Checkout', 'Laptop', 'Vacant', 'ITS'],
    [3, '120', 'Student Employee', 'Desktop', 'Shared', 'ITS'],
    [2, '107', 'Staff', 'Desktop', 'person', 'Dean’s Office'],
  ];

  const facultyRooms = ['210', '214', '226', '340', '342', '405', '412'];
  const facultyPeople = refs.people.slice(0, 12).map((p) => p.name);
  facultyPeople.forEach((person, i) => {
    plan.push([1, facultyRooms[i % facultyRooms.length], 'Faculty', i % 3 === 0 ? 'Laptop' : 'Desktop', 'person', '']);
  });
  // Other buildings (added after Cudahy so the problem records below keep their positions)
  plan.push(
    [8, '130', 'Classroom Lab', 'Workstation', 'Students', 'Engineering', 'OL'],
    [4, '202', 'Department Lab', 'Desktop', 'Shared', 'Engineering', 'OL'],
    [10, '110', 'Non-Lab', 'All-in-One', 'Shared', 'Libraries', 'RL'],
    [4, '230', 'Department Lab', 'Desktop', 'Shared', 'Libraries', 'RL'],
  );
  const NAME_PREFIX: Record<string, string> = { CU: 'CH', OL: 'OL', RL: 'RL' };
  const CUSTODIAN: Record<string, string> = {
    ITS: 'Grace Kim',
    Mathematics: 'Ben Alvarez',
    Engineering: 'Jordan Lee',
    Libraries: 'Alicia Moreno',
  };

  let n = 0;
  const perRoom = new Map<string, number>();
  for (const [count, room, category, type, mode, dept, building = 'CU'] of plan) {
    for (let i = 0; i < count; i++) {
      n++;
      const roomKey = building + room;
      const seq = (perRoom.get(roomKey) ?? 0) + 1;
      perRoom.set(roomKey, seq);
      const year = 2018 + Math.floor(r() * 8); // 2018..2025
      const month = 1 + Math.floor(r() * 12);
      const day = 1 + Math.floor(r() * 27);
      const received = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const department =
        dept || pick(['Computer Science', 'Computer Science', 'Mathematics', 'Statistics', 'Data Science']);
      const person =
        mode === 'person'
          ? category === 'Faculty'
            ? facultyPeople[(n - 1) % facultyPeople.length]
            : pick(facultyPeople)
          : mode;
      const prefix = type === 'Laptop' ? 'LT' : type === 'Server' ? 'SV' : (NAME_PREFIX[building] ?? building);
      const asset: Asset = {
        id: `a${n}`,
        // Some serials start with zeros on purpose (FR-2)
        serial: (n % 9 === 0 ? '00' : '') + Math.floor(r() * 36 ** 6).toString(36).toUpperCase().padStart(6, '0') + n,
        tag: `MU-${String(40000 + n * 7).padStart(6, '0')}`,
        name: `${prefix}-${room}-${String(seq).padStart(2, '0')}`,
        type,
        model: pick(MODELS[type]),
        building,
        location: room,
        custodian: CUSTODIAN[department] ?? 'Maya Johnson',
        assignedUser: person,
        departments: [department],
        category,
        status: 'In Use' as Status,
        receivedDate: received,
        replacementFY: year + (type === 'Server' ? 7 : 6),
        notes: '',
        locationHistory: [],
        assignmentHistory: [],
        deleted: false,
        version: 1,
        updatedAt: now,
        updatedBy: 'ITS spreadsheet import',
      };
      assets.push(asset);
    }
  }

  // --- Inject the kinds of data-quality problems the SRS describes (R1) ---
  const by = (i: number) => assets[i];
  // Missing tags (FR-3)
  [3, 17, 40, 55].forEach((i) => (by(i).tag = null));
  // Unknown / off-site locations that used to read "Not Here" / "3XX" (FR-8)
  by(8).location = 'Unknown';
  by(8).notes = 'Spreadsheet said "Not Here".';
  by(27).location = 'Unknown';
  by(27).notes = 'Spreadsheet said "3XX".';
  by(53).location = 'Off-site';
  by(53).notes = 'At faculty member’s home office for sabbatical.';
  // Missing data (FR-29)
  [5, 21, 33, 48, 60].forEach((i) => (by(i).model = ''));
  [12, 50].forEach((i) => (by(i).receivedDate = null));
  [14, 37].forEach((i) => (by(i).replacementFY = null));
  // Statuses
  by(2).status = 'Under Repair';
  by(2).notes = 'Failed PSU, sent to Dell depot.';
  by(19).status = 'In Storage';
  by(19).location = '420';
  by(30).status = 'Missing';
  by(30).location = 'Unknown';
  by(44).status = 'In Transit';
  by(44).location = 'In Transit';
  by(52).status = 'Surplus';
  by(52).location = '420';
  by(52).assignedUser = 'Vacant';
  // Duplicate display name (FR-4)
  by(24).name = by(23).name;
  // Some history to look at
  by(0).locationHistory.push({ date: '2025-08-14T15:12:00Z', from: '312', to: '310', by: 'Grace Kim' });
  by(53).assignmentHistory.push({
    date: '2025-01-09T17:40:00Z',
    field: 'Assigned user',
    from: 'Owen Fitzgerald',
    to: by(53).assignedUser,
    by: 'Maya Johnson',
  });
  // A couple of soft-deleted records (FR-39)
  by(61).deleted = true;

  return assets;
}
