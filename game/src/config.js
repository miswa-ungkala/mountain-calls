// Every tuning number, name and colour in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below
// depends on the screen size.
export const VIEW = { width: 1280, height: 720 };

// One region is a room of tiles; the pass is 3x3 regions (region numbers 1..9).
export const REGION = { cols: 30, rows: 16, tile: 26 };
// Map origin (top-left of the region grid) inside the 1280x720 frame.
export const MAP = { x: 28, y: 64 };
// Right-hand panel.
export const PANEL = { x: 872, width: 384 };

export const PLAYER = { maxHp: 20, maxStamina: 20, attack: 5, shoveCost: 3, throwDmg: 3 };

// The nine regions, in reading order. Each has a terrain flavour that decides
// which gear gates it and which enemies live there.
export const REGIONS = [
  { name: 'Foothills', terrain: 'meadow', blurb: 'The trailhead. The shrine stands here.' },
  { name: 'Pinewood', terrain: 'forest', blurb: 'Tall pines. Something moves between them.' },
  { name: 'River Crossing', terrain: 'river', blurb: 'Cold water. A rope gets you across.' },
  { name: 'Ice Field', terrain: 'ice', blurb: 'Black ice. Crampons or a slide.' },
  { name: 'Dark Hollow', terrain: 'dark', blurb: 'No light reaches here. Bring a torch.' },
  { name: 'Chasm Cut', terrain: 'chasm', blurb: 'A sheer cut. A rope is the only way over.' },
  { name: 'Cursed Shrine', terrain: 'curse', blurb: 'Fog that drinks health. A charm wards it.' },
  { name: 'High Pass', terrain: 'rock', blurb: 'Wind and loose stone above the clouds.' },
  { name: 'The Summit', terrain: 'summit', blurb: 'Where the quest ends, one way or another.' },
];

// Quest kinds, one per seed.
export const QUESTS = {
  relic: { title: 'RECOVER THE RELIC', verb: 'Recover the Sunken Relic and carry it back to the shrine.' },
  curse: { title: 'BREAK THE CURSE', verb: 'Touch the three shrine stones in the order the clue gives.' },
  beast: { title: 'DRIVE OUT THE BEAST', verb: 'Slay the Beast that dens on the Summit.' },
};

// Gear: what it is, what danger it opens, and its one-letter glyph on the map.
export const GEAR = {
  rope: { name: 'Rope', glyph: 'r', opens: 'Cross chasm and river without harm.' },
  crampons: { name: 'Crampons', glyph: 'c', opens: 'Walk ice without sliding.' },
  torch: { name: 'Torch', glyph: 't', opens: 'Light the Dark Hollow.' },
  charm: { name: 'Charm', glyph: 'a', opens: 'Ward the curse fog.' },
  pick: { name: 'Iron Pick', glyph: 'p', opens: '+2 damage on every attack.' },
  herb: { name: 'Herb', glyph: 'h', opens: 'Eat to heal 6 HP. (press E)' },
  stone: { name: 'Throwing stone', glyph: 's', opens: 'Throw for 3 damage at range 3. (press F)' },
};

// Enemy kinds: glyph, hit points, damage, and the intent the panel shows.
export const ENEMIES = {
  wolf: { name: 'Wolf', glyph: 'w', hp: 6, dmg: 2, intent: 'LUNGE', range: 1 },
  imp: { name: 'Rock Imp', glyph: 'i', hp: 4, dmg: 2, intent: 'HURL STONE', range: 3 },
  bat: { name: 'Cave Bat', glyph: 'b', hp: 3, dmg: 1, intent: 'SWOOP', range: 1 },
  beast: { name: 'The Beast', glyph: 'B', hp: 24, dmg: 4, intent: 'REAR AND ROAR', range: 1 },
};

export const PALETTE = {
  bg: '#0d0f14',
  frame: '#232a38',
  title: '#f2c94c',
  text: '#e8ecf2',
  muted: '#8b93a3',
  dim: '#5a6272',
  hp: '#e5534b',
  stamina: '#4fc3f7',
  player: '#ffd94d',
  floor: '#3a4152',
  rock: '#6b7280',
  tree: '#4caf6d',
  water: '#3a86c8',
  ice: '#9fd8ef',
  chasm: '#1a1218',
  fog: '#9b7ec8',
  gold: '#f2c94c',
  enemy: '#e5534b',
  beast: '#ff5a3c',
  panel: '#161a23',
  panelLine: '#2c3444',
  good: '#7ed491',
  warn: '#ffb454',
  changed: '#ff8a5c',
};

export const FONT = '"DejaVu Sans Mono", "Courier New", monospace';
export const BEST_KEY = 'mountain-calls.best';
