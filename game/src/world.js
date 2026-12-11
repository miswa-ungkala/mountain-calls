// The world: a seeded mountain pass of nine connected regions, one @ adventurer,
// one quest, gear that gates danger, enemies with readable intents, and a pass
// that changes when you walk back through it. Pure logic, no rendering here:
// every step is deterministic from the seed.
import { ENEMIES, GEAR, PLAYER, QUESTS, REGION, REGIONS } from './config.js';
import { createRandom, randInt, randPick, randShuffle } from './random.js';

export const TILE = {
  ROCK: '#', FLOOR: '.', TREE: 'T', WATER: '~', ICE: 'I', CHASM: '=',
  FOG: 'C', GATE: '+', SHRINE: 'S', STONE: 'O', RELIC: '%',
  FALL: 'x', TRAIL: '>', BRIDGE: 'n',
};
const W = REGION.cols;
const H = REGION.rows;
// Gate tiles on each side (only where a neighbour region exists).
const GATES = { n: { x: 15, y: 0 }, s: { x: 15, y: 15 }, w: { x: 0, y: 8 }, e: { x: 29, y: 8 } };
const OPPOSITE = { n: 's', s: 'n', w: 'e', e: 'w' };
// Neighbour region index for a direction, or -1 at the pass edge.
function neighbour(region, dir) {
  const row = Math.floor(region / 3);
  const col = region % 3;
  if (dir === 'n') return row > 0 ? region - 3 : -1;
  if (dir === 's') return row < 2 ? region + 3 : -1;
  if (dir === 'w') return col > 0 ? region - 1 : -1;
  return col < 2 ? region + 1 : -1;
}

function blankTiles() {
  const tiles = [];
  for (let y = 0; y < H; y += 1) {
    const row = [];
    for (let x = 0; x < W; x += 1) row.push(TILE.FLOOR);
    tiles.push(row);
  }
  return tiles;
}

function scatter(rng, tiles, glyph, count, avoid) {
  let placed = 0;
  let guard = 0;
  while (placed < count && guard < count * 40) {
    guard += 1;
    const x = randInt(rng, 1, W - 2);
    const y = randInt(rng, 1, H - 2);
    if (tiles[y][x] !== TILE.FLOOR) continue;
    if (avoid && avoid.some((p) => Math.abs(p.x - x) + Math.abs(p.y - y) < 3)) continue;
    tiles[y][x] = glyph;
    placed += 1;
  }
}

