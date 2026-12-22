// Kart bodies and the arcade driving model: throttle, steering, drift
// charge tiers, boost, spins and soft kart-to-kart contact.

import { clamp, surfaceAt, wrapAngle } from './track.js';

export const DRIVERS = [
  { name: 'YOU', color: '#12c2b8', dark: '#0a7d78', helmet: '#ffd23e', skill: 0.9, aggression: 0.6, lane: 0 },
  { name: 'Marina', color: '#ff5a5f', dark: '#b92f3a', helmet: '#ffffff', skill: 0.94, aggression: 0.72, lane: -34 },
  { name: 'Pico', color: '#ffc53d', dark: '#c78d12', helmet: '#2456d6', skill: 0.82, aggression: 0.45, lane: 30 },
  { name: 'Sana', color: '#ff7ad9', dark: '#c2439f', helmet: '#7a2fd0', skill: 0.88, aggression: 0.58, lane: -18 },
  { name: 'Bimo', color: '#4ecb5d', dark: '#2c8a3a', helmet: '#ff8a3d', skill: 0.78, aggression: 0.66, lane: 42 },
  { name: 'Luna', color: '#8b6cff', dark: '#5b3fd1', helmet: '#b8f1ff', skill: 0.91, aggression: 0.5, lane: -44 },
  { name: 'Raka', color: '#ff8a3d', dark: '#c45d14', helmet: '#1d7a4f', skill: 0.85, aggression: 0.8, lane: 16 },
  { name: 'Dita', color: '#3d8bff', dark: '#1d55b8', helmet: '#ffe45e', skill: 0.8, aggression: 0.4, lane: -8 },
];

export function createKart(driverIndex, isPlayer) {
  const driver = DRIVERS[driverIndex];
  return {
    id: driverIndex,
    driver,
    isPlayer,
    x: 0, y: 0, vx: 0, vy: 0, angle: 0,
    steerVis: 0,
    surface: 'asphalt',
    sampleIdx: 0,
    totalProgress: 0,
    lap: 1,
    lapStartTime: 0,
    lastLapTime: 0,
    bestLapTime: 0,
    place: driverIndex + 1,
    finished: false,
    finishTime: 0,
    item: null,
    shieldTimer: 0,
    boostTimer: 0,
    magnetTimer: 0,
    spinTimer: 0,
    spinDir: 1,
    invulnTimer: 0,
    driftActive: false,
    driftDir: 0,
    driftCharge: 0,
    driftTier: 0,
    visualDrift: 0,
    speedFactor: 1,
    baseTopSpeed: isPlayer ? 430 : 398 + driver.skill * 38,
    ai: {
      itemDelay: 0,
      lanePhase: driverIndex * 1.37,
      wantsPier: false,
      pierLap: 0,
      stuckTimer: 0,
    },
  };
}

export function forwardSpeed(kart) {
  return kart.vx * Math.cos(kart.angle) + kart.vy * Math.sin(kart.angle);
}

export function grantBoost(kart, seconds) {
  kart.boostTimer = Math.max(kart.boostTimer, seconds);
}

// One clean spin per hit: a shield eats it, brief invulnerability stops
// a second item chaining straight into another spin.
export function applyHit(kart, events) {
  if (kart.finished || kart.invulnTimer > 0 || kart.spinTimer > 0) return false;
  if (kart.shieldTimer > 0) {
    kart.shieldTimer = 0;
    kart.invulnTimer = 1.2;
    events.push({ type: 'shieldBlock', kart });
    return true;
  }
  kart.spinTimer = 1.05;
  kart.spinDir = kart.id % 2 === 0 ? 1 : -1;
  kart.invulnTimer = 2.2;
  kart.driftActive = false;
  kart.driftCharge = 0;
  kart.driftTier = 0;
  kart.boostTimer = 0;
  kart.vx *= 0.28;
  kart.vy *= 0.28;
  events.push({ type: 'hit', kart });
  return true;
}

function spawnParticle(env, particle) {
  if (env.particles.length < 900) env.particles.push(particle);
}

