// Deterministic staged scenes for screenshots. Each one sets up a real
// race state (simulated or placed consistently), then the main loop
// renders it frozen and flags readiness.

import { sampleAt } from './track.js';

const CONFETTI_COLORS = ['#ff5a5f', '#ffc53d', '#12c2b8', '#ff7ad9', '#3d8bff', '#4ecb5d'];

export function burstConfetti(race, x, y, count) {
  for (let i = 0; i < count; i++) {
    race.particles.push({
      type: 'confetti',
      x: x + (race.rng() - 0.5) * 420,
      y: y - 60 - race.rng() * 190,
      vx: (race.rng() - 0.5) * 130,
      vy: 40 + race.rng() * 130,
      life: race.rng() * 0.5, maxLife: 2.6,
      size: 11 + race.rng() * 10,
      color: CONFETTI_COLORS[Math.floor(race.rng() * CONFETTI_COLORS.length)],
      rot: race.rng() * 6.28, vr: (race.rng() - 0.5) * 9, grav: 60,
    });
  }
}

function placeKartOnTrack(race, kart, sampleIndex, offset, speed) {
  const s = sampleAt(race.track, sampleIndex);
  kart.x = s.x + s.nx * offset;
  kart.y = s.y + s.ny * offset;
  kart.angle = Math.atan2(s.ty, s.tx);
  kart.vx = Math.cos(kart.angle) * speed;
  kart.vy = Math.sin(kart.angle) * speed;
  kart.sampleIdx = ((sampleIndex % race.track.count) + race.track.count) % race.track.count;
}

function stageGrid(race, api) {
  api.resetRace();
  race.screen = 'racing';
  race.raceTime = 0.05;
  race.goLightsUntil = race.time + 10;
  race.message = { text: 'GO!', until: race.time + 10, color: '#3ddc68', size: 92 };
  const player = race.player;
  race.cameraOverride = {
    x: player.x + 190, y: player.y - 132, zoom: 0.78,
  };
  api.updatePlaces();
}

function stageRace(race, api) {
  api.resetRace();
  race.screen = 'racing';
  // Let the whole field race itself into a genuine lap-two pack.
  const steps = Math.floor(22.2 * 60);
  for (let i = 0; i < steps; i++) api.stepRace(1 / 60, { autopilotAll: true });
  if (!race.player.item) race.player.item = 'rocket';
  race.message = null;
  race.cameraOverride = null;
  api.snapCamera();
}