/** Build one region's tiles from the seed. `quest` decides where quest objects go. */
function genRegion(rng, index, quest) {
  const tiles = blankTiles();
  const terrain = REGIONS[index].terrain;
  // Rock border, with gates cut where neighbours exist.
  for (let x = 0; x < W; x += 1) { tiles[0][x] = TILE.ROCK; tiles[H - 1][x] = TILE.ROCK; }
  for (let y = 0; y < H; y += 1) { tiles[y][0] = TILE.ROCK; tiles[y][W - 1] = TILE.ROCK; }
  for (const dir of ['n', 's', 'w', 'e']) {
    if (neighbour(index, dir) >= 0) {
      const g = GATES[dir];
      tiles[g.y][g.x] = TILE.GATE;
    }
  }
  const gates = { n: GATES.n, s: GATES.s, w: GATES.w, e: GATES.e };
  if (index === 0) tiles[2][2] = TILE.SHRINE; // the trailhead shrine
  if (terrain === 'forest') scatter(rng, tiles, TILE.TREE, 14);
  if (terrain === 'rock' || terrain === 'summit') scatter(rng, tiles, TILE.ROCK, 10);
  if (terrain === 'meadow') scatter(rng, tiles, TILE.TREE, 6);
  if (terrain === 'river') {
    // A band of water across the middle, crossed by one narrow bridge.
    const bridgeX = randInt(rng, 5, W - 6);
    for (let x = 1; x < W - 1; x += 1) {
      tiles[7][x] = TILE.WATER;
      tiles[8][x] = TILE.WATER;
    }
    tiles[7][bridgeX] = TILE.BRIDGE;
    tiles[8][bridgeX] = TILE.BRIDGE;
  }
  if (terrain === 'ice') {
    for (let y = 5; y <= 10; y += 1) {
      for (let x = 8; x <= 21; x += 1) {
        if (rng() < 0.85) tiles[y][x] = TILE.ICE;
      }
    }
    scatter(rng, tiles, TILE.ROCK, 5);
  }
  if (terrain === 'dark') {
    scatter(rng, tiles, TILE.ROCK, 8);
    scatter(rng, tiles, TILE.TREE, 8);
  }
  if (terrain === 'chasm') {
    // A sheer cut down the middle: only a rope gets you over.
    for (let y = 1; y < H - 1; y += 1) {
      tiles[y][14] = TILE.CHASM;
      tiles[y][15] = TILE.CHASM;
    }
    scatter(rng, tiles, TILE.ROCK, 7);
  }
  if (terrain === 'curse') {
    for (let i = 0; i < 3; i += 1) {
      const cx = randInt(rng, 4, W - 6);
      const cy = randInt(rng, 3, H - 4);
      for (let y = cy - 1; y <= cy + 1; y += 1) {
        for (let x = cx - 1; x <= cx + 1; x += 1) {
          if (tiles[y][x] === TILE.FLOOR) tiles[y][x] = TILE.FOG;
        }
      }
    }
  }
  // Quest objects.
  if (quest.kind === 'relic' && index === quest.targetRegion) {
    const x = randInt(rng, 20, W - 4);
    const y = randInt(rng, 3, H - 4);
    if (tiles[y][x] === TILE.FLOOR) tiles[y][x] = TILE.RELIC;
    else tiles[4][24] = TILE.RELIC;
    quest.relicAt = { region: index, x, y };
  }
  if (quest.kind === 'curse' && quest.stoneRegions.includes(index)) {
    const order = quest.stoneRegions.indexOf(index);
    const x = 4 + order * 9;
    const y = 4 + order * 3;
    tiles[y][x] = TILE.STONE;
    quest.stones.push({ region: index, x, y, order, name: ['PINE', 'RIVER', 'SUMMIT'][order] });
  }
  // The tile just inside each gate must stay open, after every scatter: a
  // sealed gate turns a region into a trap with no way out.
  for (const dir of ['n', 's', 'w', 'e']) {
    if (neighbour(index, dir) >= 0) {
      const g = GATES[dir];
      const ix = g.x + (dir === 'w' ? 1 : dir === 'e' ? -1 : 0);
      const iy = g.y + (dir === 'n' ? 1 : dir === 's' ? -1 : 0);
      tiles[iy][ix] = TILE.FLOOR;
    }
  }
  return { tiles, gates };
}

function genEnemies(rng, index, quest, tiles) {
  // Enemies must spawn on open floor, never on water, chasm, rock or a tree.
  function openSpot() {
    for (let tries = 0; tries < 60; tries += 1) {
      const x = randInt(rng, 4, W - 5);
      const y = randInt(rng, 3, H - 4);
      if (tiles[y][x] === TILE.FLOOR) return { x, y };
    }
    return { x: 20, y: 10 };
  }
  const list = [];
  if (index === 0) {
    const spot = openSpot();
    list.push({ kind: 'wolf', x: spot.x, y: spot.y, hp: ENEMIES.wolf.hp, roarNext: false });
    return list;
  }
  const count = index === 8 ? 2 : randInt(rng, 2, 3);
  const kinds = index === 4 ? ['bat', 'bat', 'imp'] : index === 6 ? ['imp', 'wolf', 'bat'] : ['wolf', 'imp', 'bat'];
  for (let i = 0; i < count; i += 1) {
    const kind = kinds[randInt(rng, 0, kinds.length - 1)];
    const spot = openSpot();
    list.push({
      kind,
      x: spot.x,
      y: spot.y,
      hp: ENEMIES[kind].hp,
      roarNext: false,
    });
  }
  if (index === 8 && quest.kind === 'beast') {
    const spot = tiles[7][22] === TILE.FLOOR ? { x: 22, y: 7 } : openSpot();
    list.push({ kind: 'beast', x: spot.x, y: spot.y, hp: ENEMIES.beast.hp, roarNext: false });
  }
  return list;
}

