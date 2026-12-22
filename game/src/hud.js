// Race HUD and screens: lap and position boards, minimap, speedometer,
// item slot, countdown lights, title card and results standings.

import { ITEM_DEFS } from './items.js';
import { forwardSpeed } from './karts.js';
import { TOTAL_LAPS, WORLD_W, WORLD_H, clamp } from './track.js';

export function ordinal(place) {
  if (place === 1) return '1st';
  if (place === 2) return '2nd';
  if (place === 3) return '3rd';
  return `${place}th`;
}

export function formatTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.-';
  const mins = Math.floor(seconds / 60);
  const secs = seconds - mins * 60;
  return `${mins}:${secs.toFixed(1).padStart(4, '0')}`;
}

function panel(ctx, x, y, w, h, fill) {
  ctx.beginPath();
  ctx.moveTo(x + 14, y);
  ctx.arcTo(x + w, y, x + w, y + h, 14);
  ctx.arcTo(x + w, y + h, x, y + h, 14);
  ctx.arcTo(x, y + h, x, y, 14);
  ctx.arcTo(x, y, x + w, y, 14);
  ctx.closePath();
  ctx.fillStyle = fill || 'rgba(14,22,38,0.82)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function text(ctx, value, x, y, size, color, align) {
  ctx.font = `900 ${size}px system-ui, sans-serif`;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color || '#ffffff';
  ctx.fillText(value, x, y);
}

