// Every tuning number, team and colour in one place. The pitch is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule
// below depends on the screen size. A match is 90 game-minutes and one real
// second is one game-minute, so a full match lasts 90 seconds of play.

export const FIELD = { width: 1280, height: 720 };

/** The pitch itself, inside the stands and the HUD strip at the top. */
export const PITCH = { x: 70, y: 118, width: 1140, height: 502 };
export const GOAL = { width: 150, depth: 26 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A match lasts 90 game-minutes; the clock shows 00' to 90'. */
export const MATCH_MINUTES = 90;
export const HALF_MINUTES = 45;
/** Seconds of real time the halftime break lasts. */
export const HALFTIME_SECONDS = 3;
/** Seconds the goal celebration banner shows before the next kickoff. */
export const GOAL_CELEBRATION = 3;
/** Seconds a restart (throw-in, corner, goal kick) waits before play resumes. */
export const RESTART_WAIT = 1.2;

/** Five players a side: one goalkeeper and four outfield players. */
export const TEAM_SIZE = 5;
export const PLAYER_RADIUS = 13;
export const BALL_RADIUS = 7;

export const PLAYER = {
  /** Outfield walk speed, pixels a second. */
  speed: 235,
  /** Sprint speed while stamina lasts. */
  sprintSpeed: 325,
  /** Goalkeeper's top speed when diving for a shot. */
  keeperSpeed: 300,
  /** How fast the ball carrier dribbles (a touch slower than running free). */
  dribbleSpeed: 205,
  /** Stamina drains while sprinting and refills while walking. */
  staminaMax: 100,
  staminaDrain: 26,
  staminaRefill: 15,
  /** Seconds a tackle lunges for, and its cooldown. */
  tackleTime: 0.28,
  tackleCooldown: 1.0,
  tackleRange: 30,
  tackleLunge: 420,
};

export const BALL = {
  /** Rolling friction: velocity kept per second. */
  friction: 0.62,
  /** A pass travels at this speed; a shot is faster. */
  passSpeed: 540,
  shotSpeed: 760,
  /** The ball is "loose" above this speed and nobody owns it. */
  looseSpeed: 300,
  /** How close a player must be to trap a slow ball. */
  trapRadius: 24,
  /** How far ahead of its owner a dribbled ball sits. */
  dribbleGap: 18,
};

export const SHOOT = {
  /** Inside this distance a shot is on target unless the keeper saves it. */
  closeRange: 300,
  /** Beyond this the shot is a hopeful long ball. */
  longRange: 620,
  /** Base chance a pressured long shot misses the frame entirely. */
  missBase: 0.06,
};

/** Difficulty: how fast and how sharp the computer side is. */
export const DIFFICULTY = {
  rookie: { label: 'Rookie', oppSpeed: 0.88, reaction: 0.35, keeperReach: 0.85, shotError: 0.12 },
  pro: { label: 'Pro', oppSpeed: 1.0, reaction: 0.18, keeperReach: 1.15, shotError: 0.07 },
  legend: { label: 'Legend', oppSpeed: 1.1, reaction: 0.08, keeperReach: 1.3, shotError: 0.04 },
};

/** The six fictional kampung teams. None of them is a real club. */
export const TEAMS = [
  { id: 'elang', name: 'Elang Sawah', short: 'ELA', color: '#2e9e4f', trim: '#ffffff', pace: 0.98, shooting: 1.0, keeping: 1.0 },
  { id: 'banteng', name: 'Banteng Merah', short: 'BAN', color: '#d23b3b', trim: '#ffffff', pace: 1.04, shooting: 1.05, keeping: 0.96 },
  { id: 'hiu', name: 'Hiu Biru', short: 'HIU', color: '#2f6fd0', trim: '#ffffff', pace: 1.0, shooting: 0.98, keeping: 1.06 },
  { id: 'kancil', name: 'Kancil Kuning', short: 'KAN', color: '#e8b820', trim: '#222222', pace: 1.06, shooting: 1.0, keeping: 0.96 },
  { id: 'komodo', name: 'Komodo Hitam', short: 'KOM', color: '#3a3f4a', trim: '#e8b820', pace: 0.96, shooting: 1.04, keeping: 1.02 },
  { id: 'merpati', name: 'Merpati Putih', short: 'MER', color: '#ececec', trim: '#2f6fd0', pace: 1.0, shooting: 0.96, keeping: 1.04 },
];

/** Formation anchors, as fractions of the pitch from a team's own goal (x) and width (y). */
export const FORMATION = [
  { role: 'GK', x: 0.04, y: 0.5 },
  { role: 'DF', x: 0.22, y: 0.26 },
  { role: 'DF', x: 0.22, y: 0.74 },
  { role: 'MF', x: 0.45, y: 0.5 },
  { role: 'FW', x: 0.68, y: 0.5 },
];

export const PALETTE = {
  backdrop: '#0d1f14',
  standTop: '#14261a',
  standBottom: '#14261a',
  grassA: '#3d9b4f',
  grassB: '#358a45',
  line: 'rgba(255,255,255,0.85)',
  post: '#f5f5f5',
  net: 'rgba(255,255,255,0.35)',
  ball: '#ffffff',
  shadow: 'rgba(0,0,0,0.35)',
  hud: '#101b13',
  hudEdge: '#24402c',
  text: '#f2f5f0',
  muted: '#a9bfa9',
  gold: '#f2c94c',
  banner: 'rgba(10,20,12,0.88)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best tournament result is kept between visits (this browser only). */
export const BEST_KEY = 'kampung-cup.best';