function genItems(rng, index, tiles) {
  // Gear is placed BEFORE the danger it opens, so the pass is always fair:
  // rope in region 1 (river is 2, chasm is 5), crampons in 2 (ice is 3),
  // torch in 3 (dark is 4), charm in 4 (curse is 6), pick in 5.
  const table = {
    1: [{ kind: 'rope', x: 24, y: 4 }, { kind: 'herb', x: 6, y: 12 }],
    2: [{ kind: 'crampons', x: 24, y: 12 }, { kind: 'stone', x: 5, y: 4 }, { kind: 'stone', x: 6, y: 4 }],
    3: [{ kind: 'torch', x: 5, y: 12 }, { kind: 'herb', x: 24, y: 4 }],
    4: [{ kind: 'charm', x: 24, y: 4 }, { kind: 'stone', x: 5, y: 12 }],
    5: [{ kind: 'pick', x: 5, y: 4 }, { kind: 'herb', x: 24, y: 12 }],
    6: [{ kind: 'stone', x: 24, y: 12 }, { kind: 'herb', x: 5, y: 12 }],
    7: [{ kind: 'herb', x: 24, y: 4 }, { kind: 'stone', x: 5, y: 12 }],
  };
  // An item must sit on open floor: nudge it to the nearest floor tile when
  // the terrain scatter covered its spot, so nothing is ever unreachable.
  return (table[index] || []).map((item) => {
    if (tiles[item.y][item.x] === TILE.FLOOR) return { ...item };
    for (let r = 1; r <= 6; r += 1) {
      for (let dy = -r; dy <= r; dy += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          if (Math.abs(dx) + Math.abs(dy) !== r) continue;
          const nx = item.x + dx;
          const ny = item.y + dy;
          if (nx >= 1 && ny >= 1 && nx < W - 1 && ny < H - 1 && tiles[ny][nx] === TILE.FLOOR) {
            return { ...item, x: nx, y: ny };
          }
        }
      }
    }
    return { ...item };
  });
}

/** Create a fresh world from a seed. Nothing here reads the clock or Math.random. */
export function createWorld(seed) {
  const rng = createRandom(seed);
  const questKind = ['relic', 'curse', 'beast'][seed % 3];
  const quest = {
    kind: questKind,
    title: QUESTS[questKind].title,
    verb: QUESTS[questKind].verb,
    targetRegion: questKind === 'relic' ? 6 + (seed % 3) : questKind === 'beast' ? 8 : -1,
    stoneRegions: [2, 4, 7],
    stones: [],
    stonesTouched: 0,
    relicAt: null,
    relicCarried: false,
    beastSlain: false,
  };
  const regions = [];
  for (let i = 0; i < 9; i += 1) regions.push(genRegion(rng, i, quest));
  // The clue is generated from the real quest placement: it is always true.
  if (quest.kind === 'relic') {
    quest.clue = `The Sunken Relic sleeps in REGION ${quest.targetRegion + 1} (${REGIONS[quest.targetRegion].name}) — past the ice, where the river bends. Bring it home to the shrine.`;
  } else if (quest.kind === 'curse') {
    quest.clue = 'Touch the shrine stones in this order: PINE (Region 3) → RIVER (Region 5) → SUMMIT (Region 8). Wrong order wakes the fog.';
  } else {
    quest.clue = 'The Beast dens in REGION 9 (The Summit). It rears before it roars — step back when it rears, or the roar takes 6 HP.';
  }
  const world = {
    seed,
    rng,
    regions,
    enemies: regions.map((region, i) => genEnemies(rng, i, quest, region.tiles)),
    items: regions.map((region, i) => genItems(rng, i, region.tiles)),
    quest,
    player: {
      region: 0, x: 4, y: 4, hp: PLAYER.maxHp, stamina: PLAYER.maxStamina,
      stones: 2, herbs: 2, gear: new Set(), facing: { x: 1, y: 0 },
    },
    visited: [true, false, false, false, false, false, false, false, false],
    changed: [false, false, false, false, false, false, false, false, false],
    log: [`Seed ${seed}. ${QUESTS[questKind].title}. ${quest.clue}`],
    turn: 0,
    outcome: null, // 'won' | 'dead'
    cause: '',
    banner: '',
    bannerTurn: -1,
    storm: 0, // turns of snowstorm left (from a changed pass)
    best: 0,
  };
  return world;
}

/** Reset a world to its fresh seeded state (same seed, same world). */
export function resetWorld(world) {
  const fresh = createWorld(world.seed);
  for (const key of Object.keys(fresh)) world[key] = fresh[key];
}

