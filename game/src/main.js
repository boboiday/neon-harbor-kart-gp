// Neon Harbor Kart GP: race orchestration. Owns the race state, steps
// physics and items, tracks laps and places, and drives the screens.

import { aiControl } from './ai.js';
import { createAudio } from './audio.js';
import {
  drawCountdown, drawHud, drawPause, drawResults, drawTitle, ordinal,
} from './hud.js';
import { clearPresses, consumePress, createInput, playerControl } from './input.js';
import { createItemState, stepItemBoxes, stepProjectiles, useItem } from './items.js';
import {
  collideKartPair, collideWithCrates, createKart, forwardSpeed,
  grantBoost, stepKart,
} from './karts.js';
import { createRenderer } from './render.js';
import { burstConfetti, stageShot } from './shots.js';
import {
  TOTAL_LAPS, buildTrack, clamp, gridSlot, mulberry32,
  progressIndexFor, wrapSampleDelta,
} from './track.js';

const canvas = document.getElementById('game');
const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 7);
const track = buildTrack();
const renderer = createRenderer(canvas, track);
const input = createInput(canvas);
const audio = createAudio();

// Grid order: the player starts sixth with the whole pack in view.
const GRID_ORDER = [1, 5, 3, 6, 2, 0, 4, 7];

const race = {
  track,
  karts: [],
  player: null,
  items: createItemState(track),
  particles: [],
  events: [],
  rng: mulberry32(seed),
  screen: 'title',
  paused: false,
  muted: false,
  time: 0,
  raceTime: 0,
  countdown: 0,
  countdownBeep: 4,
  goLightsUntil: 0,
  message: null,
  camera: { x: 800, y: 1400, zoom: 0.82, shakeX: 0, shakeY: 0 },
  cameraOverride: null,
  shake: 0,
  shotMode: null,
  finishOrder: [],
};

function showMessage(text, color, seconds, size) {
  race.message = {
    text, color: color || '#ffffff',
    until: race.time + (seconds || 1.8), size: size || 54,
  };
}

function resetRace() {
  race.rng = mulberry32(seed);
  // Particle randomness gets its own stream so visual effects can never
  // change item rolls or rival decisions mid-race.
  race.fxRng = mulberry32(seed ^ 0x9e3779b9);
  race.karts = GRID_ORDER.map((driverIndex, slot) => {
    const kart = createKart(driverIndex, driverIndex === 0);
    const spot = gridSlot(track, slot);
    kart.x = spot.x;
    kart.y = spot.y;
    kart.angle = spot.angle;
    kart.sampleIdx = ((spot.index % track.count) + track.count) % track.count;
    kart.totalProgress = wrapSampleDelta(spot.index - track.startIndex, track.count);
    kart.place = slot + 1;
    return kart;
  });
  race.player = race.karts.find((kart) => kart.isPlayer);
  race.items = createItemState(track);
  race.particles = [];
  race.events = [];
  race.raceTime = 0;
  race.countdown = 3.6;
  race.countdownBeep = 4;
  race.message = null;
  race.finishOrder = [];
  race.shake = 0;
  race.cameraOverride = null;
  snapCamera();
}

function snapCamera() {
  const player = race.player;
  race.camera.x = player.x + 90;
  race.camera.y = player.y - 70;
  race.camera.zoom = race.screen === 'title' ? 0.8 : 0.94;
}

