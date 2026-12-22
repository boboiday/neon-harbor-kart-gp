// Harbor circuit geometry: one smooth closed spline, a pier shortcut across
// the lagoon, and every fixed prop spot the race logic needs to query.

export const WORLD_W = 2700;
export const WORLD_H = 1900;
export const TRACK_WIDTH = 218;
export const TOTAL_LAPS = 3;

// Control points run clockwise from the bottom straight: a long flat-out
// run, an east sweeper, northern S-curves, then the tight west hairpin.
const CONTROL_POINTS = [
  [420, 1420], [1050, 1500], [1680, 1460], [2140, 1240], [2320, 820],
  [2080, 470], [1620, 600], [1280, 330], [860, 520], [560, 300],
  [300, 430], [230, 760], [360, 1080],
];
const SAMPLES_PER_SPAN = 24;

export function clamp(value, lo, hi) {
  return value < lo ? lo : value > hi ? hi : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function wrapAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

// Signed shortest step between two sample indices on the loop.
export function wrapSampleDelta(delta, count) {
  let d = delta % count;
  if (d > count / 2) d -= count;
  if (d < -count / 2) d += count;
  return d;
}

export function mulberry32(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t
      + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2
      + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t
      + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2
      + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildSamples() {
  const pts = CONTROL_POINTS;
  const n = pts.length;
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let j = 0; j < SAMPLES_PER_SPAN; j++) {
      const [x, y] = catmullRom(p0, p1, p2, p3, j / SAMPLES_PER_SPAN);
      raw.push({ x, y });
    }
  }
  const count = raw.length;
  let length = 0;
  for (let i = 0; i < count; i++) {
    const s = raw[i];
    const prev = raw[(i - 1 + count) % count];
    const next = raw[(i + 1) % count];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const mag = Math.hypot(dx, dy) || 1;
    s.tx = dx / mag;
    s.ty = dy / mag;
    s.nx = -s.ty;
    s.ny = s.tx;
    const ahead = raw[(i + 6) % count];
    const behind = raw[(i - 6 + count) % count];
    const turn = wrapAngle(
      Math.atan2(ahead.y - s.y, ahead.x - s.x)
      - Math.atan2(s.y - behind.y, s.x - behind.x),
    );
    s.curv = turn;
    length += Math.hypot(next.x - s.x, next.y - s.y);
  }
  return { samples: raw, length };
}

function nearestSampleGlobal(samples, x, y) {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < samples.length; i++) {
    const d = (samples[i].x - x) ** 2 + (samples[i].y - y) ** 2;
    if (d < bestDist) { bestDist = d; best = i; }
  }
  return best;
}

// The pier leaves the circuit before the hairpin and rejoins after it,
// trading a narrow plank run (with crates) for the long way round.
function buildShortcut(samples) {
  const aIdx = nearestSampleGlobal(samples, 470, 345);
  const bIdx = nearestSampleGlobal(samples, 365, 1065);
  const a = samples[aIdx];
  const b = samples[bIdx];
  const points = [
    { x: a.x, y: a.y },
    { x: 415, y: 575 },
    { x: 395, y: 835 },
    { x: b.x, y: b.y },
  ];
  let total = 0;
  const segments = [];
  for (let i = 0; i < points.length - 1; i++) {
    const len = Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
    segments.push({ from: points[i], to: points[i + 1], len, start: total });
    total += len;
  }
  return { aIdx, bIdx, points, segments, total, width: 118 };
}

export function shortcutPointAt(track, t) {
  const cut = track.shortcut;
  const want = clamp(t, 0, 1) * cut.total;
  for (const seg of cut.segments) {
    if (want <= seg.start + seg.len || seg === cut.segments[cut.segments.length - 1]) {
      const f = seg.len === 0 ? 0 : clamp((want - seg.start) / seg.len, 0, 1);
      return {
        x: lerp(seg.from.x, seg.to.x, f),
        y: lerp(seg.from.y, seg.to.y, f),
        angle: Math.atan2(seg.to.y - seg.from.y, seg.to.x - seg.from.x),
      };
    }
  }
  const last = cut.points[cut.points.length - 1];
  return { x: last.x, y: last.y, angle: Math.PI / 2 };
}

// Closest point on the pier polyline, with t as arc-length fraction.
export function measureShortcut(track, x, y) {
  const cut = track.shortcut;
  let best = { dist: Infinity, t: 0, x, y };
  for (const seg of cut.segments) {
    const vx = seg.to.x - seg.from.x;
    const vy = seg.to.y - seg.from.y;
    const f = clamp(((x - seg.from.x) * vx + (y - seg.from.y) * vy) / (seg.len * seg.len), 0, 1);
    const px = seg.from.x + vx * f;
    const py = seg.from.y + vy * f;
    const dist = Math.hypot(x - px, y - py);
    if (dist < best.dist) {
      best = { dist, t: (seg.start + seg.len * f) / cut.total, x: px, y: py };
    }
  }
  return best;
}