function tileAt(world, region, x, y) {
  if (x < 0 || y < 0 || x >= W || y >= H) return TILE.ROCK;
  return world.regions[region].tiles[y][x];
}

function enemyAt(world, region, x, y) {
  return world.enemies[region].find((e) => e.x === x && e.y === y) || null;
}

function log(world, message) {
  world.log.push(message);
  if (world.log.length > 6) world.log.shift();
}

export function playerAttack(world) {
  return PLAYER.attack + (world.player.gear.has('pick') ? 2 : 0);
}

function inFog(world) {
  const p = world.player;
  return tileAt(world, p.region, p.x, p.y) === TILE.FOG && !world.player.gear.has('charm');
}

function inDark(world) {
  return REGIONS[world.player.region].terrain === 'dark' && !world.player.gear.has('torch');
}

/** The nearest enemy that matters for the encounter panel, with its intent. */
export function nearestEnemy(world) {
  const p = world.player;
  let best = null;
  let bestD = 99;
  for (const e of world.enemies[p.region]) {
    const d = Math.abs(e.x - p.x) + Math.abs(e.y - p.y);
    if (d < bestD) { bestD = d; best = e; }
  }
  if (!best || bestD > 4) return null;
  const def = ENEMIES[best.kind];
  let intent = def.intent;
  let dmg = def.dmg;
  if (best.kind === 'beast' && best.roarNext) { intent = 'ROAR'; dmg = 6; }
  if (best.kind === 'imp' && bestD > def.range) { intent = 'CLOSING IN'; dmg = 0; }
  return { enemy: best, def, dist: bestD, intent, dmg, adjacent: bestD === 1 };
}

/** Can the player step onto this tile? Returns 'ok', a block reason, or 'gate'. */
function stepCheck(world, region, x, y) {
  const t = tileAt(world, region, x, y);
  if (t === TILE.ROCK || t === TILE.TREE || t === TILE.FALL) return 'Solid rock. No way through.';
  if (t === TILE.GATE) return 'gate';
  if (t === TILE.CHASM && !world.player.gear.has('rope')) return 'A sheer chasm. You need a Rope to cross.';
  if (t === TILE.WATER && !world.player.gear.has('rope')) return 'water';
  return 'ok';
}

function pickup(world) {
  const p = world.player;
  const items = world.items[p.region];
  const idx = items.findIndex((it) => it.x === p.x && it.y === p.y);
  if (idx < 0) return;
  const item = items[idx];
  items.splice(idx, 1);
  if (item.kind === 'stone') { p.stones += 1; log(world, `Picked up a throwing stone. (${p.stones} carried)`); return; }
  if (item.kind === 'herb') { p.herbs += 1; log(world, `Picked up an herb. (${p.herbs} carried)`); return; }
  p.gear.add(item.kind);
  log(world, `Picked up the ${GEAR[item.kind].name} — ${GEAR[item.kind].opens}`);
}

function questTile(world) {
  const p = world.player;
  const t = tileAt(world, p.region, p.x, p.y);
  const q = world.quest;
  if (q.kind === 'relic' && t === TILE.RELIC) {
    world.regions[p.region].tiles[p.y][p.x] = TILE.FLOOR;
    q.relicCarried = true;
    log(world, 'You lift the Sunken Relic. Carry it back to the shrine in Region 1.');
  }
  if (q.kind === 'relic' && q.relicCarried && t === TILE.SHRINE) {
    world.outcome = 'won';
    world.cause = 'The relic rests on the shrine. The mountain lets you go.';
  }
  if (q.kind === 'curse' && t === TILE.STONE) {
    const stone = q.stones.find((s) => s.region === p.region && s.x === p.x && s.y === p.y);
    if (stone) {
      const expected = q.stones[q.stonesTouched];
      if (expected && stone.order === expected.order) {
        q.stonesTouched += 1;
        world.regions[p.region].tiles[p.y][p.x] = TILE.FLOOR;
        log(world, `Stone ${stone.name} hums and goes quiet. (${q.stonesTouched}/3)`);
        if (q.stonesTouched >= 3) {
          world.outcome = 'won';
          world.cause = 'The third stone goes quiet. The curse lifts like morning fog.';
        }
      } else {
        world.player.hp -= 2;
        log(world, `Wrong stone! The fog bites you. (-2 HP) The clue says: ${q.stonesTouched === 0 ? 'PINE' : q.stonesTouched === 1 ? 'RIVER' : 'SUMMIT'} next.`);
      }
    }
  }
}