function updatePlaces() {
  const sorted = [...race.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  sorted.forEach((kart, i) => { kart.place = i + 1; });
}

function updateProgress(kart) {
  const index = progressIndexFor(track, kart.x, kart.y, kart.sampleIdx);
  let delta = wrapSampleDelta(index - kart.sampleIdx, track.count);
  delta = clamp(delta, -9, 9);
  kart.sampleIdx = index;
  if (race.screen !== 'racing' && race.screen !== 'finished') return;
  kart.totalProgress += delta;
  const lapsDone = Math.floor(Math.max(0, kart.totalProgress) / track.count);
  const newLap = clamp(lapsDone + 1, 1, TOTAL_LAPS);
  if (newLap > kart.lap && !kart.finished) {
    const lapTime = race.raceTime - kart.lapStartTime;
    kart.lastLapTime = lapTime;
    if (lapTime > 5 && (kart.bestLapTime === 0 || lapTime < kart.bestLapTime)) {
      kart.bestLapTime = lapTime;
    }
    kart.lapStartTime = race.raceTime;
    kart.lap = newLap;
    if (kart.isPlayer && race.screen === 'racing') {
      if (newLap === TOTAL_LAPS) showMessage('FINAL LAP!', '#ffd23e', 2.2, 62);
      else showMessage(`LAP ${newLap}`, '#ffffff', 1.6, 54);
      audio.sfx('lap');
    }
  }
  if (!kart.finished && kart.totalProgress >= TOTAL_LAPS * track.count) {
    kart.finished = true;
    kart.finishTime = race.raceTime;
    kart.lap = TOTAL_LAPS;
    const lapTime = race.raceTime - kart.lapStartTime;
    if (lapTime > 5 && (kart.bestLapTime === 0 || lapTime < kart.bestLapTime)) {
      kart.bestLapTime = lapTime;
    }
    race.finishOrder.push(kart);
    updatePlaces();
    if (kart.isPlayer && race.screen === 'racing') {
      race.screen = 'finished';
      showMessage(`FINISH — ${ordinal(kart.place)}!`, '#ffd23e', 4, 64);
      burstConfetti(race, kart.x, kart.y, 190);
      audio.sfx('finish');
    }
  }
}

function handleEvents() {
  for (const event of race.events) {
    const kart = event.kart;
    if (event.type === 'pickup' && kart.isPlayer) {
      audio.sfx('pickup');
    } else if (event.type === 'boost' || event.type === 'driftBoost') {
      if (kart.isPlayer) audio.sfx('boost');
    } else if (event.type === 'hit') {
      if (kart.isPlayer) {
        audio.sfx('hit');
        race.shake = 11;
        showMessage('SPUN OUT!', '#ff9a9a', 1.3, 48);
      }
    } else if (event.type === 'shieldBlock' && kart.isPlayer) {
      audio.sfx('shield');
      showMessage('SHIELD BLOCKED IT!', '#7ef0d4', 1.5, 42);
    } else if (event.type === 'shieldUp' && kart.isPlayer) {
      audio.sfx('shield');
    } else if (event.type === 'launchRocket' && kart.isPlayer) {
      audio.sfx('rocket');
    } else if (event.type === 'magnetOn' && kart.isPlayer) {
      audio.sfx('shield');
    } else if (event.type === 'bump') {
      audio.sfx('bump');
      race.shake = Math.max(race.shake, 4);
    }
  }
  race.events = [];
}

function stepParticles(dt) {
  race.particles = race.particles.filter((p) => {
    p.life += dt;
    if (p.life >= p.maxLife) return false;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += (p.grav || 0) * dt;
    p.rot += (p.vr || 0) * dt;
    return true;
  });
}

function stepRace(dt, options) {
  const opts = options || {};
  race.time += dt;
  if (race.screen === 'countdown') {
    race.countdown -= dt;
    const stage = Math.ceil(race.countdown);
    if (stage < race.countdownBeep && stage >= 1) {
      race.countdownBeep = stage;
      audio.sfx('beep');
    }
    if (race.countdown <= 0) {
      race.screen = 'racing';
      race.raceTime = 0;
      race.goLightsUntil = race.time + 1.4;
      for (const kart of race.karts) kart.lapStartTime = 0;
      showMessage('GO!', '#3ddc68', 1.1, 96);
      audio.sfx('go');
    }
    stepParticles(dt);
    return;
  }
  if (race.screen !== 'racing' && race.screen !== 'finished') {
    stepParticles(dt);
    return;
  }
  race.raceTime += dt;
  const env = {
    track, particles: race.particles, events: race.events, rng: race.fxRng,
  };
  const itemCtx = {
    karts: race.karts, events: race.events, rng: race.rng,
    fxRng: race.fxRng, particles: race.particles,
  };
  for (const kart of race.karts) {
    let control;
    if (kart.isPlayer && !opts.autopilotAll && race.screen === 'racing' && !kart.finished) {
      control = playerControl(input, kart, race.camera);
    } else {
      control = aiControl(kart, race, dt);
    }
    if (control.useItem) useItem(race.items, kart, itemCtx);
    stepKart(kart, control, dt, env);
    collideWithCrates(kart, track.crates);
  }
  for (let i = 0; i < race.karts.length; i++) {
    for (let j = i + 1; j < race.karts.length; j++) {
      collideKartPair(race.karts[i], race.karts[j], race.events);
    }
  }
  // Boost pads kick any kart that crosses their chevrons.
  for (const pad of track.boostPads) {
    for (const kart of race.karts) {
      if (kart.spinTimer > 0) continue;
      if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 52
        && forwardSpeed(kart) > 60) {
        if (kart.boostTimer < 0.4) {
          grantBoost(kart, 0.85);
          if (kart.isPlayer) audio.sfx('boost');
        }
      }
    }
  }
  stepItemBoxes(race.items, race.karts, dt, itemCtx);
  stepProjectiles(race.items, race.karts, dt, itemCtx);
  for (const kart of race.karts) updateProgress(kart);
  updatePlaces();
  stepParticles(dt);
  handleEvents();
}