function driftSmoke(env, kart, tier) {
  const backX = kart.x - Math.cos(kart.angle) * 26;
  const backY = kart.y - Math.sin(kart.angle) * 26;
  const sideX = -Math.sin(kart.angle) * 16;
  const sideY = Math.cos(kart.angle) * 16;
  for (const sign of [-1, 1]) {
    spawnParticle(env, {
      type: 'smoke',
      x: backX + sideX * sign, y: backY + sideY * sign,
      vx: -kart.vx * 0.12 + (env.rng() - 0.5) * 40,
      vy: -kart.vy * 0.12 + (env.rng() - 0.5) * 40,
      life: 0, maxLife: 0.55 + env.rng() * 0.3,
      size: 9 + env.rng() * 8, color: 'rgba(235,238,245,0.55)',
      rot: env.rng() * 6.28, vr: 0, grav: 0,
    });
    if (tier > 0) {
      spawnParticle(env, {
        type: 'spark',
        x: backX + sideX * sign, y: backY + sideY * sign,
        vx: -Math.cos(kart.angle) * 130 + (env.rng() - 0.5) * 160,
        vy: -Math.sin(kart.angle) * 130 + (env.rng() - 0.5) * 160,
        life: 0, maxLife: 0.32,
        size: tier === 2 ? 5 : 4,
        color: tier === 2 ? '#ff9a2e' : '#4dc9ff',
        rot: 0, vr: 0, grav: 0,
      });
    }
  }
}

function boostFlames(env, kart) {
  for (let i = 0; i < 2; i++) {
    const spread = (env.rng() - 0.5) * 0.5;
    const dir = kart.angle + Math.PI + spread;
    spawnParticle(env, {
      type: 'flame',
      x: kart.x - Math.cos(kart.angle) * 30,
      y: kart.y - Math.sin(kart.angle) * 30,
      vx: Math.cos(dir) * (230 + env.rng() * 130) + kart.vx * 0.35,
      vy: Math.sin(dir) * (230 + env.rng() * 130) + kart.vy * 0.35,
      life: 0, maxLife: 0.3 + env.rng() * 0.14,
      size: 13 + env.rng() * 9,
      color: env.rng() < 0.5 ? '#ffb03a' : '#4dc9ff',
      rot: dir, vr: 0, grav: 0,
    });
  }
}

function surfaceSpray(env, kart) {
  const speed = Math.hypot(kart.vx, kart.vy);
  if (speed < 130 || env.rng() > 0.55) return;
  const wet = kart.surface === 'water';
  spawnParticle(env, {
    type: wet ? 'splash' : 'dust',
    x: kart.x - Math.cos(kart.angle) * 24 + (env.rng() - 0.5) * 30,
    y: kart.y - Math.sin(kart.angle) * 24 + (env.rng() - 0.5) * 30,
    vx: -kart.vx * 0.25 + (env.rng() - 0.5) * 90,
    vy: -kart.vy * 0.25 + (env.rng() - 0.5) * 90,
    life: 0, maxLife: 0.5,
    size: 7 + env.rng() * 7,
    color: wet ? 'rgba(150,225,255,0.8)' : 'rgba(226,196,140,0.65)',
    rot: 0, vr: 0, grav: 0,
  });
}

