// Every tuning number, colour and place name in one place. The playfield is a fixed
// 1280x720 logical star map; the renderer scales it to the window, so no rule below
// depends on the screen size. The log panel overlays the right edge, so every named
// site sits left of x = 900 and the panel never hides a planet.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The survey skiff. Thrust accelerates it; drag bleeds speed so it drifts, not stops. */
export const SHIP = {
  radius: 13,
  accel: 340,
  maxSpeed: 310,
  drag: 0.55,
  turnRate: 0,
};

/** Fuel: what a route costs. Full thrust burns FUEL_DRAIN a second; a survey siphons
 * FUEL_PER_SURVEY back, and docking at the Halcyon Gate refuels at GATE_REFUEL a second. */
export const FUEL = {
  max: 100,
  start: 100,
  drain: 3.0,
  perSurvey: 20,
  gateRefuel: 30,
  lowWarn: 25,
};

/** Hull: what the rocks cost. A survey patches HULL_PER_SURVEY back. */
export const HULL = { max: 100, start: 100, perSurvey: 15, hitDamage: 25 };

/** Ore: the resource figure. A drift cache pays CACHE_ORE; a survey pays its site's yield. */
export const ORE = { cache: 12 };

/** Points: ore is worth 10, a survey 150, and a finished survey adds a time bonus. */
export const SCORE = { ore: 10, survey: 150, timeBonusPerSecond: 5, timeBonusCapSeconds: 360 };

/** Scan: hold within SCAN_RANGE of a site and press E (or click the site) to run a
 * SCAN_SECONDS scan. The ring fills; when it closes the site is surveyed. */
export const SCAN = { range: 78, seconds: 1.1 };

/** The Halcyon Gate, the refuel station the skiff launches from. Dock inside its ring. */
export const GATE = { x: 130, y: 360, radius: 26, dockRadius: 74 };

/** The six sites worth reaching. kind picks how the renderer draws it; yield is its ore. */
export const SITES = [
  {
    id: 'pale-meridian',
    name: 'Pale Meridian',
    kind: 'ice',
    x: 245, y: 128, radius: 40,
    yield: 30,
    blurb: 'Glacier plains under a thin aurora. Ice cores read old and clean.',
  },
  {
    id: 'kestrels-rest',
    name: "Kestrel's Rest",
    kind: 'station',
    x: 480, y: 105, radius: 28,
    yield: 25,
    blurb: 'A derelict relay station, still warm. Its logs name the Reach.',
  },
  {
    id: 'emberfall',
    name: 'Emberfall',
    kind: 'volcanic',
    x: 855, y: 165, radius: 48,
    yield: 40,
    blurb: 'A young world splitting open. Basalt glass, rich in ore.',
  },
  {
    id: 'veyls-garden',
    name: "Veyl's Garden",
    kind: 'garden',
    x: 815, y: 470, radius: 52,
    yield: 35,
    blurb: 'Cloud bands over green seas. Something here grows in spirals.',
  },
  {
    id: 'tideglass',
    name: 'Tideglass',
    kind: 'ocean',
    x: 610, y: 600, radius: 56,
    yield: 35,
    blurb: 'One ocean, no land. The tide keeps a slow, perfect time.',
  },
  {
    id: 'hollow-choir',
    name: 'The Hollow Choir',
    kind: 'anomaly',
    x: 300, y: 585, radius: 36,
    yield: 50,
    blurb: 'A signal with no source, singing in prime numbers.',
  },
];

/** Drifting rocks. They hurt on contact and bounce the skiff away. */
export const ASTEROIDS = { count: 10, minRadius: 10, maxRadius: 22, maxSpeed: 26 };

/** Drift caches: golden salvage, free for the taking. */
export const CACHES = { count: 8, radius: 11 };

/** The mission clock: a survey finished inside TIME_PAR seconds earns the full bonus. */
export const TIME_PAR = 300;

/** The log panel keeps this many entries; the renderer shows the newest LOG_SHOWN. */
export const LOG_MAX = 10;
export const LOG_SHOWN = 6;

export const PALETTE = {
  backdrop: '#05070f',
  deep: '#0a0f22',
  nebulaA: '#1b2a55',
  nebulaB: '#3a1f4d',
  nebulaC: '#123a3a',
  panel: 'rgba(10, 16, 34, 0.82)',
  panelEdge: '#2c3a5e',
  text: '#e8eefc',
  muted: '#93a1c0',
  gold: '#f2c94c',
  fuel: '#4fc3f7',
  hull: '#7ee081',
  danger: '#e5534b',
  ship: '#dfe8ff',
  shipTrim: '#f2c94c',
  scanRing: '#7ee0d2',
  navLine: '#7ee0d2',
  title: '#f2c94c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'vela-drift.best';
