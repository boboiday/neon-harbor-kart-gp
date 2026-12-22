// Rival drivers: each follows the racing line with their own lane,
// nerve and item habits, plus gentle rubber-banding toward the player.

import { forwardSpeed } from './karts.js';
import { clamp, sampleAt, shortcutPointAt, wrapAngle } from './track.js';

function racingLineOffset(kart, race, sample) {
  const driver = kart.driver;
  const wander = Math.sin(race.time * 0.32 + kart.ai.lanePhase) * 24;
  const inside = clamp(-sample.curv * 150, -52, 52);
  return clamp(driver.lane + wander + inside, -74, 74);
}

function peelDodgeOffset(kart, race) {
  const fx = Math.cos(kart.angle);
  const fy = Math.sin(kart.angle);
  for (const peel of race.items.peels) {
    const dx = peel.x - kart.x;
    const dy = peel.y - kart.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 150) continue;
    const ahead = dx * fx + dy * fy;
    const side = dx * -fy + dy * fx;
    // Only the sharp-eyed drivers bother swerving, and only sometimes.
    if (ahead > 18 && Math.abs(side) < 52 && kart.driver.skill > 0.8) {
      return side > 0 ? -72 : 72;
    }
  }
  return 0;
}

function decidePierRoute(kart, race) {
  const cut = race.track.shortcut;
  if (kart.ai.pierLap !== kart.lap
    && kart.sampleIdx > cut.aIdx - 62 && kart.sampleIdx < cut.aIdx - 12) {
    kart.ai.pierLap = kart.lap;
    const appetite = kart.driver.aggression * 0.75 + kart.driver.skill * 0.3;
    kart.ai.wantsPier = race.rng() < appetite - 0.28;
  }
  return kart.ai.wantsPier
    && kart.sampleIdx > cut.aIdx - 62
    && kart.sampleIdx < cut.bIdx - 4;
}

function itemWantsUse(kart, race, dt) {
  if (!kart.item) return false;
  kart.ai.itemDelay -= dt;
  if (kart.ai.itemDelay > 0) return false;
  const ahead = race.karts.some((other) => other !== kart
    && other.totalProgress > kart.totalProgress + 3
    && other.totalProgress < kart.totalProgress + 130);
  const behindClose = race.karts.some((other) => other !== kart
    && other.totalProgress < kart.totalProgress - 2
    && other.totalProgress > kart.totalProgress - 26);
  switch (kart.item) {
    case 'shield': return true;
    case 'soda': return Math.abs(sampleAt(race.track, kart.sampleIdx + 14).curv) < 0.16;
    case 'peel': return behindClose || kart.ai.itemDelay < -2.5;
    case 'rocket': return ahead;
    case 'magnet': return ahead;
    default: return true;
  }
}

// Returns the same control shape the player's keyboard produces.
export function aiControl(kart, race, dt) {
  const track = race.track;
  const speed = forwardSpeed(kart);
  const lookahead = 7 + Math.max(0, speed) * 0.035;
  let targetX;
  let targetY;
  if (decidePierRoute(kart, race)) {
    const cut = track.shortcut;
    const t = clamp((kart.sampleIdx - cut.aIdx) / (cut.bIdx - cut.aIdx) + 0.16, 0.04, 1);
    const point = shortcutPointAt(track, t);
    targetX = point.x;
    targetY = point.y;
  } else {
    const sample = sampleAt(track, kart.sampleIdx + lookahead);
    const offset = racingLineOffset(kart, race, sample) + peelDodgeOffset(kart, race);
    targetX = sample.x + sample.nx * clamp(offset, -82, 82);
    targetY = sample.y + sample.ny * clamp(offset, -82, 82);
  }
  const wantAngle = Math.atan2(targetY - kart.y, targetX - kart.x);
  const diff = wrapAngle(wantAngle - kart.angle);
  const steer = clamp(diff / 0.5, -1, 1);

  // Brake for the bend they can see coming, scaled by nerve.
  const bendAhead = Math.abs(sampleAt(track, kart.sampleIdx + 17).curv);
  const cornerSpeed = 470 - bendAhead * (430 - kart.driver.skill * 130);
  let throttle = 1;
  if (speed > cornerSpeed + 55 && Math.abs(diff) > 0.32) throttle = -0.45;
  else if (speed > cornerSpeed + 18) throttle = 0.25;

  // Mild catch-up: far behind the player gains a little, far ahead eases.
  if (!kart.isPlayer && race.player) {
    const gap = race.player.totalProgress - kart.totalProgress;
    kart.speedFactor = clamp(1 + gap * 0.00042, 0.94, 1.075);
  }

  // Hairpin drift is visual for rivals: smoke and angle, stable physics.
  const hairpinBend = sampleAt(track, kart.sampleIdx + 9).curv;
  kart.visualDrift = Math.abs(hairpinBend) > 0.34 && speed > 255
    ? Math.sign(hairpinBend) : 0;

  // Recover gracefully if a hit left them facing a wall of tires.
  if (Math.abs(speed) < 26 && race.screen === 'racing' && kart.spinTimer <= 0) {
    kart.ai.stuckTimer += dt;
  } else {
    kart.ai.stuckTimer = 0;
  }
  if (kart.ai.stuckTimer > 1.1) {
    return { throttle: -0.8, steer: -steer, drift: false, useItem: false };
  }
  return {
    throttle,
    steer,
    drift: false,
    useItem: itemWantsUse(kart, race, dt),
  };
}
