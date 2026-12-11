// Keyboard input: one keypress is one turn. Arrow keys, WASD and HJKL all
// move; bump an enemy to attack it. Other keys are the tactical verbs.
export const ACTION_CONFIRM = 'confirm';

const MOVES = {
  ArrowUp: { dx: 0, dy: -1 }, KeyW: { dx: 0, dy: -1 }, KeyK: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 }, KeyS: { dx: 0, dy: 1 }, KeyJ: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 }, KeyA: { dx: -1, dy: 0 }, KeyH: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 }, KeyD: { dx: 1, dy: 0 }, KeyL: { dx: 1, dy: 0 },
};

const COMMANDS = {
  KeyX: 'shove',
  KeyF: 'throw',
  KeyE: 'eat',
  Period: 'rest',
};

export function createInput(onAction) {
  function onKey(event) {
    if (event.repeat) return;
    if (event.code === 'Enter' || event.code === 'NumpadEnter') {
      onAction(ACTION_CONFIRM);
      event.preventDefault();
      return;
    }
    if (event.code === 'KeyR') {
      onAction('reseed');
      event.preventDefault();
      return;
    }
    const move = MOVES[event.code];
    if (move) {
      onAction({ type: 'move', dx: move.dx, dy: move.dy });
      event.preventDefault();
      return;
    }
    const command = COMMANDS[event.code];
    if (command) {
      onAction(command);
      event.preventDefault();
    }
  }
  window.addEventListener('keydown', onKey);
  return { destroy() { window.removeEventListener('keydown', onKey); } };
}