/** The pass changes when you walk back through a region you already visited. */
function applyPassChange(world) {
  const r = world.player.region;
  if (world.changed[r]) return;
  world.changed[r] = true;
  const tiles = world.regions[r].tiles;
  const rng = world.rng;
  // Rockfall seals a stretch of open floor near the entry; a goat trail opens
  // through rock elsewhere. Both stay marked, so the change is visible.
  // Never seal the tile just inside a gate.
  const gateApproaches = new Set(['15,1', '15,14', '1,8', '28,8']);
  let falls = 0;
  let guard = 0;
  while (falls < 4 && guard < 200) {
    guard += 1;
    const x = randInt(rng, 2, W - 3);
    const y = randInt(rng, 2, H - 3);
    if (gateApproaches.has(`${x},${y}`)) continue;
    if (tiles[y][x] === TILE.FLOOR && Math.abs(x - world.player.x) + Math.abs(y - world.player.y) > 4) {
      tiles[y][x] = TILE.FALL;
      falls += 1;
    }
  }
  let trails = 0;
  guard = 0;
  while (trails < 3 && guard < 200) {
    guard += 1;
    const x = randInt(rng, 2, W - 3);
    const y = randInt(rng, 2, H - 3);
    if (tiles[y][x] === TILE.ROCK) { tiles[y][x] = TILE.TRAIL; trails += 1; }
  }
  world.storm = 8;
  world.banner = 'THE PASS HAS CHANGED';
  world.bannerTurn = world.turn;
  log(world, 'THE PASS HAS CHANGED: rockfall seals the old way — a goat trail opens through the rock. Snow moves in.');
}

function enterRegion(world, region, dir) {
  const p = world.player;
  const gate = GATES[OPPOSITE[dir]];
  p.region = region;
  // Step just inside the opposite gate: arriving eastward you enter through the
  // new region's west gate, so you step one tile east of it, and so on.
  p.x = gate.x + (dir === 'e' ? 1 : dir === 'w' ? -1 : 0);
  p.y = gate.y + (dir === 's' ? 1 : dir === 'n' ? -1 : 0);
  const wasVisited = world.visited[region];
  world.visited[region] = true;
  log(world, `Region ${region + 1}: ${REGIONS[region].name}. ${REGIONS[region].blurb}`);
  if (wasVisited) applyPassChange(world);
}

function moveEnemies(world) {
  const p = world.player;
  const rng = world.rng;
  for (const e of world.enemies[p.region]) {
    const def = ENEMIES[e.kind];
    const d = Math.abs(e.x - p.x) + Math.abs(e.y - p.y);
    // Ordinary creatures move on alternate turns, so the player can outrun
    // them and a fight is a choice; the Beast is faster and always acts.
    if (e.kind !== 'beast' && world.turn % 2 === 1) continue;
    if (e.kind === 'beast') {
      if (e.roarNext) {
        if (d <= 2) {
          p.hp -= 6;
          log(world, 'The Beast ROARS — 6 damage! Step back when it rears.');
        } else {
          log(world, 'The Beast roars at empty air. It wasted its roar.');
        }
        e.roarNext = false;
        continue;
      }
      if (d === 1) { p.hp -= def.dmg; log(world, `The Beast mauls you. (-${def.dmg} HP)`); continue; }
      if (d <= 3 && rng() < 0.5) { e.roarNext = true; log(world, 'The Beast rears up — it will ROAR next turn!'); continue; }
    } else if (e.kind === 'wolf') {
      if (d === 1) { p.hp -= def.dmg; log(world, `The wolf lunges. (-${def.dmg} HP)`); continue; }
      if (d <= 4) { stepToward(world, e, p.x, p.y); continue; }
    } else if (e.kind === 'imp') {
      if (d >= 2 && d <= 3) { p.hp -= def.dmg; log(world, `The imp hurls a stone. (-${def.dmg} HP)`); continue; }
      if (d === 1) { stepAway(world, e, p.x, p.y); continue; }
      if (d <= 4) { stepToward(world, e, p.x, p.y); continue; }
    } else if (e.kind === 'bat') {
      if (d === 1) { p.hp -= def.dmg; log(world, `The bat swoops. (-${def.dmg} HP)`); continue; }
      if (d <= 4) {
        const dirs = randShuffle(rng, [[1, 0], [-1, 0], [0, 1], [0, -1]]);
        stepToward(world, e, p.x + dirs[0][0], p.y + dirs[0][1]);
        continue;
      }
    }
    // Wander a little when nothing is near.
    if (rng() < 0.25) {
      const dirs = randShuffle(rng, [[1, 0], [-1, 0], [0, 1], [0, -1]]);
      tryStep(world, e, dirs[0][0], dirs[0][1]);
    }
  }
  // Remove the dead.
  world.enemies[p.region] = world.enemies[p.region].filter((e) => e.hp > 0);
  if (world.quest.kind === 'beast' && !world.enemies[8].some((e) => e.kind === 'beast')) {
    if (!world.quest.beastSlain) {
      world.quest.beastSlain = true;
      world.outcome = 'won';
      world.cause = 'The Beast falls. The pass is quiet again — you drove it out.';
    }
  }
}

