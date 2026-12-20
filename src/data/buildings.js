// Origin locations. Footprints are in world metres (centre x/z, width along x, depth along z).
// `door` is the side of the footprint holding the entrance; it faces a boulevard.
// `services` are the working features inside (see ui/Services.js). Every building is open to everyone.

export const BUILDINGS = [
  {
    id: 'accofintra-hq', name: 'AccoFinTra Tower', short: 'ACCOFINTRA', style: 'tower', interior: 'tower',
    x: 0, z: -6, w: 28, d: 20, h: 120, color: 0x141a24, accent: 0xd4a846, door: '+z',
    blurb: 'The heart of Origin and the tallest building in the city. Walk in: agents at 14 counters handle funds, SIPs, bonds and derivatives, gold, research and IPOs, savings schemes, retirement, tax, property, jobs, your credit report, KYC and UPI, courses and AccoFinTra investor relations.',
    services: [],
  },
  {
    id: 'stock-exchange', name: 'Origin Stock Exchange', short: 'STOCK EXCHANGE', style: 'bse', interior: 'exchange',
    x: 50, z: 0, w: 30, d: 28, h: 92, color: 0xcfc8b8, accent: 0xd4a846, door: '+z', desk: 'exchange-desk',
    blurb: 'A tall exchange tower with a trading hall, inspired by Mumbai\'s historic exchange building. Trade shares and ETFs at the counters, watch the giant index board, and bid for IPOs at the listings desk.',
    services: [],
  },
  {
    id: 'bank', name: 'Origin Bank', short: 'ORIGIN BANK', style: 'bank', interior: 'bank',
    x: -50, z: 0, w: 30, d: 24, h: 15, color: 0xe6dfd0, accent: 0x2fbf71, door: '+x', desk: 'bank-desk',
    blurb: 'A classic banking hall with separate counters: accounts and cards, deposits, loans, and the manager\'s cabin.',
    services: [],
  },
  {
    id: 'home', name: 'Your Home', short: 'HOME', style: 'house', interior: 'home',
    x: 46, z: 46, w: 16, d: 12, h: 7.5, color: 0xf0e6d6, accent: 0xb5563c, door: '-z',
    blurb: 'Your own house. Check your portfolio on the laptop, order groceries and pay bills from the kitchen, change clothes or rest.',
    services: [],
  },
  {
    id: 'mall', name: 'ORIGIN Mall', short: 'ORIGIN MALL', style: 'mall', interior: 'mall',
    x: -50, z: 50, w: 36, d: 32, h: 19, color: 0xeef1f4, accent: 0x3d9cf5, door: '+x',
    blurb: 'A two-floor glass mall where every shop teaches one money lesson. Ground floor: walk-in Volt Electronics, Swarna Gold and Trendline Fashion showrooms, the Wishlist Wall and an ATM. Level 2: Cineplex Origin with four screens. Open 10 am to 10 pm; the Cineplex runs until midnight.',
    services: [],
  },
  {
    id: 'calc-centre', name: 'Origin Calculator Centre', short: 'CALC CENTRE', style: 'calc', interior: 'calc',
    x: 0, z: -50, w: 30, d: 24, h: 13, color: 0x20252d, accent: 0xf0c868, door: '+z',
    blurb: 'Every money calculator under one roof, each with a helper who explains what to type in and how to read the answer.',
    services: [],
  },
];

// Services that used to have their own buildings now live at counters inside AccoFinTra Tower.
// Old ids still resolve (waypoints, agent "show me" buttons) and lead to the tower.
export const MOVED_TO_TOWER = ['bond-market', 'derivatives', 'commodities', 'research', 'mutual-fund', 'fintech', 'academy', 'insurance', 'retirement', 'real-estate', 'govt-savings', 'tax-office', 'job-centre', 'credit-bureau'];

// Block uses (block centre coordinates). The compact 3 × 3 core city is hand-placed.
// Blocks holding a landmark building are left out automatically. (0, 50) is Central Park (built separately).
const CORE = {
  residential: [[-50, -50]],
  parks: [[50, -50]], // the old mall plot is an open garden plaza
  bazaar: [],
  business: [],
};
const LANDMARKS = { lake: [], stadium: [], centralPark: [[0, 50]] };
const RING = [-50, 0, 50], RING_Z = [-50, 0, 50];
const hasBuilding = (x, z) => BUILDINGS.some((b) => Math.abs(b.x - x) < 25 && Math.abs(b.z - z) < 25);
const extra = { residential: [], parks: [], business: [] };
const taken = (x, z) => [...Object.values(CORE), ...Object.values(LANDMARKS)].some((l) => l.some(([a, b]) => a === x && b === z)) || hasBuilding(x, z);
for (const x of RING) for (const z of RING_Z) {
  if (Math.max(Math.abs(x), Math.abs(z)) <= 100 || taken(x, z)) continue;
  const k = ((x * 7 + z * 13) / 50 + 100) % 9; // deterministic variety
  if (z <= -150 || (x >= 150 && z <= 50)) extra[k < 1.5 ? 'parks' : 'business'].push([x, z]);
  else extra[k < 2 ? 'parks' : 'residential'].push([x, z]);
}
const free = (l) => l.filter(([x, z]) => !hasBuilding(x, z));
export const DISTRICTS = {
  residential: free([...CORE.residential, ...extra.residential]),
  parks: free([...CORE.parks, ...extra.parks]),
  bazaar: CORE.bazaar,
  business: free([...CORE.business, ...extra.business]),
  ...LANDMARKS,
};

/** Entrance point (outside the door) and the yaw a player faces when walking in. */
export function doorPoint(b, offset = 1.9) {
  switch (b.door) {
    case '+z': return { x: b.x, z: b.z + b.d / 2 + offset, face: Math.PI };
    case '-z': return { x: b.x, z: b.z - b.d / 2 - offset, face: 0 };
    case '+x': return { x: b.x + b.w / 2 + offset, z: b.z, face: -Math.PI / 2 };
    case '-x': return { x: b.x - b.w / 2 - offset, z: b.z, face: Math.PI / 2 };
    default: throw new Error(`bad door side ${b.door}`);
  }
}

export const buildingById = Object.fromEntries(BUILDINGS.map((b) => [b.id, b]));
for (const id of MOVED_TO_TOWER) buildingById[id] = buildingById['accofintra-hq'];
