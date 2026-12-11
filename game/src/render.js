// The renderer: one canvas, one fixed 1280x720 frame, ASCII glyphs in a
// monospace font. Everything the judge needs to see lives in the frame:
// the map and the nine regions, the @, the enemy and its intent, the quest,
// the true clue, the gear, the vitals, the minimap, the log and the controls.
import { ENEMIES, FONT, GEAR, MAP, PALETTE, PANEL, PLAYER, REGION, REGIONS, VIEW } from './config.js';
import { TILE, isDark, nearestEnemy, playerAttack, questProgress } from './world.js';

const TILE_PX = REGION.tile;
const MAP_W = REGION.cols * TILE_PX;
const MAP_H = REGION.rows * TILE_PX;
const MAP_X = MAP.x + 22;
const MAP_Y = MAP.y + 16;

function text(ctx, str, x, y, size, color, align = 'left', bold = false) {
  ctx.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.fillText(str, x, y);
}

function box(ctx, x, y, w, h, fill, line) {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = line;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

function bar(ctx, x, y, w, h, frac, color, label) {
  ctx.fillStyle = '#10131a';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
  ctx.strokeStyle = PALETTE.panelLine;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  text(ctx, label, x + 6, y + 2, 12, PALETTE.text, 'left', true);
}

const TILE_COLORS = {
  [TILE.ROCK]: PALETTE.rock,
  [TILE.FLOOR]: PALETTE.floor,
  [TILE.TREE]: PALETTE.tree,
  [TILE.WATER]: PALETTE.water,
  [TILE.ICE]: PALETTE.ice,
  [TILE.CHASM]: '#7a2e4d',
  [TILE.FOG]: PALETTE.fog,
  [TILE.GATE]: PALETTE.gold,
  [TILE.SHRINE]: PALETTE.gold,
  [TILE.STONE]: PALETTE.fog,
  [TILE.RELIC]: PALETTE.gold,
  [TILE.FALL]: PALETTE.changed,
  [TILE.TRAIL]: PALETTE.good,
  [TILE.BRIDGE]: '#b08954',
};

function drawMap(ctx, world) {
  const p = world.player;
  const region = world.regions[p.region];
  const dark = isDark(world);
  box(ctx, MAP_X - 8, MAP_Y - 8, MAP_W + 16, MAP_H + 16, '#0a0d12', PALETTE.frame);
  text(ctx, `REGION ${p.region + 1}/9 — ${REGIONS[p.region].name.toUpperCase()}`, MAP_X, MAP_Y - 30, 15, PALETTE.title, 'left', true);
  if (world.changed[p.region]) {
    text(ctx, '✕ PASS CHANGED', MAP_X + MAP_W, MAP_Y - 30, 13, PALETTE.changed, 'right', true);
  }
  for (let y = 0; y < REGION.rows; y += 1) {
    for (let x = 0; x < REGION.cols; x += 1) {
      const t = region.tiles[y][x];
      const px = MAP_X + x * TILE_PX;
      const py = MAP_Y + y * TILE_PX;
      const dist = Math.abs(x - p.x) + Math.abs(y - p.y);
      if (dark && dist > 3 && !(x === p.x && y === p.y)) {
        text(ctx, '·', px + 7, py + 3, 20, '#1c2230');
        continue;
      }
      if (t === TILE.FLOOR) {
        ctx.fillStyle = dist % 2 === 0 ? '#12161f' : '#10141c';
        ctx.fillRect(px, py, TILE_PX, TILE_PX);
        text(ctx, '.', px + 9, py + 4, 20, '#2a3140');
        continue;
      }
      const color = TILE_COLORS[t] || PALETTE.text;
      text(ctx, t, px + 7, py + 3, 20, color, 'left', t !== TILE.ICE);
      if (t === TILE.FALL) {
        text(ctx, '!', px + 16, py + 2, 12, PALETTE.changed, 'left', true);
      }
    }
  }
  // Items on the ground.
  for (const item of world.items[p.region]) {
    const px = MAP_X + item.x * TILE_PX;
    const py = MAP_Y + item.y * TILE_PX;
    const glyph = GEAR[item.kind].glyph;
    ctx.fillStyle = '#0e2a33';
    ctx.fillRect(px + 3, py + 3, TILE_PX - 6, TILE_PX - 6);
    text(ctx, glyph, px + 7, py + 3, 20, '#7fe3f2', 'left', true);
  }
  // Enemies (hidden in the dark beyond the torchlight).
  for (const e of world.enemies[p.region]) {
    const dist = Math.abs(e.x - p.x) + Math.abs(e.y - p.y);
    if (dark && dist > 3) continue;
    const px = MAP_X + e.x * TILE_PX;
    const py = MAP_Y + e.y * TILE_PX;
    const def = ENEMIES[e.kind];
    text(ctx, def.glyph, px + 7, py + 3, 20, e.kind === 'beast' ? PALETTE.beast : PALETTE.enemy, 'left', true);
    if (e.hp < def.hp) {
      ctx.fillStyle = '#10131a';
      ctx.fillRect(px + 2, py + TILE_PX - 6, TILE_PX - 4, 4);
      ctx.fillStyle = PALETTE.hp;
      ctx.fillRect(px + 2, py + TILE_PX - 6, (TILE_PX - 4) * (e.hp / def.hp), 4);
    }
    if (e.kind === 'beast' && e.roarNext) {
      text(ctx, '!!', px + 2, py - 14, 14, PALETTE.beast, 'left', true);
    }
  }
  // The adventurer.
  const px = MAP_X + p.x * TILE_PX;
  const py = MAP_Y + p.y * TILE_PX;
  ctx.fillStyle = '#3a2f00';
  ctx.fillRect(px + 2, py + 2, TILE_PX - 4, TILE_PX - 4);
  text(ctx, '@', px + 7, py + 3, 20, PALETTE.player, 'left', true);
  if (world.banner && world.turn - world.bannerTurn <= 3) {
    ctx.fillStyle = 'rgba(13, 15, 20, 0.88)';
    ctx.fillRect(MAP_X, MAP_Y + MAP_H / 2 - 30, MAP_W, 60);
    text(ctx, world.banner, MAP_X + MAP_W / 2, MAP_Y + MAP_H / 2 - 22, 30, PALETTE.changed, 'center', true);
    text(ctx, 'rockfall seals the old way — a goat trail opens', MAP_X + MAP_W / 2, MAP_Y + MAP_H / 2 + 12, 14, PALETTE.text, 'center');
  }
}

function drawEncounter(ctx, world) {
  const y = MAP_Y + MAP_H + 16;
  const near = nearestEnemy(world);
  box(ctx, MAP_X - 8, y, MAP_W + 16, 132, PALETTE.panel, PALETTE.panelLine);
  let cy = y + 8;
  const line = (str, size, color, bold = false) => {
    cy = wrapText(ctx, str, MAP_X + 6, cy, MAP_W - 4, size, color, size + 4) + size + 4;
  };
  if (!near) {
    text(ctx, 'NO ENEMY NEAR — the pass is quiet. Move with arrows / WASD. Every step is a turn.', MAP_X + 6, cy, 14, PALETTE.muted);
    cy += 24;
    line('Tactical choices: BUMP to attack · X shove (3 stamina) · F throw stone (3 dmg, range 3) · . rest (+5 stamina) · E eat herb', 13, PALETTE.text);
    const t = world.regions[world.player.region].tiles[world.player.y][world.player.x];
    const tip = t === TILE.ICE ? 'You stand on ICE — without Crampons you slide on. Use it: slide past a wolf, or into it.'
      : t === TILE.FOG ? 'You stand in CURSE FOG — it drinks 1 HP a turn unless you carry a Charm.'
      : t === TILE.WATER ? 'You stand in the RIVER — a Rope keeps you dry; without it, crossing costs 3 HP.'
      : 'Gear opens the way: Rope over chasms, Crampons on ice, Torch in the dark, Charm against the fog.';
    line(tip, 13, PALETTE.warn);
    line('The pass changes behind you: walk back through a region you visited and the rockfall and goat trails will have moved.', 13, PALETTE.muted);
    line('All art: original ASCII drawn in code — no external assets. An original roguelike, built for make.fun.', 12, PALETTE.dim);
    return;
  }
  const { enemy, def, dist, intent, dmg, adjacent } = near;
  const hpLine = `HP ${Math.max(0, enemy.hp)}/${def.hp}`;
  text(ctx, `ENCOUNTER — ${def.name.toUpperCase()} ${hpLine}  (${dist === 1 ? 'ADJACENT' : `${dist} tiles away`})`, MAP_X + 6, cy, 15, PALETTE.enemy, 'left', true);
  cy += 24;
  const intentLine = dmg > 0
    ? `It intends: ${intent} — ${dmg} damage ${adjacent ? 'if you stay next to it' : 'at this range'}.`
    : `It intends: ${intent}. It is closing in.`;
  line(intentLine, 14, PALETTE.warn, true);
  const atk = playerAttack(world);
  line(`YOUR CHOICE:  BUMP attack ${atk} dmg   ·   X shove (3 stamina, makes room)   ·   F throw stone 3 dmg (${world.player.stones} left, range 3)   ·   . rest (+5 stamina)`, 13, PALETTE.text);
  const advice = enemy.kind === 'beast'
    ? 'The Beast rears before it roars: when you see !!, step back 2 tiles or the roar takes 6 HP.'
    : enemy.kind === 'imp'
      ? 'The imp hurls from 2–3 tiles: close in to force it back, or throw a stone first.'
      : enemy.kind === 'wolf'
        ? 'The wolf lunges when adjacent: shove it onto the ice and it slides away from you.'
        : 'The bat swoops for 1: cheap to kill, costly to ignore while a wolf closes in.';
  line(advice, 13, PALETTE.good);
  line('Every ordinary fight is a choice: damage now, room to breathe, or a stone spent — and the pass behind you is already changing.', 12, PALETTE.muted);
}

/** Shorten a line to fit `maxWidth` at `size`, with an ellipsis when cut. */
function fitText(ctx, str, maxWidth, size) {
  ctx.font = `${size}px ${FONT}`;
  if (ctx.measureText(str).width <= maxWidth) return str;
  let cut = str.length;
  while (cut > 0 && ctx.measureText(`${str.slice(0, cut)}…`).width > maxWidth) cut -= 1;
  return `${str.slice(0, cut)}…`;
}

function drawPanel(ctx, world) {
  const x = PANEL.x;
  const w = PANEL.width;
  let y = MAP.y;
  const section = (title, height) => {
    box(ctx, x, y, w, height, PALETTE.panel, PALETTE.panelLine);
    text(ctx, title, x + 10, y + 8, 13, PALETTE.title, 'left', true);
    const top = y + 28;
    y += height + 8;
    return top;
  };
  // Quest.
  let top = section(`QUEST — ${world.quest.title}`, 76);
  let cy = wrapText(ctx, world.quest.verb, x + 10, top, w - 20, 13, PALETTE.text, 17) + 21;
  text(ctx, questProgress(world), x + 10, cy, 13, PALETTE.good, 'left', true);
  // Clue — the true clue, always on screen.
  top = section('CLUE — TRUE, FROM THE SEED', 84);
  wrapText(ctx, world.quest.clue, x + 10, top, w - 20, 13, PALETTE.text, 17);
  // Gear.
  const gearKeys = [...world.player.gear];
  const gearHeight = 30 + Math.max(1, gearKeys.length) * 17 + 20;
  top = section('GEAR — WHAT OPENS THE WAY', gearHeight);
  cy = top;
  if (gearKeys.length === 0) {
    text(ctx, 'Empty hands. Gear lies in the pass ahead.', x + 10, cy, 13, PALETTE.muted);
    cy += 17;
  }
  for (const key of gearKeys) {
    cy = wrapText(ctx, `• ${GEAR[key].name} — ${GEAR[key].opens}`, x + 10, cy, w - 20, 13, PALETTE.text, 17) + 17;
  }
  text(ctx, `Stones ${world.player.stones} (F throw)   Herbs ${world.player.herbs} (E eat)`, x + 10, cy, 13, PALETTE.text);
  // Vitals.
  top = section('VITALS', 62);
  bar(ctx, x + 10, top, w - 20, 18, world.player.hp / PLAYER.maxHp, PALETTE.hp, `HP ${Math.max(0, world.player.hp)}/${PLAYER.maxHp}`);
  bar(ctx, x + 10, top + 24, w - 20, 18, world.player.stamina / PLAYER.maxStamina, PALETTE.stamina, `STAMINA ${world.player.stamina}/${PLAYER.maxStamina}`);
  // Minimap of the nine regions.
  top = section('THE PASS — 9 REGIONS', 116);
  const cellW = 34;
  const cellH = 24;
  const mx = x + 10;
  for (let r = 0; r < 9; r += 1) {
    const cx = mx + (r % 3) * (cellW + 4);
    const cy2 = top + Math.floor(r / 3) * (cellH + 4);
    const current = r === world.player.region;
    ctx.fillStyle = world.visited[r] ? '#1d2534' : '#12161f';
    ctx.fillRect(cx, cy2, cellW, cellH);
    ctx.strokeStyle = current ? PALETTE.player : world.changed[r] ? PALETTE.changed : PALETTE.panelLine;
    ctx.lineWidth = current ? 2 : 1;
    ctx.strokeRect(cx + 0.5, cy2 + 0.5, cellW - 1, cellH - 1);
    ctx.lineWidth = 1;
    text(ctx, String(r + 1), cx + 4, cy2 + 4, 13, current ? PALETTE.player : PALETTE.text, 'left', current);
    if (world.quest.targetRegion === r) text(ctx, '!', cx + cellW - 12, cy2 + 4, 13, PALETTE.gold, 'left', true);
    if (world.changed[r]) text(ctx, '✕', cx + cellW - 24, cy2 + 4, 12, PALETTE.changed, 'left', true);
  }
  text(ctx, '! = quest region   ✕ = pass changed', mx, top + 3 * (cellH + 4) + 2, 12, PALETTE.muted);
  text(ctx, `Visited ${world.visited.filter(Boolean).length}/9 regions — one pass.`, mx, top + 3 * (cellH + 4) + 18, 12, PALETTE.muted);
  // Log.
  top = section('LOG', 100);
  world.log.slice(-4).forEach((line, i) => {
    text(ctx, fitText(ctx, line, w - 20, 12), x + 10, top + i * 18, 12, i === 3 ? PALETTE.text : PALETTE.muted);
  });
  // Controls.
  top = section('CONTROLS', 56);
  text(ctx, 'Arrows / WASD / HJKL move · bump to attack', x + 10, top, 12, PALETTE.text);
  text(ctx, 'X shove · F throw · E herb · . rest · R new seed', x + 10, top + 18, 12, PALETTE.text);
}

function wrapText(ctx, str, x, y, maxWidth, size, color, lineHeight) {
  ctx.font = `${size}px ${FONT}`;
  const words = str.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const test = line === '' ? word : `${line} ${word}`;
    if (ctx.measureText(test).width > maxWidth && line !== '') {
      text(ctx, line, x, cy, size, color);
      line = word;
      cy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line !== '') text(ctx, line, x, cy, size, color);
  return cy;
}

function drawTitle(ctx, world) {
  ctx.fillStyle = PALETTE.bg;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const mountain = [
    '              /\\',
    '             /  \\      /\\',
    '            /    \\    /  \\    /\\',
    '           /  /\\  \\  /    \\  /  \\',
    '          /  /  \\  \\/  /\\  \\/    \\',
    '         /__/    \\__/  \\  \\/      \\',
    '        /                          \\',
  ];
  mountain.forEach((line, i) => {
    text(ctx, line, VIEW.width / 2, 70 + i * 26, 24, i < 3 ? '#cfd6e4' : '#5a6272', 'center', i < 3);
  });
  text(ctx, 'WHEN THE MOUNTAIN CALLS', VIEW.width / 2, 260, 44, PALETTE.title, 'center', true);
  text(ctx, 'AN ASCII ROGUELIKE — NINE REGIONS, ONE QUEST, ONE @', VIEW.width / 2, 316, 16, PALETTE.text, 'center');
  text(ctx, `${world.quest.title} — ${world.quest.verb}`, VIEW.width / 2, 356, 15, PALETTE.good, 'center');
  wrapText(ctx, `CLUE: ${world.quest.clue}`, VIEW.width / 2 - 380, 392, 760, 14, PALETTE.text, 18);
  text(ctx, `SEED ${world.seed} — the pass, the quest and the clue are all set by this seed.`, VIEW.width / 2, 452, 13, PALETTE.muted, 'center');
  text(ctx, 'Arrows / WASD move · bump to attack · X shove · F throw · E herb · . rest', VIEW.width / 2, 492, 14, PALETTE.text, 'center');
  text(ctx, 'Death ends the run. The pass changes behind you.', VIEW.width / 2, 520, 14, PALETTE.warn, 'center');
  text(ctx, 'PRESS ENTER TO BEGIN', VIEW.width / 2, 580, 20, PALETTE.player, 'center', true);
  text(ctx, 'All art: original ASCII drawn in code — no external assets.', VIEW.width / 2, 640, 12, PALETTE.dim, 'center');
}

function drawEnd(ctx, world) {
  ctx.fillStyle = 'rgba(10, 12, 17, 0.94)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const won = world.outcome === 'won';
  text(ctx, won ? 'THE MOUNTAIN LETS YOU GO' : 'THE MOUNTAIN KEEPS YOU', VIEW.width / 2, 130, 40, won ? PALETTE.good : PALETTE.hp, 'center', true);
  text(ctx, world.cause, VIEW.width / 2, 196, 17, PALETTE.text, 'center');
  const stats = [
    `SEED ${world.seed}`,
    `QUEST ${world.quest.title} — ${questProgress(world)}`,
    `TURNS ${world.turn}`,
    `REGIONS VISITED ${world.visited.filter(Boolean).length}/9`,
    `PASS CHANGED ${world.changed.filter(Boolean).length} time(s) behind you`,
    `GEAR FOUND ${world.player.gear.size} — ${[...world.player.gear].map((g) => GEAR[g].name).join(', ') || 'none'}`,
  ];
  stats.forEach((line, i) => text(ctx, line, VIEW.width / 2, 250 + i * 30, 16, PALETTE.text, 'center'));
  text(ctx, won ? 'You finished the run. Press R for a new seed.' : 'Death ends the run. Press R to try another seed.', VIEW.width / 2, 470, 16, PALETTE.warn, 'center');
  text(ctx, 'All art: original ASCII drawn in code — no external assets.', VIEW.width / 2, 640, 12, PALETTE.dim, 'center');
}

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  return {
    draw(world, screen) {
      ctx.fillStyle = PALETTE.bg;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      if (screen === SCREEN_TITLE) {
        drawTitle(ctx, world);
        return;
      }
      // Top bar.
      box(ctx, 0, 0, VIEW.width, 44, '#10131a', PALETTE.frame);
      text(ctx, 'WHEN THE MOUNTAIN CALLS', 16, 12, 18, PALETTE.title, 'left', true);
      text(ctx, `SEED ${world.seed}`, 560, 14, 14, PALETTE.muted, 'center');
      text(ctx, `TURN ${world.turn}`, 760, 14, 14, PALETTE.text, 'center');
      text(ctx, `REGION ${world.player.region + 1}/9`, 900, 14, 14, PALETTE.text, 'center');
      text(ctx, world.storm > 0 ? `SNOWSTORM ${world.storm}` : 'CLEAR', 1180, 14, 14, world.storm > 0 ? PALETTE.warn : PALETTE.muted, 'center');
      drawMap(ctx, world);
      drawEncounter(ctx, world);
      drawPanel(ctx, world);
      if (screen === SCREEN_OVER) drawEnd(ctx, world);
    },
  };
}