function tryStep(world, e, dx, dy) {
  const nx = e.x + dx;
  const ny = e.y + dy;
  const t = tileAt(world, world.player.region, nx, ny);
  if (t === TILE.ROCK || t === TILE.TREE || t === TILE.CHASM || t === TILE.FALL || t === TILE.WATER) return false;
  if (enemyAt(world, world.player.region, nx, ny)) return false;
  if (world.player.x === nx && world.player.y === ny) return false;
  e.x = nx;
  e.y = ny;
  return true;
}

function stepToward(world, e, tx, ty) {
  const dx = tx - e.x;
  const dy = ty - e.y;
  const options = [];
  if (Math.abs(dx) >= Math.abs(dy)) options.push([Math.sign(dx), 0], [0, Math.sign(dy)]);
  else options.push([0, Math.sign(dy)], [Math.sign(dx), 0]);
  for (const [sx, sy] of options) {
    if (sx === 0 && sy === 0) continue;
    if (tryStep(world, e, sx, sy)) return;
  }
}

function stepAway(world, e, tx, ty) {
  const dx = e.x - tx;
  const dy = e.y - ty;
  const options = [];
  if (Math.abs(dx) >= Math.abs(dy)) options.push([Math.sign(dx), 0], [0, Math.sign(dy)]);
  else options.push([0, Math.sign(dy)], [Math.sign(dx), 0]);
  for (const [sx, sy] of options) {
    if (sx === 0 && sy === 0) continue;
    if (tryStep(world, e, sx, sy)) return;
  }
}

function endTurn(world) {
  world.turn += 1;
  if (world.storm > 0) world.storm -= 1;
  if (inFog(world)) {
    world.player.hp -= 1;
    log(world, 'The curse fog drinks your strength. (-1 HP)');
  }
  if (world.player.hp <= 0 && !world.outcome) {
    world.outcome = 'dead';
    world.cause = inFog(world) ? 'The curse fog took you.' : 'Your wounds caught up with you.';
  }
  if (!world.outcome) moveEnemies(world);
  if (world.player.hp <= 0 && !world.outcome) {
    world.outcome = 'dead';
    world.cause = 'Slain in the pass.';
  }
  // The beast's killing blow names itself.
  if (world.outcome === 'dead' && world.player.region === 8 && world.enemies[8].some((e) => e.kind === 'beast')) {
    world.cause = 'Slain by the Beast on the Summit.';
  }
}

