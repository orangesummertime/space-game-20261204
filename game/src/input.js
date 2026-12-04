// Keyboard and mouse input. Held keys give a thrust vector; one-shot presses (launch,
// pause, scan, mute) are queued as bit flags and taken once by the loop, so a press
// between two frames is never lost and never counted twice. A mouse click is a course:
// the skiff's autopilot steers to the clicked point, or to a site when one is clicked.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SCAN = 4;
export const ACTION_MUTE = 8;

const THRUST_KEYS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const SCAN = new Set(['KeyE']);
const MUTE = new Set(['KeyM']);

/**
 * `toField` converts a pointer event's client coordinates to playfield coordinates;
 * the renderer owns that mapping, so main passes it in.
 */
export function createInput(target, toField) {
  const held = new Set();
  let actions = 0;
  let click = null;

  window.addEventListener('keydown', (event) => {
    if (event.code in THRUST_KEYS) held.add(event.code);
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (SCAN.has(event.code)) {
      if (!event.repeat) actions |= ACTION_SCAN;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go of everything.
  window.addEventListener('blur', () => held.clear());
  target.addEventListener('pointerdown', (event) => {
    actions |= ACTION_CONFIRM;
    click = toField(event.clientX, event.clientY);
  });

  return {
    /** The thrust vector, each component -1, 0 or 1, normalised on the diagonal. */
    thrust() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const vector = THRUST_KEYS[code];
        x += vector[0];
        y += vector[1];
      }
      if (x !== 0 && y !== 0) {
        x *= Math.SQRT1_2;
        y *= Math.SQRT1_2;
      }
      return { x, y };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The last click's playfield point, or null; taking it clears it. */
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
  };
}
