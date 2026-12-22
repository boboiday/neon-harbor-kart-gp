// Harbor-flavoured items with position-weighted rolls: leaders draw
// defensive tools, the back of the pack draws the comeback weapons.

import { applyHit, grantBoost } from './karts.js';
import { clamp } from './track.js';

export const ITEM_DEFS = {
  soda: { name: 'Rocket Soda', color: '#ff5a5f', blurb: 'Fizzy boost' },
  peel: { name: 'Mango Peel', color: '#ffc53d', blurb: 'Drop a slick' },
  rocket: { name: 'Seagull Rocket', color: '#4dc9ff', blurb: 'Homes in ahead' },
  shield: { name: 'Bubble Shield', color: '#7ef0d4', blurb: 'Blocks one hit' },
  magnet: { name: 'Harbor Magnet', color: '#ff7ad9', blurb: 'Slingshot tow' },
};

// Weights per place bracket, ordered soda / peel / rocket / shield / magnet.
const ROLL_TABLE = [
  [26, 34, 2, 34, 4],    // 1st: protect the lead, no free wins
  [30, 26, 12, 24, 8],   // 2nd-3rd
  [28, 18, 24, 14, 16],  // 4th-5th
  [26, 10, 32, 8, 24],   // 6th-8th: real comeback tools
];
const ROLL_ORDER = ['soda', 'peel', 'rocket', 'shield', 'magnet'];

export function rollItem(place, rng) {
  const bracket = place <= 1 ? 0 : place <= 3 ? 1 : place <= 5 ? 2 : 3;
  const weights = ROLL_TABLE[bracket];
  const total = weights.reduce((sum, w) => sum + w, 0);
  let pick = rng() * total;
  for (let i = 0; i < ROLL_ORDER.length; i++) {
    pick -= weights[i];
    if (pick <= 0) return ROLL_ORDER[i];
  }
  return 'soda';
}

export function createItemState(track) {
  return {
    boxes: track.itemBoxRows.map((spot, i) => ({
      x: spot.x, y: spot.y, idx: spot.idx,
      active: true, respawnTimer: 0, phase: i * 0.9,
    })),
    peels: [],
    rockets: [],
  };
}

function nearestKartAhead(kart, karts, maxGap) {
  let best = null;
  let bestGap = Infinity;
  for (const other of karts) {
    if (other === kart || other.finished) continue;
    const gap = other.totalProgress - kart.totalProgress;
    if (gap > 2 && gap < bestGap && gap < maxGap) {
      bestGap = gap;
      best = other;
    }
  }
  return best;
}

export function useItem(state, kart, ctx) {
  if (!kart.item || kart.spinTimer > 0) return false;
  const item = kart.item;
  kart.item = null;
  const fx = Math.cos(kart.angle);
  const fy = Math.sin(kart.angle);
  if (item === 'soda') {
    grantBoost(kart, 1.55);
    ctx.events.push({ type: 'boost', kart });
  } else if (item === 'peel') {
    state.peels.push({
      x: kart.x - fx * 44, y: kart.y - fy * 44,
      ownerId: kart.id, age: 0, spin: ctx.rng() * 6.28,
    });
    ctx.events.push({ type: 'dropPeel', kart });
  } else if (item === 'rocket') {
    const target = nearestKartAhead(kart, ctx.karts, 260);
    state.rockets.push({
      x: kart.x + fx * 40, y: kart.y + fy * 40,
      vx: fx * 540, vy: fy * 540,
      angle: kart.angle, ownerId: kart.id,
      targetId: target ? target.id : -1, age: 0,
    });
    ctx.events.push({ type: 'launchRocket', kart });
  } else if (item === 'shield') {
    kart.shieldTimer = 13;
    ctx.events.push({ type: 'shieldUp', kart });
  } else if (item === 'magnet') {
    kart.magnetTimer = 2.5;
    ctx.events.push({ type: 'magnetOn', kart });
  }
  return true;
}