/** One player action. `action` is { type: 'move', dx, dy } or a command string. */
export function step(world, action) {
  if (world.outcome) return;
  const p = world.player;
  if (typeof action === 'string') {
    if (action === 'rest') {
      if (p.stamina >= PLAYER.maxStamina) {
        log(world, 'Already rested. Stamina is full.');
      } else {
        p.stamina = Math.min(PLAYER.maxStamina, p.stamina + 5);
        log(world, `You catch your breath. (+5 stamina, ${p.stamina}/${PLAYER.maxStamina})`);
      }
      endTurn(world);
      return;
    }
    if (action === 'eat') {
      if (p.herbs <= 0) { log(world, 'No herbs left.'); return; }
      if (p.hp >= PLAYER.maxHp) { log(world, 'Already at full health.'); return; }
      p.herbs -= 1;
      p.hp = Math.min(PLAYER.maxHp, p.hp + 6);
      log(world, `You eat an herb. (+6 HP, now ${p.hp}/${PLAYER.maxHp})`);
      endTurn(world);
      return;
    }
    if (action === 'throw') {
      const near = nearestEnemy(world);
      if (p.stones <= 0) { log(world, 'No throwing stones left.'); return; }
      if (!near || near.dist > 3) { log(world, 'Nothing in throwing range (3 tiles).'); return; }
      p.stones -= 1;
      near.enemy.hp -= PLAYER.throwDmg;
      log(world, `You throw a stone at the ${near.def.name}. (-${PLAYER.throwDmg} HP, it has ${Math.max(0, near.enemy.hp)} left)`);
      if (near.enemy.hp <= 0) log(world, `The ${near.def.name} falls.`);
      endTurn(world);
      return;
    }
    if (action === 'shove') {
      const near = nearestEnemy(world);
      if (!near || !near.adjacent) { log(world, 'Nothing adjacent to shove.'); return; }
      if (p.stamina < PLAYER.shoveCost) { log(world, 'Too tired to shove. (needs 3 stamina)'); return; }
      p.stamina -= PLAYER.shoveCost;
      const dx = Math.sign(near.enemy.x - p.x);
      const dy = Math.sign(near.enemy.y - p.y);
      const moved = tryStep(world, near.enemy, dx, dy) || tryStep(world, near.enemy, -dy, dx);
      log(world, moved ? `You shove the ${near.def.name} back. It stumbles away.` : `You shove, but the ${near.def.name} holds its ground.`);
      endTurn(world);
      return;
    }
    return;
  }
  // Move / bump-attack.
  const { dx, dy } = action;
  p.facing = { x: dx, y: dy };
  const nx = p.x + dx;
  const ny = p.y + dy;
  const foe = enemyAt(world, p.region, nx, ny);
  if (foe) {
    if (p.stamina < 2) { log(world, 'Too tired to attack. Rest (.) first.'); return; }
    p.stamina -= 2;
    const dmg = playerAttack(world);
    foe.hp -= dmg;
    log(world, `You strike the ${ENEMIES[foe.kind].name} with your pick. (-${dmg} HP, it has ${Math.max(0, foe.hp)} left)`);
    if (foe.hp <= 0) log(world, `The ${ENEMIES[foe.kind].name} falls.`);
    endTurn(world);
    return;
  }
  const check = stepCheck(world, p.region, nx, ny);
  if (check === 'gate') {
    const dir = dx === 1 ? 'e' : dx === -1 ? 'w' : dy === 1 ? 's' : 'n';
    const next = neighbour(p.region, dir);
    if (next >= 0) { enterRegion(world, next, dir); endTurn(world); }
    return;
  }
  if (check === 'water') {
    p.hp -= 3;
    log(world, 'You wade the freezing river. (-3 HP — a Rope would keep you dry)');
    p.x = nx;
    p.y = ny;
    pickup(world);
    endTurn(world);
    return;
  }
  if (check !== 'ok') { log(world, check); return; }
  // Ice slides you on without crampons: a real cost of crossing unprepared.
  p.x = nx;
  p.y = ny;
  if (p.stamina < 1) { log(world, 'Exhausted. Rest (.) to recover stamina.'); }
  else p.stamina -= 1;
  if (tileAt(world, p.region, p.x, p.y) === TILE.ICE && !p.gear.has('crampons')) {
    let sx = p.x;
    let sy = p.y;
    while (tileAt(world, p.region, sx + dx, sy + dy) === TILE.ICE) {
      sx += dx;
      sy += dy;
      if (enemyAt(world, p.region, sx, sy)) break;
    }
    if (sx !== p.x || sy !== p.y) {
      p.x = sx;
      p.y = sy;
      log(world, 'You slide across the ice! (Crampons would hold you)');
    }
  }
  pickup(world);
  questTile(world);
  endTurn(world);
}

export function isDark(world) {
  return inDark(world);
}

export function questProgress(world) {
  const q = world.quest;
  if (q.kind === 'relic') return q.relicCarried ? 'Relic in hand — return to the shrine (Region 1).' : 'Find the Sunken Relic.';
  if (q.kind === 'curse') return `Stones touched ${q.stonesTouched}/3 in order.`;
  return q.beastSlain ? 'The Beast is slain.' : 'Slay the Beast on the Summit (Region 9).';
}
