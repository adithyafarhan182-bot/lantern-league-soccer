// Lantern League — keyboard and mouse input.
// One job: turn hands into intentions. main.js decides what they mean.

import { VIEW_W, VIEW_H } from './match-state.js';

export function createInput(canvas, handlers) {
  const input = {
    keys: new Set(),
    mouse: { x: VIEW_W * 0.78, y: VIEW_H / 2, downLeft: false, downRight: false },
    usedMouse: false,
  };

  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (VIEW_W / rect.width),
      y: (event.clientY - rect.top) * (VIEW_H / rect.height),
    };
  }

  canvas.addEventListener('mousemove', (event) => {
    const pos = toCanvas(event);
    input.mouse.x = pos.x;
    input.mouse.y = pos.y;
    input.usedMouse = true;
  });

  canvas.addEventListener('mousedown', (event) => {
    event.preventDefault();
    const pos = toCanvas(event);
    input.mouse.x = pos.x;
    input.mouse.y = pos.y;
    input.usedMouse = true;
    handlers.onFirstGesture();
    if (event.button === 0) { input.mouse.downLeft = true; handlers.onPass(); }
    if (event.button === 2) { input.mouse.downRight = true; handlers.onChargeStart(); }
  });

  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) input.mouse.downLeft = false;
    if (event.button === 2 && input.mouse.downRight) {
      input.mouse.downRight = false;
      handlers.onChargeRelease();
    }
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  // Touch: drag aims, a quick tap passes, a long press charges a shot.
  let touchStart = 0;
  canvas.addEventListener('touchstart', (event) => {
    event.preventDefault();
    handlers.onFirstGesture();
    const pos = toCanvas(event.touches[0]);
    input.mouse.x = pos.x; input.mouse.y = pos.y; input.usedMouse = true;
    touchStart = performance.now();
    handlers.onChargeStart();
  }, { passive: false });
  canvas.addEventListener('touchmove', (event) => {
    event.preventDefault();
    const pos = toCanvas(event.touches[0]);
    input.mouse.x = pos.x; input.mouse.y = pos.y;
  }, { passive: false });
  canvas.addEventListener('touchend', (event) => {
    event.preventDefault();
    if (performance.now() - touchStart < 220) {
      handlers.onChargeCancel();
      handlers.onPass();
    } else {
      handlers.onChargeRelease();
    }
  }, { passive: false });

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
    if (event.repeat) return;
    input.keys.add(key);
    handlers.onFirstGesture();
    if (key === 'j') handlers.onPass();
    else if (key === 'k') handlers.onChargeStart();
    else if (key === 'l' || key === ' ') handlers.onThroughOrPress();
    else if (key === 'q' || key === 'e') handlers.onSwitchPlayer();
    else if (key === 'p') handlers.onPause();
    else if (key === 'r') handlers.onRestart();
    else if (key === 'm') handlers.onMute();
    else if (key === '1' || key === '2' || key === '3') handlers.onDifficulty(Number(key));
    else if (key === 'enter') handlers.onConfirm();
  });

  window.addEventListener('keyup', (event) => {
    const key = event.key.toLowerCase();
    input.keys.delete(key);
    if (key === 'k') handlers.onChargeRelease();
  });

  window.addEventListener('blur', () => input.keys.clear());
  return input;
}

// Movement vector from WASD / arrows, normalised; {x:0,y:0} when idle.
export function readMoveVector(input) {
  const k = input.keys;
  let x = 0, y = 0;
  if (k.has('a') || k.has('arrowleft')) x -= 1;
  if (k.has('d') || k.has('arrowright')) x += 1;
  if (k.has('w') || k.has('arrowup')) y -= 1;
  if (k.has('s') || k.has('arrowdown')) y += 1;
  const len = Math.hypot(x, y);
  return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
}

export function isSprinting(input) {
  return input.keys.has('shift');
}

export const CONTROLS_LINE =
  'WASD move · Shift sprint · Mouse aim · Click/J pass · Hold Right-click/K shoot · L/Space through-ball or press · Q switch · 1/2/3 level · P pause · R restart · M mute';