function stageDrift(race, api) {
  api.resetRace();
  race.screen = 'racing';
  race.raceTime = 34.6;
  const track = race.track;
  const apexIndex = track.shortcut.aIdx + 34;
  const player = race.player;
  placeKartOnTrack(race, player, apexIndex, -16, 392);
  player.lap = 2;
  player.totalProgress = track.count + apexIndex - track.startIndex;
  player.bestLapTime = 17.4;
  player.item = 'soda';
  player.driftActive = true;
  player.driftDir = -1;
  player.driftCharge = 1.4;
  player.driftTier = 2;
  player.boostTimer = 0.85;
  player.steerVis = -0.9;
  // One rival just ahead, the rest strung out behind the hairpin.
  const gaps = [26, -14, -30, -48, -70, -96, -124];
  let rivalIndex = 0;
  for (const kart of race.karts) {
    if (kart.isPlayer) continue;
    const gap = gaps[rivalIndex++];
    placeKartOnTrack(race, kart, apexIndex + gap, (rivalIndex % 3 - 1) * 46, 360);
    kart.lap = 2;
    kart.totalProgress = player.totalProgress + gap;
    if (gap === -14) kart.item = 'peel';
  }
  // A peel waiting on the exit and boxes refilled for the next lap.
  const exit = sampleAt(track, apexIndex + 22);
  race.items.peels.push({
    x: exit.x + exit.nx * 30, y: exit.y + exit.ny * 30,
    ownerId: 1, age: 3, spin: 1.2,
  });
  // Pre-roll smoke, sparks and flames so the slide reads in a still.
  for (let i = 0; i < 26; i++) {
    api.stepParticles(1 / 30);
    const backX = player.x - Math.cos(player.angle) * (26 + i * 3.4);
    const backY = player.y - Math.sin(player.angle) * (26 + i * 3.4);
    race.particles.push({
      type: 'smoke', x: backX + (race.rng() - 0.5) * 30,
      y: backY + (race.rng() - 0.5) * 30,
      vx: -40, vy: -14, life: i * 0.014, maxLife: 0.85,
      size: 13 + i * 0.5, color: 'rgba(235,238,245,0.55)',
      rot: 0, vr: 0, grav: 0,
    });
    race.particles.push({
      type: 'spark', x: backX, y: backY,
      vx: -Math.cos(player.angle) * 150 + (race.rng() - 0.5) * 170,
      vy: -Math.sin(player.angle) * 150 + (race.rng() - 0.5) * 170,
      life: 0, maxLife: 0.4, size: 5.5, color: '#ff9a2e',
      rot: 0, vr: 0, grav: 0,
    });
    race.particles.push({
      type: 'flame',
      x: player.x - Math.cos(player.angle) * (30 + i * 2.2),
      y: player.y - Math.sin(player.angle) * (30 + i * 2.2),
      vx: -Math.cos(player.angle) * 240, vy: -Math.sin(player.angle) * 240,
      life: i * 0.008, maxLife: 0.42, size: 15,
      color: i % 2 ? '#ffb03a' : '#4dc9ff', rot: player.angle + Math.PI, vr: 0, grav: 0,
    });
  }
  race.message = {
    text: 'DRIFT BOOST!', until: race.time + 10, color: '#ff9a2e', size: 46,
  };
  race.cameraOverride = { x: player.x + 185, y: player.y - 20, zoom: 0.88 };
  api.updatePlaces();
}

function stageFinish(race, api) {
  api.resetRace();
  race.screen = 'finished';
  race.raceTime = 52.4;
  const track = race.track;
  const player = race.player;
  placeKartOnTrack(race, player, track.startIndex + 3, -30, 420);
  player.lap = 3;
  player.totalProgress = track.count * 3 + 3;
  player.finished = true;
  player.finishTime = 52.4;
  player.bestLapTime = 16.8;
  player.boostTimer = 0.7;
  // Two rivals already home, the rest charging at the line behind.
  const plan = [
    { gap: 9, finished: true, time: 50.9 },
    { gap: 5, finished: true, time: 51.7 },
    { gap: -12, finished: false, time: 0 },
    { gap: -22, finished: false, time: 0 },
    { gap: -38, finished: false, time: 0 },
    { gap: -55, finished: false, time: 0 },
    { gap: -78, finished: false, time: 0 },
  ];
  let i = 0;
  for (const kart of race.karts) {
    if (kart.isPlayer) continue;
    const entry = plan[i++];
    placeKartOnTrack(race, kart, track.startIndex + entry.gap, (i % 3 - 1) * 52, 390);
    kart.lap = 3;
    kart.totalProgress = player.totalProgress + entry.gap;
    kart.finished = entry.finished;
    kart.finishTime = entry.time;
    kart.bestLapTime = 16.4 + i * 0.3;
  }
  burstConfetti(race, player.x + 60, player.y, 170);
  race.message = {
    text: 'FINISH — 3rd!', until: race.time + 10, color: '#ffd23e', size: 58,
  };
  race.cameraOverride = { x: player.x + 120, y: player.y - 110, zoom: 0.84 };
  api.updatePlaces();
}

export function stageShot(name, race, api) {
  race.shotMode = name;
  if (name === 'grid') stageGrid(race, api);
  else if (name === 'drift') stageDrift(race, api);
  else if (name === 'finish') stageFinish(race, api);
  else stageRace(race, api);
}
