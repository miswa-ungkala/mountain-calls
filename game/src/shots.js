// The screenshot scenes behind ?shot=cover|encounter|return|end. Each one plays
// the real rules forward from a fresh world, steered by a simple autopilot, so
// every frame is what a real game looks like and the same seed always gives
// the same frame. The autopilot is honest about the game: it chases gear, then
// the quest, fights when it should and rests when it must; the end scene's
// pilot is reckless on purpose, so it dies the way a hurried player dies.
import { REGIONS } from './config.js';
import { TILE, nearestEnemy, step } from './world.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function sign(n) {
  return n > 0 ? 1 : n < 0 ? -1 : 0;
}

function passable(world, region, x, y) {
  if (x < 0 || y < 0 || x >= 30 || y >= 16) return false;
  const t = world.regions[region].tiles[y][x];
  if (t === '#' || t === 'T' || t === 'x') return false;
  if (t === '=' && !world.player.gear.has('rope')) return false;
  if (t === '~' && !world.player.gear.has('rope')) return false;
  if (t === 'C' && !world.player.gear.has('charm')) return false;
  // Walk around enemies instead of into them: fights are a choice, not the road.
  if (world.enemies[region].some((e) => e.x === x && e.y === y)) return false;
  return true;
}

/** BFS path (list of {x,y}) inside one region, or null when unreachable. */
export function bfsPath(world, region, sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [];
  const prev = new Map();
  const key = (x, y) => `${x},${y}`;
  const queue = [[sx, sy]];
  prev.set(key(sx, sy), null);
  while (queue.length > 0) {
    const [x, y] = queue.shift();
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      // The destination itself is always enterable (stepping onto it may be
      // an attack); every other tile must be passable.
      if (!(nx === tx && ny === ty) && !passable(world, region, nx, ny)) continue;
      const k = key(nx, ny);
      if (prev.has(k)) continue;
      prev.set(k, [x, y]);
      if (nx === tx && ny === ty) {
        const path = [];
        let cur = [nx, ny];
        while (cur) {
          path.unshift({ x: cur[0], y: cur[1] });
          cur = prev.get(key(cur[0], cur[1]));
        }
        path.shift();
        return path;
      }
      queue.push([nx, ny]);
    }
  }
  return null;
}

function gateToward(cur, targetRegion) {
  // Next region on the 3x3 grid toward the target, and the gate direction.
  const cr = Math.floor(cur / 3);
  const cc = cur % 3;
  const tr = Math.floor(targetRegion / 3);
  const tc = targetRegion % 3;
  if (tr < cr) return { region: cur - 3, dir: 'n', gate: { x: 15, y: 0 } };
  if (tr > cr) return { region: cur + 3, dir: 's', gate: { x: 15, y: 15 } };
  if (tc < cc) return { region: cur - 1, dir: 'w', gate: { x: 0, y: 8 } };
  return { region: cur + 1, dir: 'e', gate: { x: 29, y: 8 } };
}

/** The first gear the route to `to` needs that the player still lacks, with
 *  the region that gear waits in — the pilot detours for it instead of walking
 *  into danger unprepared. */
function neededGearForRoute(world, from, to) {
  const needs = { river: 'rope', chasm: 'rope', ice: 'crampons', dark: 'torch', curse: 'charm' };
  const homes = { rope: 1, crampons: 2, torch: 3, charm: 4 };
  let cur = from;
  while (cur !== to) {
    cur = gateToward(cur, to).region;
    const gear = needs[REGIONS[cur].terrain];
    if (gear && !world.player.gear.has(gear)) return { gear, home: homes[gear] };
  }
  return null;
}

/** The region the quest points at next (before gear detours). */
function questHeading(world) {
  const q = world.quest;
  if (q.kind === 'relic' && q.relicCarried) return 0;
  if (q.kind === 'relic') return q.targetRegion;
  if (q.kind === 'curse') {
    const next = q.stones[q.stonesTouched];
    return next ? next.region : 0;
  }
  return 8; // beast
}

/** Where the pilot wants to go next: gear in this region, then the quest. */
export function chooseTarget(world, mode) {
  const p = world.player;
  const q = world.quest;
  if (mode === 'return') return { region: 0 };
  // Nearest gear or consumable lying in this region.
  const items = world.items[p.region];
  if (items.length > 0) {
    let best = items[0];
    let bestD = Math.abs(best.x - p.x) + Math.abs(best.y - p.y);
    for (const it of items) {
      const d = Math.abs(it.x - p.x) + Math.abs(it.y - p.y);
      if (d < bestD) { bestD = d; best = it; }
    }
    return { region: p.region, x: best.x, y: best.y };
  }
  // A quest object in this region.
  if (q.kind === 'relic' && q.relicAt && q.relicAt.region === p.region && !q.relicCarried) {
    return { region: p.region, x: q.relicAt.x, y: q.relicAt.y };
  }
  if (q.kind === 'relic' && q.relicCarried) return { region: 0, x: 2, y: 2 };
  if (q.kind === 'curse') {
    const next = q.stones[q.stonesTouched];
    if (next && next.region === p.region) return { region: p.region, x: next.x, y: next.y };
  }
  if (q.kind === 'beast') {
    const beast = world.enemies[8].find((e) => e.kind === 'beast');
    if (beast && p.region === 8) return { region: 8, x: beast.x, y: beast.y };
  }
  // Head for the quest, detouring first for any gear the route demands.
  const heading = questHeading(world);
  if (heading !== p.region) {
    const detour = neededGearForRoute(world, p.region, heading);
    if (detour && detour.home !== p.region) return { region: detour.home };
    return { region: heading };
  }
  return { region: 0 };
}

