// Boot and the one loop: input is read per keypress, and every keypress is one
// turn — the world only advances when the player acts. The game moves between
// three screens: title, play and game over.
//
// ?seed=N fixes the pass, the quest and the clue. ?shot=cover|encounter|return|end
// (with &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { createWorld, resetWorld, step } from './world.js';
import { createRenderer, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { ACTION_CONFIRM, createInput } from './input.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) && seedParam >= 0 ? seedParam : 7;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);

function announce(message) {
  status.textContent = message;
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  announce(`When the Mountain Calls. ${world.quest.title}. Press Enter to begin.`);

  function startGame() {
    screen = SCREEN_PLAY;
    announce(`Playing. Region 1 of 9, ${world.quest.title}.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    announce(world.outcome === 'won' ? `You won. ${world.cause}` : `You died. ${world.cause}`);
  }

  createInput((action) => {
    if (action === ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE) startGame();
      return;
    }
    if (action === 'reseed') {
      const next = createWorld((world.seed + 1) % 100000);
      resetWorld(next);
      for (const key of Object.keys(next)) world[key] = next[key];
      screen = SCREEN_TITLE;
      announce(`New seed ${world.seed}. ${world.quest.title}. Press Enter to begin.`);
      renderer.draw(world, screen);
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const before = world.turn;
    if (typeof action === 'string') step(world, action);
    else step(world, action);
    if (world.outcome) {
      endGame();
    } else if (world.turn !== before) {
      const last = world.log[world.log.length - 1];
      if (last) announce(last);
    }
    renderer.draw(world, screen);
  });

  renderer.draw(world, screen);
}

if (shot) runShot(shot);
else runGame();
