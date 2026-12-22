// World rendering: a pre-painted sunset harbor (water, island, circuit,
// pier, grandstand, palms, boats) with karts, items and particles drawn
// live on top each frame.

import {
  WORLD_W, WORLD_H, clamp, mulberry32, sampleAt, shortcutPointAt,
} from './track.js';

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function blobPath(ctx, cx, cy, rx, ry, wobble, rng) {
  ctx.beginPath();
  const steps = 42;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const w = 1 + Math.sin(a * 3 + 1.7) * wobble + (rng() - 0.5) * wobble * 0.7;
    const x = cx + Math.cos(a) * rx * w;
    const y = cy + Math.sin(a) * ry * w;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function trackPath(ctx, track, offset) {
  ctx.beginPath();
  for (let i = 0; i <= track.count; i++) {
    const s = track.samples[i % track.count];
    const x = s.x + s.nx * offset;
    const y = s.y + s.ny * offset;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function distToTrack(track, x, y) {
  let best = Infinity;
  for (let i = 0; i < track.count; i += 3) {
    const s = track.samples[i];
    const d = (s.x - x) ** 2 + (s.y - y) ** 2;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

function drawPalm(ctx, x, y, scale, rng) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(40,30,20,0.25)';
  ctx.beginPath();
  ctx.ellipse(20, 16, 34, 13, 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a6238';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(7, -22, 16, -38);
  ctx.stroke();
  ctx.strokeStyle = '#2e9e57';
  ctx.lineWidth = 7;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rng() * 0.4;
    ctx.beginPath();
    ctx.moveTo(16, -38);
    ctx.quadraticCurveTo(
      16 + Math.cos(a) * 30, -38 + Math.sin(a) * 22 - 12,
      16 + Math.cos(a) * 52, -38 + Math.sin(a) * 34 + 8,
    );
    ctx.stroke();
  }
  ctx.fillStyle = '#6b4a26';
  ctx.beginPath();
  ctx.arc(12, -34, 6, 0, Math.PI * 2);
  ctx.arc(21, -32, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBoat(ctx, x, y, angle, hullColor) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.ellipse(-52, 0, 46, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = hullColor;
  ctx.beginPath();
  ctx.moveTo(-42, -15);
  ctx.lineTo(38, -11);
  ctx.lineTo(56, 0);
  ctx.lineTo(38, 11);
  ctx.lineTo(-42, 15);
  ctx.lineTo(-52, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff6e8';
  ctx.beginPath();
  ctx.moveTo(2, 0);
  ctx.lineTo(2, -46);
  ctx.lineTo(34, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd9a0';
  ctx.beginPath();
  ctx.moveTo(-4, 0);
  ctx.lineTo(-4, -34);
  ctx.lineTo(-28, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawGrandstand(ctx, rng) {
  const x = 520;
  const y = 1168;
  const w = 580;
  ctx.fillStyle = 'rgba(40,30,20,0.3)';
  roundedRect(ctx, x + 16, y + 18, w, 128, 14);
  ctx.fill();
  const tierColors = ['#e8eef7', '#d7e2f2', '#c3d2ea', '#aebfe0'];
  for (let tier = 0; tier < 4; tier++) {
    ctx.fillStyle = tierColors[tier];
    roundedRect(ctx, x, y + tier * 27, w, 30, 8);
    ctx.fill();
    for (let i = 0; i < 64; i++) {
      ctx.fillStyle = ['#ff5a5f', '#ffc53d', '#3d8bff', '#4ecb5d', '#ff7ad9', '#ffffff'][Math.floor(rng() * 6)];
      ctx.beginPath();
      ctx.arc(x + 16 + rng() * (w - 32), y + tier * 27 + 9 + rng() * 13, 4.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#2456d6';
  roundedRect(ctx, x - 12, y - 34, w + 24, 30, 10);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 25px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('NEON HARBOR GRAND PRIX', x + w / 2, y - 18);
  for (let i = 0; i < 7; i++) {
    const fx = x + 30 + i * 86;
    ctx.strokeStyle = '#5a4632';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(fx, y - 34);
    ctx.lineTo(fx, y - 78);
    ctx.stroke();
    ctx.fillStyle = ['#ff5a5f', '#ffc53d', '#12c2b8', '#ff7ad9'][i % 4];
    ctx.beginPath();
    ctx.moveTo(fx, y - 78);
    ctx.lineTo(fx + 34, y - 68);
    ctx.lineTo(fx, y - 57);
    ctx.closePath();
    ctx.fill();
  }
}

function drawContainers(ctx) {
  const stacks = [
    [1720, 1130, 0.2, '#e4572e'], [1720, 1206, 0.2, '#2e86ab'],
    [1875, 1168, 0.2, '#f2b134'], [1180, 1085, -0.12, '#3fa46a'],
    [1180, 1159, -0.12, '#7a5fd0'], [2345, 1510, 0.5, '#d1495b'],
  ];
  for (const [x, y, angle, color] of stacks) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(40,30,20,0.28)';
    roundedRect(ctx, -72, -24, 150, 62, 6);
    ctx.fill();
    ctx.fillStyle = color;
    roundedRect(ctx, -78, -32, 150, 62, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 3;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 20, -30);
      ctx.lineTo(i * 20, 28);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawLighthouse(ctx) {
  ctx.save();
  ctx.translate(228, 218);
  ctx.fillStyle = '#8d99ae';
  for (const [x, y, r] of [[-46, 34, 30], [8, 44, 38], [52, 30, 26]]) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,220,130,0.35)';
  ctx.beginPath();
  ctx.moveTo(0, -96);
  ctx.lineTo(230, -150);
  ctx.lineTo(230, -40);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#f4f6fb' : '#e4572e';
    const wTop = 34 - i * 3;
    const wBot = 40 - i * 3;
    const yTop = -84 + i * 30;
    ctx.beginPath();
    ctx.moveTo(-wTop / 2, yTop);
    ctx.lineTo(wTop / 2, yTop);
    ctx.lineTo(wBot / 2, yTop + 30);
    ctx.lineTo(-wBot / 2, yTop + 30);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.arc(0, -96, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#22304a';
  ctx.beginPath();
  ctx.moveTo(-20, -104);
  ctx.lineTo(20, -104);
  ctx.lineTo(0, -128);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function paintStaticWorld(track) {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD_W;
  canvas.height = WORLD_H;
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(20261222);

  const water = ctx.createLinearGradient(0, 0, WORLD_W, WORLD_H);
  water.addColorStop(0, '#1b7f9e');
  water.addColorStop(0.55, '#146a8c');
  water.addColorStop(1, '#0d4d73');
  ctx.fillStyle = water;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (let i = 0; i < 240; i++) {
    const x = rng() * WORLD_W;
    const y = rng() * WORLD_H;
    const len = 22 + rng() * 44;
    ctx.beginPath();
    ctx.arc(x, y, len / 2, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
  }
  // Sunset glitter path on the water.
  for (let i = 0; i < 130; i++) {
    ctx.fillStyle = `rgba(255,${170 + Math.floor(rng() * 60)},90,${0.12 + rng() * 0.3})`;
    ctx.beginPath();
    ctx.ellipse(rng() * WORLD_W, rng() * WORLD_H, 10 + rng() * 30, 3 + rng() * 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  blobPath(ctx, 1350, 950, 1340, 905, 0.035, rng);
  ctx.fillStyle = '#eec98a';
  ctx.fill();
  blobPath(ctx, 1350, 950, 1290, 862, 0.03, rng);
  ctx.fillStyle = '#f4d79b';
  ctx.fill();
  blobPath(ctx, 1350, 950, 1130, 745, 0.045, rng);
  ctx.fillStyle = '#58b368';
  ctx.fill();
  for (let i = 0; i < 150; i++) {
    const x = 300 + rng() * 2100;
    const y = 260 + rng() * 1380;
    ctx.fillStyle = rng() < 0.5 ? 'rgba(38,140,72,0.35)' : 'rgba(140,220,130,0.3)';
    ctx.beginPath();
    ctx.ellipse(x, y, 36 + rng() * 90, 22 + rng() * 54, rng() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const pond of track.ponds) {
    ctx.fillStyle = '#37a8c9';
    ctx.beginPath();
    ctx.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 16; i++) {
      const x = pond.x + (rng() - 0.5) * pond.rx * 1.5;
      const y = pond.y + (rng() - 0.5) * pond.ry * 1.5;
      ctx.beginPath();
      ctx.arc(x, y, 16 + rng() * 22, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    }
  }

  // Kerbs first (red/white dash), then asphalt, then painted lines.
  ctx.lineJoin = 'round';
  trackPath(ctx, track, 0);
  ctx.strokeStyle = '#f2f4f8';
  ctx.lineWidth = track.width + 38;
  ctx.stroke();
  trackPath(ctx, track, 0);
  ctx.strokeStyle = '#e23b3b';
  ctx.lineWidth = track.width + 38;
  ctx.setLineDash([54, 54]);
  ctx.stroke();
  ctx.setLineDash([]);
  trackPath(ctx, track, 0);
  ctx.strokeStyle = '#343a46';
  ctx.lineWidth = track.width;
  ctx.stroke();
  trackPath(ctx, track, 0);
  ctx.strokeStyle = '#3f4654';
  ctx.lineWidth = track.width - 34;
  ctx.stroke();
  for (let i = 0; i < 900; i++) {
    const s = track.samples[Math.floor(rng() * track.count)];
    const off = (rng() - 0.5) * (track.width - 30);
    ctx.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.09)';
    ctx.fillRect(s.x + s.nx * off, s.y + s.ny * off, 5, 5);
  }
  for (const offset of [-track.width / 2 + 8, track.width / 2 - 8]) {
    trackPath(ctx, track, offset);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 6;
    ctx.stroke();
  }
  trackPath(ctx, track, 0);
  ctx.strokeStyle = 'rgba(255,240,190,0.4)';
  ctx.lineWidth = 7;
  ctx.setLineDash([36, 44]);
  ctx.stroke();
  ctx.setLineDash([]);
  // Direction chevrons painted before each big bend.
  for (const frac of [0.13, 0.33, 0.52, 0.63, 0.74, 0.9]) {
    const s = sampleAt(track, frac * track.count);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(Math.atan2(s.ty, s.tx));
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (let k = 0; k < 2; k++) {
      ctx.beginPath();
      ctx.moveTo(-26 + k * 34, -34);
      ctx.lineTo(6 + k * 34, 0);
      ctx.lineTo(-26 + k * 34, 34);
      ctx.lineTo(-12 + k * 34, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Pier shortcut planks over the west lagoon.
  const cut = track.shortcut;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const pierPath = () => {
    ctx.beginPath();
    cut.points.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    });
  };
  pierPath();
  ctx.strokeStyle = '#6e4a2c';
  ctx.lineWidth = cut.width + 16;
  ctx.stroke();
  pierPath();
  ctx.strokeStyle = '#a97848';
  ctx.lineWidth = cut.width;
  ctx.stroke();
  pierPath();
  ctx.strokeStyle = '#bd8a55';
  ctx.lineWidth = cut.width - 26;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(80,50,26,0.55)';
  ctx.lineWidth = 4;
  for (let t = 0.02; t < 0.99; t += 0.035) {
    const p = shortcutPointAt(track, t);
    const px = Math.cos(p.angle + Math.PI / 2);
    const py = Math.sin(p.angle + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(p.x - px * cut.width / 2, p.y - py * cut.width / 2);
    ctx.lineTo(p.x + px * cut.width / 2, p.y + py * cut.width / 2);
    ctx.stroke();
  }
  for (let t = 0.03; t < 1; t += 0.07) {
    const p = shortcutPointAt(track, t);
    for (const side of [-1, 1]) {
      const px = Math.cos(p.angle + Math.PI / 2) * (cut.width / 2 + 4) * side;
      const py = Math.sin(p.angle + Math.PI / 2) * (cut.width / 2 + 4) * side;
      ctx.fillStyle = '#5d3d22';
      ctx.beginPath();
      ctx.arc(p.x + px, p.y + py, 8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Pier sign so the shortcut reads at a glance.
  ctx.save();
  ctx.translate(548, 452);
  ctx.rotate(0.22);
  ctx.fillStyle = '#5d3d22';
  ctx.fillRect(-5, 0, 10, 44);
  ctx.fillStyle = '#123a5c';
  roundedRect(ctx, -78, -46, 156, 48, 9);
  ctx.fill();
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 4;
  roundedRect(ctx, -78, -46, 156, 48, 9);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 27px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PIER CUT', 0, -21);
  ctx.restore();

  // Start/finish checker band and grid boxes.
  const start = sampleAt(track, track.startIndex);
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(Math.atan2(start.ty, start.tx));
  const cell = 27;
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 8; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#11141c' : '#ffffff';
      ctx.fillRect(-cell + row * cell, -track.width / 2 + col * (track.width / 8), cell, track.width / 8);
    }
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 4;
  for (let slot = 0; slot < 8; slot++) {
    const row = Math.floor(slot / 2);
    const side = slot % 2 === 0 ? -54 : 54;
    const s = sampleAt(track, track.startIndex - 5 - row * 4);
    ctx.save();
    ctx.translate(s.x + s.nx * side, s.y + s.ny * side);
    ctx.rotate(Math.atan2(s.ty, s.tx));
    ctx.strokeRect(-34, -24, 68, 48);
    ctx.restore();
  }
  // Start banner arch, just past the checker line.
  const bannerSpot = sampleAt(track, track.startIndex + 11);
  ctx.save();
  ctx.translate(bannerSpot.x, bannerSpot.y);
  ctx.rotate(Math.atan2(bannerSpot.ty, bannerSpot.tx));
  ctx.fillStyle = '#22304a';
  ctx.fillRect(-10, -track.width / 2 - 46, 20, 46);
  ctx.fillRect(-10, track.width / 2, 20, 46);
  ctx.fillStyle = '#e4572e';
  roundedRect(ctx, -24, -track.width / 2 - 30, 48, track.width + 60, 12);
  ctx.fill();
  ctx.save();
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('NEON HARBOR GP', 0, 2);
  ctx.restore();
  ctx.restore();

  drawGrandstand(ctx, rng);
  drawContainers(ctx);
  drawLighthouse(ctx);
  drawBoat(ctx, 190, 1740, 0.4, '#e4572e');
  drawBoat(ctx, 2520, 250, 2.6, '#2e86ab');
  drawBoat(ctx, 2560, 1540, -2.2, '#f2b134');
  drawBoat(ctx, 430, 105, 0.9, '#3fa46a');
  drawBoat(ctx, 1400, 1825, 0.15, '#d1495b');
  for (const [x, y] of [[120, 900], [2620, 900], [900, 90], [2000, 1810]]) {
    ctx.fillStyle = '#e23b3b';
    ctx.beginPath();
    ctx.arc(x, y, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - 17, y - 5, 34, 10);
  }
  // Tire stacks guarding corner exits.
  for (const frac of [0.2, 0.3, 0.44, 0.56, 0.68, 0.8, 0.97]) {
    const s = sampleAt(track, frac * track.count);
    const side = s.curv > 0 ? -1 : 1;
    for (let k = 0; k < 3; k++) {
      const along = sampleAt(track, frac * track.count + k * 4);
      const x = along.x + along.nx * side * (track.width / 2 + 44);
      const y = along.y + along.ny * side * (track.width / 2 + 44);
      ctx.fillStyle = k % 2 === 0 ? '#1c2029' : '#e23b3b';
      ctx.beginPath();
      ctx.arc(x, y, 21, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f2f4f8';
      ctx.beginPath();
      ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Festival bunting along the home straight.
  for (let i = 0; i < 9; i++) {
    const x = 380 + i * 108;
    ctx.strokeStyle = '#5a4632';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x, 1352);
    ctx.lineTo(x, 1286);
    ctx.stroke();
    if (i < 8) {
      for (let f = 0; f < 5; f++) {
        const fx = x + 12 + f * 21;
        const fy = 1292 + Math.sin((f / 4) * Math.PI) * 16;
        ctx.fillStyle = ['#ff5a5f', '#ffc53d', '#12c2b8', '#ff7ad9', '#3d8bff'][f];
        ctx.beginPath();
        ctx.moveTo(fx - 9, fy);
        ctx.lineTo(fx + 9, fy);
        ctx.lineTo(fx, fy + 20);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
  // Palms, bushes and flowers anywhere the circuit is not.
  let palms = 0;
  for (let tries = 0; tries < 900 && palms < 86; tries++) {
    const x = 90 + rng() * (WORLD_W - 180);
    const y = 90 + rng() * (WORLD_H - 180);
    const islandQ = ((x - 1350) / 1300) ** 2 + ((y - 950) / 875) ** 2;
    if (islandQ > 0.94 || distToTrack(track, x, y) < 178) continue;
    if (x > 470 && x < 1160 && y > 1060 && y < 1400) continue;
    if (track.ponds.some((p) => ((x - p.x) / (p.rx + 30)) ** 2 + ((y - p.y) / (p.ry + 30)) ** 2 < 1)) continue;
    drawPalm(ctx, x, y, 0.8 + rng() * 0.55, rng);
    palms++;
  }
  for (let i = 0; i < 240; i++) {
    const x = 160 + rng() * (WORLD_W - 320);
    const y = 160 + rng() * (WORLD_H - 320);
    if (distToTrack(track, x, y) < 150) continue;
    if (((x - 1350) / 1130) ** 2 + ((y - 950) / 745) ** 2 > 0.92) continue;
    if (track.ponds.some((p) => ((x - p.x) / p.rx) ** 2 + ((y - p.y) / p.ry) ** 2 < 1)) continue;
    if (x > 470 && x < 1160 && y > 1060 && y < 1400) continue;
    ctx.fillStyle = rng() < 0.6 ? 'rgba(34,128,66,0.8)' : 'rgba(255,150,190,0.85)';
    ctx.beginPath();
    ctx.arc(x, y, 5 + rng() * 13, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas;
}

function drawBoostPad(ctx, pad, time) {
  ctx.save();
  ctx.translate(pad.x, pad.y);
  ctx.rotate(pad.angle);
  const pulse = 0.72 + Math.sin(time * 6 + pad.x * 0.01) * 0.28;
  ctx.fillStyle = 'rgba(10,60,80,0.85)';
  roundedRect(ctx, -44, -40, 88, 80, 12);
  ctx.fill();
  ctx.strokeStyle = `rgba(77,201,255,${pulse})`;
  ctx.lineWidth = 5;
  roundedRect(ctx, -44, -40, 88, 80, 12);
  ctx.stroke();
  ctx.fillStyle = `rgba(120,240,255,${pulse})`;
  for (let k = 0; k < 2; k++) {
    ctx.beginPath();
    ctx.moveTo(-28 + k * 34, -26);
    ctx.lineTo(2 + k * 34, 0);
    ctx.lineTo(-28 + k * 34, 26);
    ctx.lineTo(-14 + k * 34, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawItemBox(ctx, box, time) {
  const bob = Math.sin(time * 3.4 + box.phase) * 5;
  ctx.save();
  ctx.translate(box.x, box.y + bob);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 26 - bob, 24, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 52);
  glow.addColorStop(0, 'rgba(255,210,62,0.75)');
  glow.addColorStop(1, 'rgba(255,210,62,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(Math.sin(time * 2.2 + box.phase) * 0.35);
  const grad = ctx.createLinearGradient(-24, -24, 24, 24);
  grad.addColorStop(0, '#ffe45e');
  grad.addColorStop(0.55, '#ff9a2e');
  grad.addColorStop(1, '#ff5a8a');
  ctx.fillStyle = grad;
  roundedRect(ctx, -25, -25, 50, 50, 11);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  roundedRect(ctx, -25, -25, 50, 50, 11);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 38px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, 2);
  ctx.restore();
}

function drawPeel(ctx, peel, time) {
  ctx.save();
  ctx.translate(peel.x, peel.y);
  ctx.rotate(peel.spin + Math.sin(time * 2 + peel.spin) * 0.15);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(3, 5, 20, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffc53d';
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    ctx.save();
    ctx.rotate(a);
    ctx.beginPath();
    ctx.ellipse(13, 0, 15, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#e8862e';
  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawRocketGull(ctx, rocket, time) {
  ctx.save();
  ctx.translate(rocket.x, rocket.y);
  ctx.rotate(rocket.angle);
  const flap = Math.sin(time * 26 + rocket.age * 20) * 0.7;
  ctx.fillStyle = '#e8f2fb';
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.rotate(side * flap * 0.55);
    ctx.beginPath();
    ctx.ellipse(-4, side * 20, 20, 8, side * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(0, 0, 26, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(20, 0, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff8a3d';
  ctx.beginPath();
  ctx.moveTo(29, -4);
  ctx.lineTo(46, 0);
  ctx.lineTo(29, 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e23b3b';
  ctx.fillRect(-30, -9, 12, 18);
  ctx.fillStyle = '#22304a';
  ctx.beginPath();
  ctx.arc(23, -4, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCrate(ctx, crate) {
  ctx.save();
  ctx.translate(crate.x, crate.y);
  ctx.rotate(crate.angle);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  roundedRect(ctx, -crate.r + 5, -crate.r + 7, crate.r * 2, crate.r * 2, 5);
  ctx.fill();
  ctx.fillStyle = '#b07f4f';
  roundedRect(ctx, -crate.r, -crate.r, crate.r * 2, crate.r * 2, 5);
  ctx.fill();
  ctx.strokeStyle = '#7a5527';
  ctx.lineWidth = 5;
  roundedRect(ctx, -crate.r, -crate.r, crate.r * 2, crate.r * 2, 5);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-crate.r, -crate.r);
  ctx.lineTo(crate.r, crate.r);
  ctx.moveTo(crate.r, -crate.r);
  ctx.lineTo(-crate.r, crate.r);
  ctx.stroke();
  ctx.restore();
}

function drawKart(ctx, kart, time) {
  const driver = kart.driver;
  ctx.save();
  ctx.translate(kart.x, kart.y);
  const bodyAngle = kart.angle
    + (kart.driftActive ? kart.driftDir * 0.42 : kart.visualDrift * 0.22);
  ctx.fillStyle = 'rgba(20,16,10,0.35)';
  ctx.beginPath();
  ctx.ellipse(7, 10, 34, 20, bodyAngle, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(bodyAngle);
  // Wheels, fronts turned with the steering.
  ctx.fillStyle = '#15181f';
  for (const [wx, wy, front] of [[19, -21, 1], [19, 21, 1], [-20, -22, 0], [-20, 22, 0]]) {
    ctx.save();
    ctx.translate(wx, wy);
    if (front) ctx.rotate(kart.steerVis * 0.42);
    roundedRect(ctx, -11, -7, 22, 14, 5);
    ctx.fill();
    ctx.fillStyle = '#c8d2e0';
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#15181f';
    ctx.restore();
  }
  // Body: tapered nose, side pods, rear wing.
  ctx.fillStyle = driver.dark;
  roundedRect(ctx, -34, -21, 16, 42, 6);
  ctx.fill();
  ctx.fillStyle = driver.color;
  ctx.beginPath();
  ctx.moveTo(34, 0);
  ctx.quadraticCurveTo(30, -15, 12, -17);
  ctx.lineTo(-22, -19);
  ctx.quadraticCurveTo(-32, -18, -32, -8);
  ctx.lineTo(-32, 8);
  ctx.quadraticCurveTo(-32, 18, -22, 19);
  ctx.lineTo(12, 17);
  ctx.quadraticCurveTo(30, 15, 34, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(33, 0);
  ctx.quadraticCurveTo(24, -7, 8, -8);
  ctx.lineTo(8, 8);
  ctx.quadraticCurveTo(24, 7, 33, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = driver.dark;
  roundedRect(ctx, -16, -13, 26, 26, 8);
  ctx.fill();
  // Driver torso and helmet.
  ctx.fillStyle = driver.dark;
  ctx.beginPath();
  ctx.arc(-4, 0, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = driver.helmet;
  ctx.beginPath();
  ctx.arc(-2, 0, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#22304a';
  ctx.beginPath();
  ctx.ellipse(4, 0, 6, 8, 0, -Math.PI / 2, Math.PI / 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-11, -3, 9, 6);
  // Exhausts.
  ctx.fillStyle = '#9aa7ba';
  ctx.fillRect(-38, -11, 8, 6);
  ctx.fillRect(-38, 5, 8, 6);
  ctx.restore();

  if (kart.shieldTimer > 0) {
    const pulse = 1 + Math.sin(time * 5 + kart.id) * 0.05;
    ctx.save();
    ctx.translate(kart.x, kart.y);
    ctx.fillStyle = 'rgba(126,240,212,0.2)';
    ctx.strokeStyle = 'rgba(126,240,212,0.9)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 47 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 47 * pulse, -2.4, -1.5);
    ctx.stroke();
    ctx.restore();
  }
  // Name plate keeps every rival identifiable in a pack.
  ctx.save();
  ctx.translate(kart.x, kart.y - 46);
  ctx.font = '900 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = driver.name;
  const w = ctx.measureText(label).width + 16;
  ctx.fillStyle = kart.isPlayer ? 'rgba(10,90,86,0.92)' : 'rgba(18,24,38,0.78)';
  roundedRect(ctx, -w / 2, -12, w, 24, 12);
  ctx.fill();
  ctx.fillStyle = driver.color;
  ctx.beginPath();
  ctx.arc(-w / 2 + 12, 0, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, 6, 1);
  ctx.restore();
  if (kart.isPlayer) {
    const bounce = Math.sin(time * 5) * 4;
    ctx.fillStyle = '#ffd23e';
    ctx.strokeStyle = '#7a5200';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(kart.x - 11, kart.y - 82 + bounce);
    ctx.lineTo(kart.x + 11, kart.y - 82 + bounce);
    ctx.lineTo(kart.x, kart.y - 64 + bounce);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

function drawParticle(ctx, p) {
  const fade = clamp(1 - p.life / p.maxLife, 0, 1);
  ctx.save();
  ctx.globalAlpha = fade;
  if (p.type === 'smoke' || p.type === 'dust' || p.type === 'splash') {
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (1.6 - fade * 0.6), 0, Math.PI * 2);
    ctx.fill();
  } else if (p.type === 'spark') {
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.type === 'flame') {
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.moveTo(p.size * 1.5, 0);
    ctx.lineTo(-p.size * 0.6, -p.size * 0.55);
    ctx.lineTo(-p.size * 0.6, p.size * 0.55);
    ctx.closePath();
    ctx.fill();
  } else if (p.type === 'confetti') {
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
  } else if (p.type === 'star') {
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? p.size : p.size * 0.45;
      const a = (i / 10) * Math.PI * 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  } else if (p.type === 'ring') {
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size + p.life * 46, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export function createRenderer(canvas, track) {
  const ctx = canvas.getContext('2d');
  const staticWorld = paintStaticWorld(track);

  function draw(race) {
    const cam = race.camera;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0d4d73';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(canvas.width / 2 + (cam.shakeX || 0), canvas.height / 2 + (cam.shakeY || 0));
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);
    ctx.drawImage(staticWorld, 0, 0);
    for (const pad of track.boostPads) drawBoostPad(ctx, pad, race.time);
    for (const crate of track.crates) drawCrate(ctx, crate);
    for (const peel of race.items.peels) drawPeel(ctx, peel, race.time);
    for (const box of race.items.boxes) {
      if (box.active) drawItemBox(ctx, box, race.time);
    }
    for (const p of race.particles) {
      if (p.type === 'smoke' || p.type === 'dust' || p.type === 'splash') drawParticle(ctx, p);
    }
    const sorted = [...race.karts].sort((a, b) => a.y - b.y);
    for (const kart of sorted) drawKart(ctx, kart, race.time);
    for (const rocket of race.items.rockets) drawRocketGull(ctx, rocket, race.time);
    for (const p of race.particles) {
      if (p.type !== 'smoke' && p.type !== 'dust' && p.type !== 'splash') drawParticle(ctx, p);
    }
    ctx.restore();
    // Warm sunset wash and a soft vignette over the whole frame.
    const wash = ctx.createLinearGradient(0, 0, 0, canvas.height);
    wash.addColorStop(0, 'rgba(255,150,70,0.14)');
    wash.addColorStop(0.5, 'rgba(255,120,90,0.03)');
    wash.addColorStop(1, 'rgba(30,30,80,0.1)');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const vignette = ctx.createRadialGradient(640, 360, 420, 640, 360, 820);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(10,10,30,0.28)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  return { draw, ctx };
}