export function pilotAction(world, mode) {
  const p = world.player;
  const near = nearestEnemy(world);
  if (near && near.adjacent) {
    if (mode === 'reckless') {
      if (p.stamina < 2) return 'rest';
      return { type: 'move', dx: sign(near.enemy.x - p.x), dy: sign(near.enemy.y - p.y) };
    }
    if (p.hp <= near.dmg + 4 && p.stamina >= 3) return 'shove';
    if (p.hp <= 8 && p.herbs > 0) return 'eat';
    if (p.stamina < 2) return 'rest';
    // Hurt and out of herbs: give ground instead of trading blows.
    if (p.hp <= 6 && p.herbs === 0) {
      const away = DIRS.map(([dx, dy]) => ({ dx, dy, d: Math.abs(p.x + dx - near.enemy.x) + Math.abs(p.y + dy - near.enemy.y) }))
        .filter((o) => passable(world, p.region, p.x + o.dx, p.y + o.dy) && o.d > near.dist)
        .sort((a, b) => b.d - a.d)[0];
      if (away) return { type: 'move', dx: away.dx, dy: away.dy };
    }
    return { type: 'move', dx: sign(near.enemy.x - p.x), dy: sign(near.enemy.y - p.y) };
  }
  if (mode !== 'reckless' && near && near.enemy.kind === 'imp' && near.dist <= 3 && p.stones > 0) {
    return 'throw';
  }
  if (mode !== 'reckless' && p.stamina < 6 && (!near || near.dist > 2)) return 'rest';
  const target = chooseTarget(world, mode);
  if (target.region === p.region && target.x !== undefined) {
    const path = bfsPath(world, p.region, p.x, p.y, target.x, target.y);
    if (path && path.length > 0) {
      return { type: 'move', dx: sign(path[0].x - p.x), dy: sign(path[0].y - p.y) };
    }
    // Target unreachable (behind a gate we cannot open yet): head for a gate.
    const gate = gateToward(p.region, target.region);
    const gpath = bfsPath(world, p.region, p.x, p.y, gate.gate.x, gate.gate.y);
    if (gpath && gpath.length > 0) {
      return { type: 'move', dx: sign(gpath[0].x - p.x), dy: sign(gpath[0].y - p.y) };
    }
    return 'rest';
  }
  const gate = gateToward(p.region, target.region);
  const gpath = bfsPath(world, p.region, p.x, p.y, gate.gate.x, gate.gate.y);
  if (gpath && gpath.length > 0) {
    return { type: 'move', dx: sign(gpath[0].x - p.x), dy: sign(gpath[0].y - p.y) };
  }
  return 'rest';
}

function runPilot(world, mode, maxTurns, stopWhen) {
  for (let i = 0; i < maxTurns; i += 1) {
    if (world.outcome) break;
    if (stopWhen && stopWhen(world)) break;
    step(world, pilotAction(world, mode));
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * cover: mid-run, deep in the pass, gear in hand, an enemy close by.
 * encounter: an ordinary fight, adjacent, with the choice panel live.
 * return: back through a region the pass has already changed.
 * end: a reckless run, dead on the mountain, outcome shown.
 */
export function stageShot(name, world) {
  const { SCREEN_OVER, SCREEN_PLAY } = { SCREEN_OVER: 'over', SCREEN_PLAY: 'play' };
  if (name === 'encounter') {
    runPilot(world, 'careful', 400, (w) => {
      const near = nearestEnemy(w);
      return near !== null && near.adjacent && w.player.hp >= 10 && w.player.gear.size >= 1;
    });
    return { screen: SCREEN_PLAY };
  }
  if (name === 'return') {
    // Walk out to region 5+, then walk home; stop just after a changed region
    // that reads on camera (never the Dark Hollow without a torch).
    runPilot(world, 'careful', 500, (w) => w.player.region >= 5);
    runPilot(world, 'return', 500, (w) => w.banner !== '' && w.turn - w.bannerTurn <= 2 && w.player.region !== 4);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    runPilot(world, 'reckless', 900, () => false);
    return { screen: world.outcome ? SCREEN_OVER : SCREEN_PLAY };
  }
  // cover: mid-run in a region that reads well on camera (the Chasm Cut or
  // the Ice Field — never the Dark Hollow without a torch), gear in hand, an
  // enemy close enough that the encounter panel is live.
  runPilot(world, 'careful', 280, (w) => {
    const near = nearestEnemy(w);
    return (w.player.region === 5 || w.player.region === 3)
      && w.player.gear.size >= 2 && w.turn >= 50
      && near !== null && near.dist <= 3;
  });
  return { screen: SCREEN_PLAY };
}