export function buildTrack() {
  const { samples, length } = buildSamples();
  const count = samples.length;
  const track = {
    samples,
    count,
    length,
    width: TRACK_WIDTH,
    startIndex: nearestSampleGlobal(samples, 1050, 1500),
    shortcut: buildShortcut(samples),
    ponds: [
      { x: 520, y: 720, rx: 300, ry: 380 },
      { x: 1750, y: 950, rx: 330, ry: 250 },
      { x: 1180, y: 900, rx: 210, ry: 150 },
    ],
  };
  track.itemBoxRows = [0.19, 0.36, 0.53, 0.7, 0.87].map((frac) => {
    const idx = Math.floor(frac * count);
    return [-62, 0, 62].map((offset) => {
      const s = samples[idx];
      return { x: s.x + s.nx * offset, y: s.y + s.ny * offset, idx, offset };
    });
  }).flat();
  track.boostPads = [0.24, 0.42, 0.6, 0.79, 0.95].map((frac, i) => {
    const idx = Math.floor(frac * count);
    const s = samples[idx];
    const offset = i % 2 === 0 ? -38 : 38;
    return {
      x: s.x + s.nx * offset, y: s.y + s.ny * offset,
      angle: Math.atan2(s.ty, s.tx), idx, onPier: false,
    };
  });
  for (const t of [0.32, 0.72]) {
    const p = shortcutPointAt(track, t);
    track.boostPads.push({ x: p.x, y: p.y, angle: p.angle, idx: -1, onPier: true });
  }
  track.crates = [];
  for (const t of [0.16, 0.45, 0.58, 0.86]) {
    const p = shortcutPointAt(track, t);
    const side = t < 0.5 ? 1 : -1;
    track.crates.push({
      x: p.x + Math.cos(p.angle + Math.PI / 2) * 57 * side,
      y: p.y + Math.sin(p.angle + Math.PI / 2) * 57 * side,
      r: 18, angle: p.angle + 0.4,
    });
  }
  for (const frac of [0.31, 0.52, 0.71]) {
    const idx = Math.floor(frac * count);
    const s = samples[idx];
    track.crates.push({
      x: s.x + s.nx * (TRACK_WIDTH / 2 + 52),
      y: s.y + s.ny * (TRACK_WIDTH / 2 + 52),
      r: 25, angle: frac * 9,
    });
  }
  return track;
}

export function sampleAt(track, floatIndex) {
  const count = track.count;
  const wrapped = ((floatIndex % count) + count) % count;
  const i = Math.floor(wrapped);
  const f = wrapped - i;
  const a = track.samples[i];
  const b = track.samples[(i + 1) % count];
  return {
    x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f),
    tx: lerp(a.tx, b.tx, f), ty: lerp(a.ty, b.ty, f),
    nx: lerp(a.nx, b.nx, f), ny: lerp(a.ny, b.ny, f),
    curv: lerp(a.curv, b.curv, f),
  };
}

// Local search only: a kart is matched to the stretch of circuit it is
// actually racing on, never to a parallel straight across the infield.
export function nearestSampleLocal(track, x, y, aroundIndex, windowSize = 56) {
  const count = track.count;
  const center = Math.round(aroundIndex);
  let best = center;
  let bestDist = Infinity;
  for (let d = -windowSize; d <= windowSize; d++) {
    const i = (((center + d) % count) + count) % count;
    const s = track.samples[i];
    const dist = (s.x - x) ** 2 + (s.y - y) ** 2;
    if (dist < bestDist) { bestDist = dist; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestDist) };
}

export function insidePond(track, x, y) {
  for (const pond of track.ponds) {
    const q = ((x - pond.x) / pond.rx) ** 2 + ((y - pond.y) / pond.ry) ** 2;
    if (q < 1) return true;
  }
  return false;
}

// What the wheels are on right now; drives grip, drag and spray.
export function surfaceAt(track, x, y, aroundIndex) {
  const pier = measureShortcut(track, x, y);
  if (pier.dist < track.shortcut.width / 2) {
    return { kind: 'pier', dist: pier.dist, index: progressIndexFor(track, x, y, aroundIndex) };
  }
  const near = nearestSampleLocal(track, x, y, aroundIndex);
  if (near.dist <= track.width / 2) return { kind: 'asphalt', dist: near.dist, index: near.index };
  if (near.dist <= track.width / 2 + 30) return { kind: 'kerb', dist: near.dist, index: near.index };
  if (insidePond(track, x, y)) return { kind: 'water', dist: near.dist, index: near.index };
  return { kind: 'offroad', dist: near.dist, index: near.index };
}

// Race progress as a sample index. On the pier, arc length along the
// planks maps onto the hairpin samples it bypasses, so cutting the
// corner earns exactly the ground it skips and no more.
export function progressIndexFor(track, x, y, aroundIndex) {
  const cut = track.shortcut;
  const nearCut = aroundIndex > cut.aIdx - 70 && aroundIndex < cut.bIdx + 70;
  if (nearCut) {
    const pier = measureShortcut(track, x, y);
    if (pier.dist < cut.width / 2 + 14) {
      return lerp(cut.aIdx, cut.bIdx, pier.t);
    }
  }
  return nearestSampleLocal(track, x, y, aroundIndex).index;
}

// Two-wide starting grid behind the checker line, pole on the inside.
export function gridSlot(track, slot) {
  const row = Math.floor(slot / 2);
  const side = slot % 2 === 0 ? -54 : 54;
  const index = track.startIndex - 5 - row * 4;
  const s = sampleAt(track, index);
  return {
    x: s.x + s.nx * side,
    y: s.y + s.ny * side,
    angle: Math.atan2(s.ty, s.tx),
    index,
  };
}