export function stepItemBoxes(state, karts, dt, ctx) {
  for (const box of state.boxes) {
    if (!box.active) {
      box.respawnTimer -= dt;
      if (box.respawnTimer <= 0) box.active = true;
      continue;
    }
    for (const kart of karts) {
      if (kart.item || kart.finished || kart.spinTimer > 0) continue;
      if (Math.hypot(kart.x - box.x, kart.y - box.y) < 44) {
        box.active = false;
        box.respawnTimer = 5.5;
        kart.item = rollItem(kart.place, ctx.rng);
        kart.ai.itemDelay = 0.9 + ctx.rng() * 2.6;
        ctx.events.push({ type: 'pickup', kart, item: kart.item, x: box.x, y: box.y });
        break;
      }
    }
  }
}

export function stepProjectiles(state, karts, dt, ctx) {
  // Mango peels wait armed on the asphalt; the dropper is safe briefly.
  state.peels = state.peels.filter((peel) => {
    peel.age += dt;
    if (peel.age > 28) return false;
    if (peel.age < 0.75) return true;
    for (const kart of karts) {
      if (kart.id === peel.ownerId && peel.age < 2.4) continue;
      if (Math.hypot(kart.x - peel.x, kart.y - peel.y) < 37) {
        if (applyHit(kart, ctx.events)) {
          ctx.events.push({ type: 'peelHit', kart, x: peel.x, y: peel.y });
          return false;
        }
      }
    }
    return true;
  });

  // The seagull steers itself at its target and spins it exactly once.
  state.rockets = state.rockets.filter((rocket) => {
    rocket.age += dt;
    if (rocket.age > 6.5) return false;
    const target = karts.find((k) => k.id === rocket.targetId && !k.finished);
    if (target) {
      const want = Math.atan2(target.y - rocket.y, target.x - rocket.x);
      let diff = want - rocket.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      rocket.angle += clamp(diff, -3.4 * dt, 3.4 * dt);
    }
    const speed = 565;
    rocket.vx = Math.cos(rocket.angle) * speed;
    rocket.vy = Math.sin(rocket.angle) * speed;
    rocket.x += rocket.vx * dt;
    rocket.y += rocket.vy * dt;
    if (ctx.particles.length < 900 && ctx.fxRng() < 0.8) {
      ctx.particles.push({
        type: 'smoke', x: rocket.x, y: rocket.y,
        vx: -rocket.vx * 0.1, vy: -rocket.vy * 0.1,
        life: 0, maxLife: 0.4, size: 7,
        color: 'rgba(255,255,255,0.6)', rot: 0, vr: 0, grav: 0,
      });
    }
    if (rocket.age > 0.3) {
      for (const kart of karts) {
        if (kart.id === rocket.ownerId) continue;
        if (Math.hypot(kart.x - rocket.x, kart.y - rocket.y) < 41) {
          applyHit(kart, ctx.events);
          ctx.events.push({ type: 'rocketHit', kart, x: rocket.x, y: rocket.y });
          return false;
        }
      }
    }
    return true;
  });

  // Harbor Magnet: a tow line to the kart ahead, strongest when close.
  for (const kart of karts) {
    if (kart.magnetTimer <= 0 || kart.spinTimer > 0) continue;
    const target = nearestKartAhead(kart, karts, 150);
    if (!target) continue;
    const dx = target.x - kart.x;
    const dy = target.y - kart.y;
    const dist = Math.hypot(dx, dy) || 1;
    const pull = 330 * clamp(1.25 - dist / 620, 0.35, 1.1);
    kart.vx += (dx / dist) * pull * dt;
    kart.vy += (dy / dist) * pull * dt;
    if (ctx.particles.length < 900 && ctx.fxRng() < 0.32) {
      ctx.particles.push({
        type: 'ring',
        x: kart.x + dx * ctx.fxRng() * 0.7,
        y: kart.y + dy * ctx.fxRng() * 0.7,
        vx: 0, vy: 0, life: 0, maxLife: 0.45,
        size: 7 + ctx.fxRng() * 7, color: '#ff7ad9',
        rot: 0, vr: 0, grav: 0,
      });
    }
  }
}