// Little pictograms so the held item reads before it is fired.
export function drawItemIcon(ctx, item, x, y, scale) {
  const s = scale || 1;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  if (item === 'soda') {
    ctx.fillStyle = '#ff5a5f';
    ctx.beginPath();
    ctx.roundRect(-13, -22, 26, 44, 6);
    ctx.fill();
    ctx.fillStyle = '#e8eef7';
    ctx.fillRect(-13, -22, 26, 8);
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.moveTo(3, -12);
    ctx.lineTo(-7, 4);
    ctx.lineTo(0, 4);
    ctx.lineTo(-3, 16);
    ctx.lineTo(8, -2);
    ctx.lineTo(1, -2);
    ctx.closePath();
    ctx.fill();
  } else if (item === 'peel') {
    ctx.fillStyle = '#ffc53d';
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((i / 4) * Math.PI * 2 + 0.4);
      ctx.beginPath();
      ctx.ellipse(13, 0, 16, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#e8862e';
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
  } else if (item === 'rocket') {
    ctx.fillStyle = '#e8f2fb';
    ctx.beginPath();
    ctx.ellipse(-4, -14, 20, 8, -0.6, 0, Math.PI * 2);
    ctx.ellipse(-4, 14, 20, 8, 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(0, 0, 24, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff8a3d';
    ctx.beginPath();
    ctx.moveTo(22, -4);
    ctx.lineTo(40, 0);
    ctx.lineTo(22, 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e23b3b';
    ctx.fillRect(-30, -8, 11, 16);
  } else if (item === 'shield') {
    ctx.fillStyle = 'rgba(126,240,212,0.35)';
    ctx.strokeStyle = '#7ef0d4';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 24, -2.5, -1.6);
    ctx.stroke();
  } else if (item === 'magnet') {
    ctx.strokeStyle = '#ff5a5f';
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.arc(0, -4, 17, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#e8eef7';
    ctx.fillRect(-25, -6, 15, 22);
    ctx.fillRect(10, -6, 15, 22);
    ctx.strokeStyle = '#ff7ad9';
    ctx.lineWidth = 4;
    for (const r of [30, 40]) {
      ctx.beginPath();
      ctx.arc(0, 6, r, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawMinimap(ctx, race) {
  const x = 1012;
  const y = 18;
  const w = 250;
  const h = 184;
  panel(ctx, x, y, w, h);
  const sx = (wx) => x + 14 + (wx / WORLD_W) * (w - 28);
  const sy = (wy) => y + 14 + (wy / WORLD_H) * (h - 28);
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 9;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  race.track.samples.forEach((s, i) => {
    if (i === 0) ctx.moveTo(sx(s.x), sy(s.y));
    else ctx.lineTo(sx(s.x), sy(s.y));
  });
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 3;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  race.track.shortcut.points.forEach((p, i) => {
    if (i === 0) ctx.moveTo(sx(p.x), sy(p.y));
    else ctx.lineTo(sx(p.x), sy(p.y));
  });
  ctx.stroke();
  ctx.setLineDash([]);
  const start = race.track.samples[race.track.startIndex];
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(sx(start.x) - 4, sy(start.y) - 4, 8, 8);
  for (const kart of race.karts) {
    if (kart.isPlayer) continue;
    ctx.fillStyle = kart.driver.color;
    ctx.beginPath();
    ctx.arc(sx(kart.x), sy(kart.y), 6, 0, Math.PI * 2);
    ctx.fill();
  }
  const player = race.player;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(sx(player.x), sy(player.y), 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = player.driver.color;
  ctx.beginPath();
  ctx.arc(sx(player.x), sy(player.y), 6.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawSpeedometer(ctx, race) {
  const cx = 1168;
  const cy = 624;
  const speed = Math.abs(forwardSpeed(race.player));
  const kmh = Math.round(speed * 0.34);
  panel(ctx, 1052, 540, 214, 162);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.arc(cx, cy, 54, Math.PI * 0.78, Math.PI * 2.22);
  ctx.stroke();
  const frac = clamp(speed / 600, 0, 1);
  ctx.strokeStyle = race.player.boostTimer > 0 ? '#4dc9ff' : '#ffb03a';
  ctx.beginPath();
  ctx.arc(cx, cy, 54, Math.PI * 0.78, Math.PI * (0.78 + 1.44 * frac));
  ctx.stroke();
  text(ctx, String(kmh), cx, cy - 4, 52, '#ffffff', 'center');
  text(ctx, 'km/h', cx, cy + 36, 20, '#b8c7dd', 'center');
  if (race.player.boostTimer > 0) {
    text(ctx, 'BOOST!', cx, cy - 64, 22, '#4dc9ff', 'center');
  } else if (race.player.driftActive) {
    const label = race.player.driftTier === 2 ? 'DRIFT MAX' : 'DRIFTING';
    text(ctx, label, cx, cy - 64, 22,
      race.player.driftTier === 2 ? '#ff9a2e' : '#4dc9ff', 'center');
  }
}

function drawItemSlot(ctx, race) {
  const x = 18;
  const y = 540;
  panel(ctx, x, y, 214, 162);
  text(ctx, 'ITEM', x + 107, y + 26, 21, '#b8c7dd', 'center');
  const item = race.player.item;
  if (item) {
    const def = ITEM_DEFS[item];
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(x + 52, y + 44, 110, 78, 14);
    ctx.stroke();
    drawItemIcon(ctx, item, x + 107, y + 83, 1.05);
    text(ctx, def.name, x + 107, y + 140, 21, '#ffffff', 'center');
  } else if (race.player.shieldTimer > 0) {
    drawItemIcon(ctx, 'shield', x + 107, y + 83, 1.05);
    text(ctx, 'SHIELD UP', x + 107, y + 140, 21, '#7ef0d4', 'center');
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 7]);
    ctx.beginPath();
    ctx.roundRect(x + 52, y + 44, 110, 78, 14);
    ctx.stroke();
    ctx.setLineDash([]);
    text(ctx, 'grab a ?', x + 107, y + 83, 24, '#8fa3bf', 'center');
    text(ctx, 'box to load up', x + 107, y + 140, 19, '#8fa3bf', 'center');
  }
}

// Neighbour gaps in kart lengths, so a chase reads at a glance:
// who is catchable ahead, and who is breathing down your neck.
function drawGapBoard(ctx, race) {
  const player = race.player;
  const ahead = race.karts.find((kart) => kart.place === player.place - 1);
  const behind = race.karts.find((kart) => kart.place === player.place + 1);
  const gapLabel = (kart) => {
    if (!kart) return '—';
    const lengths = Math.abs(kart.totalProgress - player.totalProgress) * 0.32;
    return `${kart.driver.name} ${lengths.toFixed(1)}`;
  };
  panel(ctx, 18, 158, 252, 74);
  text(ctx, `▲ ${gapLabel(ahead)}`, 40, 180, 21, '#ffd9a0');
  text(ctx, `▼ ${gapLabel(behind)}`, 40, 208, 21, '#b8c7dd');
}

export function drawHud(ctx, race) {
  const player = race.player;
  panel(ctx, 18, 18, 252, 128);
  text(ctx, `LAP ${clamp(player.lap, 1, TOTAL_LAPS)}/${TOTAL_LAPS}`, 40, 56, 46, '#ffffff');
  text(ctx, `TIME ${formatTime(race.raceTime)}`, 40, 100, 25, '#ffd9a0');
  text(ctx, `BEST ${formatTime(player.bestLapTime)}`, 40, 128, 21, '#b8c7dd');

  panel(ctx, 512, 18, 256, 104);
  text(ctx, ordinal(player.place), 640, 58, 58,
    player.place === 1 ? '#ffd23e' : '#ffffff', 'center');
  text(ctx, `of ${race.karts.length} karts`, 640, 100, 21, '#b8c7dd', 'center');

  drawMinimap(ctx, race);
  drawSpeedometer(ctx, race);
  drawItemSlot(ctx, race);
  drawGapBoard(ctx, race);

  if (!race.shotMode) {
    text(ctx, 'WASD / arrows drive · Shift drift · E item · P pause · R restart · M mute',
      640, 700, 19, 'rgba(255,255,255,0.85)', 'center');
  }
  if (race.muted) text(ctx, 'MUTED', 640, 150, 20, '#ff9a9a', 'center');

  if (race.message && race.time < race.message.until) {
    const size = race.message.size || 54;
    ctx.save();
    ctx.font = `900 ${size}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(10,16,30,0.85)';
    ctx.strokeText(race.message.text, 640, 284);
    ctx.fillStyle = race.message.color || '#ffffff';
    ctx.fillText(race.message.text, 640, 284);
    ctx.restore();
  }
}

export function drawCountdown(ctx, race) {
  const stage = race.screen === 'countdown'
    ? Math.ceil(race.countdown)
    : 0;
  const lit = race.screen === 'countdown' ? clamp(4 - stage, 0, 3) : 3;
  panel(ctx, 520, 140, 240, 86);
  for (let i = 0; i < 3; i++) {
    const on = i < lit;
    ctx.fillStyle = on
      ? (race.screen === 'racing' ? '#3ddc68' : '#e23b3b')
      : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.arc(580 + i * 60, 183, 23, 0, Math.PI * 2);
    ctx.fill();
    if (on) {
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.arc(572 + i * 60, 175, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (race.screen === 'countdown' && stage >= 1 && stage <= 3) {
    ctx.save();
    ctx.font = '900 130px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 16;
    ctx.strokeStyle = 'rgba(10,16,30,0.85)';
    ctx.strokeText(String(stage), 640, 330);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(stage), 640, 330);
    ctx.restore();
  }
}

export function drawTitle(ctx, race) {
  ctx.fillStyle = 'rgba(8,14,28,0.42)';
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 290, 66, 700, 588, 'rgba(12,20,38,0.92)');
  const grad = ctx.createLinearGradient(340, 0, 940, 0);
  grad.addColorStop(0, '#12c2b8');
  grad.addColorStop(0.5, '#ffd23e');
  grad.addColorStop(1, '#ff7ad9');
  ctx.font = '900 74px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = grad;
  ctx.fillText('NEON HARBOR', 640, 138);
  ctx.fillText('KART GP', 640, 212);
  text(ctx, 'Eight karts. Three laps. One pier shortcut.', 640, 268, 26, '#d7e6f5', 'center');
  const lines = [
    'Drive        WASD / arrows, or hold the mouse',
    'Drift        hold Shift / Space while steering',
    'Item         E, Ctrl, or a quick click',
    'Pause / restart / mute      P  ·  R  ·  M',
  ];
  lines.forEach((line, i) => {
    text(ctx, line, 640, 322 + i * 38, 25, '#ffffff', 'center');
  });
  const itemIds = Object.keys(ITEM_DEFS);
  itemIds.forEach((id, i) => {
    const x = 408 + i * 116;
    drawItemIcon(ctx, id, x, 512, 0.92);
    text(ctx, ITEM_DEFS[id].name.split(' ')[0], x, 560, 19, '#b8c7dd', 'center');
  });
  if (Math.sin(race.time * 4) > -0.25) {
    text(ctx, 'Press ENTER to race', 640, 618, 34, '#ffd23e', 'center');
  }
}

export function drawResults(ctx, race) {
  const x = 852;
  const y = 136;
  const w = 402;
  const h = 396;
  panel(ctx, x, y, w, h, 'rgba(12,20,38,0.93)');
  text(ctx, 'RESULTS', x + w / 2, y + 40, 38, '#ffd23e', 'center');
  const standings = [...race.karts].sort((a, b) => a.place - b.place);
  standings.forEach((kart, i) => {
    const rowY = y + 86 + i * 34;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(18,194,184,0.28)';
      ctx.beginPath();
      ctx.roundRect(x + 14, rowY - 17, w - 28, 34, 9);
      ctx.fill();
    }
    text(ctx, ordinal(kart.place), x + 30, rowY, 24, '#ffffff');
    ctx.fillStyle = kart.driver.color;
    ctx.beginPath();
    ctx.arc(x + 104, rowY, 10, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, kart.driver.name, x + 126, rowY, 24, '#ffffff');
    const timeLabel = kart.finished ? formatTime(kart.finishTime) : 'racing…';
    text(ctx, timeLabel, x + w - 26, rowY, 23, '#ffd9a0', 'right');
  });
  text(ctx, `Your best lap ${formatTime(race.player.bestLapTime)}`,
    x + w / 2, y + h - 52, 23, '#b8c7dd', 'center');
  if (!race.shotMode) {
    text(ctx, 'ENTER / R to race again', x + w / 2, y + h - 20, 22, '#ffd23e', 'center');
  }
}

export function drawPause(ctx) {
  ctx.fillStyle = 'rgba(8,14,28,0.55)';
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 440, 270, 400, 180, 'rgba(12,20,38,0.94)');
  text(ctx, 'PAUSED', 640, 330, 52, '#ffffff', 'center');
  text(ctx, 'P to resume · R to restart', 640, 392, 25, '#b8c7dd', 'center');
}
