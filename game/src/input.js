// Keyboard and mouse driving. Hold the mouse to accelerate and steer
// toward the pointer; a quick click (or E) fires the held item.

import { clamp, wrapAngle } from './track.js';

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    pressed: new Set(),
    mouse: { x: 640, y: 300, down: false, downAt: 0, quickClick: false },
    anyGesture: false,
  };
  const handled = new Set([
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
  ]);
  window.addEventListener('keydown', (event) => {
    if (handled.has(event.code)) event.preventDefault();
    if (!event.repeat) input.pressed.add(event.code);
    input.keys.add(event.code);
    input.anyGesture = true;
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.code);
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
    input.mouse.down = false;
  });
  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  }
  canvas.addEventListener('pointermove', (event) => {
    const pos = toCanvas(event);
    input.mouse.x = pos.x;
    input.mouse.y = pos.y;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const pos = toCanvas(event);
    input.mouse.x = pos.x;
    input.mouse.y = pos.y;
    input.mouse.down = true;
    input.mouse.downAt = performance.now();
    input.anyGesture = true;
    if (event.button === 2) input.mouse.quickClick = true;
  });
  canvas.addEventListener('pointerup', () => {
    if (input.mouse.down && performance.now() - input.mouse.downAt < 210) {
      input.mouse.quickClick = true;
    }
    input.mouse.down = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  return input;
}

export function consumePress(input, code) {
  if (input.pressed.has(code)) {
    input.pressed.delete(code);
    return true;
  }
  return false;
}

export function clearPresses(input) {
  input.pressed.clear();
  input.mouse.quickClick = false;
}

// camera maps world to screen; playerScreen is where the kart sits.
export function playerControl(input, kart, camera) {
  const keys = input.keys;
  let throttle = 0;
  let steer = 0;
  if (keys.has('ArrowUp') || keys.has('KeyW')) throttle += 1;
  if (keys.has('ArrowDown') || keys.has('KeyS')) throttle -= 1;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) steer -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) steer += 1;

  if (input.mouse.down) {
    throttle = 1;
    const kartScreenX = 640 + (kart.x - camera.x) * camera.zoom;
    const kartScreenY = 360 + (kart.y - camera.y) * camera.zoom;
    const pointerAngle = Math.atan2(
      input.mouse.y - kartScreenY,
      input.mouse.x - kartScreenX,
    );
    const diff = wrapAngle(pointerAngle - kart.angle);
    steer = clamp(diff / 0.55, -1, 1);
    // Pointer behind the kart means ease off rather than pirouette.
    if (Math.abs(diff) > 2.4) throttle = 0.25;
  }

  const drift = keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Space');
  const useItem = consumePress(input, 'KeyE')
    || consumePress(input, 'ControlLeft')
    || consumePress(input, 'ControlRight')
    || input.mouse.quickClick;
  input.mouse.quickClick = false;
  return { throttle, steer, drift, useItem };
}