// control: { throttle -1..1, steer -1..1, drift bool }
export function stepKart(kart, control, dt, env) {
  const ground = surfaceAt(env.track, kart.x, kart.y, kart.sampleIdx);
  kart.surface = ground.kind;

  kart.boostTimer = Math.max(0, kart.boostTimer - dt);
  kart.shieldTimer = Math.max(0, kart.shieldTimer - dt);
  kart.magnetTimer = Math.max(0, kart.magnetTimer - dt);
  kart.invulnTimer = Math.max(0, kart.invulnTimer - dt);

  if (kart.spinTimer > 0) {
    kart.spinTimer -= dt;
    kart.angle += kart.spinDir * 9.5 * dt;
    const decay = Math.exp(-2.4 * dt);
    kart.vx *= decay;
    kart.vy *= decay;
    kart.x += kart.vx * dt;
    kart.y += kart.vy * dt;
    if (env.rng() < 0.5) {
      spawnParticle(env, {
        type: 'star',
        x: kart.x + (env.rng() - 0.5) * 44,
        y: kart.y - 26 + (env.rng() - 0.5) * 14,
        vx: (env.rng() - 0.5) * 60, vy: -30 - env.rng() * 40,
        life: 0, maxLife: 0.55, size: 6 + env.rng() * 4,
        color: '#ffe45e', rot: env.rng() * 6.28, vr: 5, grav: 0,
      });
    }
    return;
  }

  const fx = Math.cos(kart.angle);
  const fy = Math.sin(kart.angle);
  let vf = kart.vx * fx + kart.vy * fy;
  const offRoad = kart.surface === 'offroad' || kart.surface === 'water';

  // Drift starts only with intent: button held, wheel turned, real speed.
  const wantsDrift = control.drift && Math.abs(control.steer) > 0.22 && vf > 205 && !offRoad;
  if (wantsDrift && !kart.driftActive) {
    kart.driftActive = true;
    kart.driftDir = Math.sign(control.steer);
    kart.driftCharge = 0;
    kart.driftTier = 0;
  }
  if (kart.driftActive) {
    if (!control.drift || vf < 120) {
      // Releasing the button pays the charge out as a mini-turbo.
      if (kart.driftTier > 0) {
        grantBoost(kart, kart.driftTier === 2 ? 1.0 : 0.55);
        env.events.push({ type: 'driftBoost', kart, tier: kart.driftTier });
      }
      kart.driftActive = false;
      kart.driftCharge = 0;
      kart.driftTier = 0;
    } else {
      kart.driftCharge += dt * (Math.abs(control.steer) > 0.6 ? 1.3 : 1);
      kart.driftTier = kart.driftCharge > 1.15 ? 2 : kart.driftCharge > 0.5 ? 1 : 0;
      driftSmoke(env, kart, kart.driftTier);
    }
  }
  if (kart.visualDrift !== 0 && Math.abs(vf) > 240 && env.rng() < 0.42) {
    driftSmoke(env, kart, 1);
  }

  // Steering authority grows with speed, then eases off flat-out.
  kart.steerVis += (clamp(control.steer, -1, 1) - kart.steerVis) * Math.min(1, dt * 10);
  const speedFactor = clamp(Math.abs(vf) / 210, 0, 1)
    * (1 - clamp((Math.abs(vf) - 390) / 620, 0, 0.32));
  let turnRate = 2.5 * speedFactor * Math.sign(vf || 1);
  if (kart.driftActive) turnRate += kart.driftDir * 1.05 * clamp(Math.abs(vf) / 300, 0, 1);
  kart.angle = wrapAngle(kart.angle + kart.steerVis * turnRate * dt
    + (kart.driftActive ? kart.driftDir * 0.32 * dt : 0));

  const topSpeed = kart.baseTopSpeed * kart.speedFactor
    * (kart.boostTimer > 0 ? 1.34 : 1)
    * (kart.surface === 'water' ? 0.34 : kart.surface === 'offroad' ? 0.46 : 1);
  const nfx = Math.cos(kart.angle);
  const nfy = Math.sin(kart.angle);
  let engine = 0;
  if (control.throttle > 0) {
    engine = 355 * control.throttle * clamp(1 - Math.max(0, vf) / (topSpeed + 70), 0.04, 1);
  } else if (control.throttle < 0) {
    engine = vf > 24 ? -560 : -270 * clamp(1 - Math.abs(vf) / 190, 0.1, 1);
  }
  if (kart.boostTimer > 0) engine += 430;
  kart.vx += nfx * engine * dt;
  kart.vy += nfy * engine * dt;

  // Split velocity along the nose; sideways slide bleeds off with grip,
  // far slower while drifting, which is what makes the slide readable.
  vf = kart.vx * nfx + kart.vy * nfy;
  const rx = -nfy;
  const ry = nfx;
  let vr = kart.vx * rx + kart.vy * ry;
  const grip = kart.driftActive ? 2.1
    : kart.surface === 'kerb' ? 6.5
      : offRoad ? 4.6 : 8.6;
  vr *= Math.exp(-grip * dt);
  const drag = control.throttle === 0 ? 0.5 : 0.1;
  vf -= vf * drag * dt;
  if (offRoad) vf -= vf * 1.5 * dt;
  if (vf > topSpeed) vf += (topSpeed - vf) * Math.min(1, dt * 1.7);
  if (vf < -155) vf = -155;
  kart.vx = nfx * vf + rx * vr;
  kart.vy = nfy * vf + ry * vr;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.x = clamp(kart.x, 55, 2645);
  kart.y = clamp(kart.y, 55, 1845);

  if (kart.boostTimer > 0) boostFlames(env, kart);
  if (offRoad || kart.surface === 'kerb') surfaceSpray(env, kart);
}

// Crates are solid enough to matter: shove out and scrub speed.
export function collideWithCrates(kart, crates) {
  for (const crate of crates) {
    const dx = kart.x - crate.x;
    const dy = kart.y - crate.y;
    const dist = Math.hypot(dx, dy);
    const minDist = crate.r + 20;
    if (dist > 0.01 && dist < minDist) {
      kart.x = crate.x + (dx / dist) * minDist;
      kart.y = crate.y + (dy / dist) * minDist;
      kart.vx *= 0.55;
      kart.vy *= 0.55;
    }
  }
}

// Soft body contact: karts trade a little momentum, never tunnel through.
export function collideKartPair(a, b, events) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minDist = 47;
  if (dist < 0.01 || dist >= minDist) return;
  const nx = dx / dist;
  const ny = dy / dist;
  const push = (minDist - dist) / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (closing > 0) {
    const impulse = closing * 0.42;
    a.vx -= nx * impulse;
    a.vy -= ny * impulse;
    b.vx += nx * impulse;
    b.vy += ny * impulse;
    if (closing > 150 && (a.isPlayer || b.isPlayer)) {
      events.push({ type: 'bump', kart: a.isPlayer ? a : b });
    }
  }
}