function updateCamera(dt) {
  const cam = race.camera;
  if (race.cameraOverride) {
    cam.x = race.cameraOverride.x;
    cam.y = race.cameraOverride.y;
    cam.zoom = race.cameraOverride.zoom;
  } else {
    const player = race.player;
    const targetX = player.x + player.vx * 0.34;
    const targetY = player.y + player.vy * 0.34;
    const blend = Math.min(1, dt * 4.2);
    cam.x += (targetX - cam.x) * blend;
    cam.y += (targetY - cam.y) * blend;
    const targetZoom = race.screen === 'title' || race.screen === 'countdown' ? 0.82 : 0.94;
    cam.zoom += (targetZoom - cam.zoom) * Math.min(1, dt * 2);
  }
  race.shake = Math.max(0, race.shake - dt * 26);
  cam.shakeX = (Math.random() - 0.5) * race.shake;
  cam.shakeY = (Math.random() - 0.5) * race.shake;
}

function render() {
  renderer.draw(race);
  const ctx = renderer.ctx;
  if (race.screen === 'title') {
    drawTitle(ctx, race);
    return;
  }
  drawHud(ctx, race);
  if (race.screen === 'countdown' || race.time < race.goLightsUntil) {
    drawCountdown(ctx, race);
  }
  if (race.screen === 'finished') drawResults(ctx, race);
  if (race.paused) drawPause(ctx);
}

function startCountdown() {
  resetRace();
  race.screen = 'countdown';
  race.paused = false;
  snapCamera();
}

function handleScreenKeys() {
  if (input.anyGesture) audio.unlock();
  if (consumePress(input, 'KeyM')) {
    race.muted = audio.toggleMute();
  }
  if (race.screen === 'title') {
    if (consumePress(input, 'Enter') || consumePress(input, 'Space')) {
      startCountdown();
    }
    return;
  }
  if (consumePress(input, 'KeyP') && race.screen === 'racing') {
    race.paused = !race.paused;
  }
  if (consumePress(input, 'KeyR')) {
    startCountdown();
    return;
  }
  if (race.screen === 'finished' && consumePress(input, 'Enter')) {
    startCountdown();
  }
}

resetRace();
race.screen = 'title';
snapCamera();

const shotName = params.get('shot');
if (shotName) {
  stageShot(shotName, race, {
    resetRace, stepRace, stepParticles, updatePlaces, snapCamera,
  });
  updateCamera(0);
  render();
  requestAnimationFrame(() => {
    render();
    requestAnimationFrame(() => {
      render();
      window.__shotReady = true;
    });
  });
} else {
  let last = performance.now();
  function frame(now) {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    handleScreenKeys();
    if (!race.paused) {
      const sub = 2;
      for (let i = 0; i < sub; i++) stepRace(dt / sub);
      updateCamera(dt);
    }
    const speedRatio = clamp(Math.abs(forwardSpeed(race.player)) / 580, 0, 1);
    audio.update(speedRatio, race.screen === 'racing' && !race.paused,
      race.screen !== 'title');
    render();
    clearPresses(input);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
