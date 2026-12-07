// Lantern League — drawing the stadium, pitch, players and ball.
// One job: make a night match under paper lanterns readable at a glance.

import { VIEW_W, VIEW_H, PITCH, CENTER, GOAL_HALF, GOAL_DEPTH, TEAMS, clamp } from './match-state.js';

const SKIN_TONES = ['#f2c79b', '#d99e6a', '#a96b3f', '#7c4a2d', '#f7d7b5'];
const CROWD_COLORS = ['#ffb347', '#ff8a1e', '#12b5a5', '#e8f4ff', '#ffd23e', '#ff7b7b', '#9be7c4', '#c9b8ff'];

// Small deterministic hash so the crowd is the same crowd every frame.
function hash(n) {
  let x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function drawCrowdBand(ctx, S, top, rows, seed) {
  for (let row = 0; row < rows; row++) {
    const y = top + row * 11;
    for (let x = 26; x < VIEW_W - 20; x += 13) {
      const i = seed + row * 131 + x;
      const jitter = hash(i) * 5;
      const bounce = Math.abs(Math.sin(S.time * (5 + S.crowd * 6) + hash(i + 7) * 6.28)) * S.crowd * 3.4;
      const color = CROWD_COLORS[Math.floor(hash(i + 13) * CROWD_COLORS.length)];
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.55 + hash(i + 21) * 0.45;
      ctx.beginPath();
      ctx.arc(x + jitter, y - bounce, 3.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(x + jitter - 3, y + 2.6 - bounce, 6, 4.6);
    }
  }
  ctx.globalAlpha = 1;
}

// Strings of glowing paper lanterns sagging over both stands — the league's namesake.
function drawLanternStrings(ctx, S, y, sag, seed) {
  for (let strand = 0; strand < 4; strand++) {
    const x0 = strand * (VIEW_W / 4);
    const x1 = x0 + VIEW_W / 4;
    ctx.strokeStyle = 'rgba(255,220,170,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.quadraticCurveTo((x0 + x1) / 2, y + sag * 2, x1, y);
    ctx.stroke();
    for (let k = 1; k < 8; k++) {
      const t = k / 8;
      const lx = x0 + (x1 - x0) * t;
      const ly = y + sag * 2 * 2 * t * (1 - t) + 7;
      const warm = hash(seed + strand * 17 + k) > 0.35;
      const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, 17);
      glow.addColorStop(0, warm ? 'rgba(255,176,71,0.85)' : 'rgba(126,232,250,0.75)');
      glow.addColorStop(1, 'rgba(255,176,71,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(lx, ly, 17, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = warm ? '#ffcf87' : '#bdf3ff';
      ctx.beginPath(); ctx.ellipse(lx, ly, 4.6, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(120,60,10,0.8)';
      ctx.fillRect(lx - 2, ly - 7.5, 4, 2);
    }
  }
}

function drawFloodlight(ctx, x, y, flipX) {
  const glow = ctx.createRadialGradient(x, y, 4, x, y, 210);
  glow.addColorStop(0, 'rgba(255,244,214,0.30)');
  glow.addColorStop(1, 'rgba(255,244,214,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - 210, y - 60, 420, 300);
  ctx.fillStyle = '#1b2b3a';
  ctx.fillRect(x - 3, y, 6, 52);
  ctx.fillStyle = '#fff6dd';
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 3; c++) {
      ctx.beginPath();
      ctx.arc(x + (c - 1) * 11 * flipX, y - 8 + r * 11, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawStadium(ctx, S) {
  // Night sky apron around everything.
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  sky.addColorStop(0, '#0a1a2c');
  sky.addColorStop(0.5, '#0d2436');
  sky.addColorStop(1, '#08141f');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Stands top and bottom, with the crowd bouncing harder as excitement rises.
  ctx.fillStyle = '#12283d';
  ctx.fillRect(0, 54, VIEW_W, 64);
  ctx.fillRect(0, 634, VIEW_W, 54);
  drawCrowdBand(ctx, S, 66, 4, 1000);
  drawCrowdBand(ctx, S, 642, 3, 5000);
  drawLanternStrings(ctx, S, 56, 9, 31);
  drawLanternStrings(ctx, S, 636, 7, 97);

  // Stand banners.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 19px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = 'rgba(7,20,32,0.72)';
  ctx.fillRect(CENTER.x - 215, 88, 430, 27);
  ctx.fillStyle = '#ffcf87';
  ctx.fillText('★ LANTERN LEAGUE ★', CENTER.x, 102);
  ctx.font = '800 13px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = 'rgba(7,20,32,0.72)';
  ctx.fillRect(88, 90, 124, 24);
  ctx.fillRect(VIEW_W - 212, 90, 124, 24);
  ctx.fillStyle = 'rgba(255,207,135,0.95)';
  ctx.fillText('LANTERN END', 150, 102);
  ctx.fillText('HARBOR END', VIEW_W - 150, 102);

  drawFloodlight(ctx, 44, 66, 1);
  drawFloodlight(ctx, VIEW_W - 44, 66, -1);
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

function drawGoal(ctx, side) {
  const lineX = side < 0 ? PITCH.x : PITCH.x + PITCH.w;
  const backX = lineX + side * GOAL_DEPTH;
  const top = CENTER.y - GOAL_HALF;
  const bottom = CENTER.y + GOAL_HALF;
  // Net box with a simple mesh.
  ctx.fillStyle = 'rgba(235,248,255,0.16)';
  ctx.fillRect(Math.min(lineX, backX), top, GOAL_DEPTH, GOAL_HALF * 2);
  ctx.strokeStyle = 'rgba(235,248,255,0.4)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    const x = lineX + side * (GOAL_DEPTH / 4) * i;
    line(ctx, x, top, x, bottom);
  }
  for (let i = 1; i < 7; i++) {
    const y = top + (GOAL_HALF * 2 / 7) * i;
    line(ctx, Math.min(lineX, backX), y, Math.max(lineX, backX), y);
  }
  // Frame and posts.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3.5;
  ctx.strokeRect(Math.min(lineX, backX), top, GOAL_DEPTH, GOAL_HALF * 2);
  ctx.fillStyle = '#ffffff';
  for (const py of [top, bottom]) {
    ctx.beginPath(); ctx.arc(lineX, py, 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(lineX, py, 5, 0, Math.PI * 2); ctx.stroke();
  }
}

export function drawPitch(ctx, S) {
  const { x, y, w, h } = PITCH;
  // Mown stripes, alternating under the floodlights.
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#177245' : '#13653d';
    ctx.fillRect(x + (w / stripes) * i, y, w / stripes + 1, h);
  }
  // A soft pool of light at the centre and gentle vignette at the corners.
  const pool = ctx.createRadialGradient(CENTER.x, CENTER.y, 60, CENTER.x, CENTER.y, 720);
  pool.addColorStop(0, 'rgba(255,240,200,0.13)');
  pool.addColorStop(1, 'rgba(0,0,0,0.20)');
  ctx.fillStyle = pool;
  ctx.fillRect(x, y, w, h);
  // Worn grass speckle, deterministic so it never shimmers between frames.
  ctx.fillStyle = 'rgba(255,255,220,0.05)';
  for (let i = 0; i < 260; i++) {
    const gx = x + hash(i * 3 + 41) * w;
    const gy = y + hash(i * 7 + 97) * h;
    ctx.fillRect(gx, gy, 5 + hash(i + 5) * 9, 1.6);
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 2.6;
  ctx.strokeRect(x, y, w, h);
  line(ctx, CENTER.x, y, CENTER.x, y + h);                       // halfway
  ctx.beginPath(); ctx.arc(CENTER.x, CENTER.y, 74, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(CENTER.x, CENTER.y, 4, 0, Math.PI * 2); ctx.fill();

  for (const side of [-1, 1]) {
    const gx = side < 0 ? x : x + w;
    const inward = -side;
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 2.6;
    // Penalty box and six-yard box.
    ctx.strokeRect(side < 0 ? gx : gx - 148, CENTER.y - 138, 148, 276);
    ctx.strokeRect(side < 0 ? gx : gx - 58, CENTER.y - 74, 58, 148);
    // Penalty spot and arc (the arc bulges out of the box).
    const spotX = gx + inward * 104;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(spotX, CENTER.y, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    if (side < 0) ctx.arc(spotX, CENTER.y, 62, -0.80, 0.80);
    else ctx.arc(spotX, CENTER.y, 62, Math.PI - 0.80, Math.PI + 0.80);
    ctx.stroke();
    drawGoal(ctx, side);
  }

  // Corner arcs.
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 2.4;
  const corners = [[x, y, 0], [x + w, y, Math.PI / 2], [x + w, y + h, Math.PI], [x, y + h, -Math.PI / 2]];
  for (const [cx, cy, start] of corners) {
    ctx.beginPath(); ctx.arc(cx, cy, 15, start, start + Math.PI / 2); ctx.stroke();
  }

  // Advertising boards along the near touchline.
  const boards = ['MAKE.FUN', 'LANTERN LEAGUE', '5v5 NIGHT SOCCER', 'PASS · PRESS · SHOOT'];
  ctx.font = '800 12px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  boards.forEach((text, i) => {
    const bw = w / boards.length;
    ctx.fillStyle = i % 2 === 0 ? '#0b2e4a' : '#7a3c06';
    ctx.fillRect(x + i * bw + 2, y + h + 3, bw - 4, 17);
    ctx.fillStyle = '#ffe9c4';
    ctx.fillText(text, x + i * bw + bw / 2, y + h + 12);
  });
}

// Aim arrow and highlighted pass receiver, shown while Lantern have the ball.
export function drawAimAndTarget(ctx, S) {
  const owner = S.ball.owner;
  if (owner < 0 || S.players[owner].team !== 0 || S.phase !== 'play') return;
  const p = S.players[owner];
  if (S.passTarget >= 0 && S.passTarget !== owner) {
    const mate = S.players[S.passTarget];
    ctx.strokeStyle = 'rgba(126,232,250,0.85)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([7, 7]);
    line(ctx, p.x, p.y, mate.x, mate.y);
    ctx.setLineDash([]);
    const pulse = 20 + Math.sin(S.time * 7) * 3;
    ctx.strokeStyle = '#7ee8fa';
    ctx.beginPath(); ctx.arc(mate.x, mate.y, pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#7ee8fa';
    ctx.font = '800 11px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PASS', mate.x, mate.y - pulse - 9);
  }
  // Direction chevron toward the mouse aim.
  const angle = Math.atan2(S.aim.y - p.y, S.aim.x - p.x);
  const ax = p.x + Math.cos(angle) * 34, ay = p.y + Math.sin(angle) * 34;
  ctx.fillStyle = S.charge.active ? '#ffd23e' : 'rgba(255,255,255,0.9)';
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(11, 0); ctx.lineTo(-6, -7); ctx.lineTo(-2, 0); ctx.lineTo(-6, 7);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawPlayer(ctx, S, p, index) {
  const team = TEAMS[p.team];
  const kit = p.role === 'GK' ? team.gk : team.kit;
  const kitDark = p.role === 'GK' ? team.gkDark : team.kitDark;
  const speed = Math.hypot(p.vx, p.vy);
  const bob = speed > 30 ? Math.abs(Math.sin(S.time * 11 + index * 1.7)) * 2.2 : Math.sin(S.time * 2 + index) * 0.7;

  // Shadow first, so players sit on the grass.
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath();
  ctx.ellipse(p.x + 3, p.y + 13, 15, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Controlled-player ring and pass-target handled separately.
  if (index === S.controlled && p.team === 0 && S.phase !== 'fulltime') {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(p.x, p.y, 21, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 31); ctx.lineTo(p.x - 6, p.y - 40); ctx.lineTo(p.x + 6, p.y - 40);
    ctx.closePath(); ctx.fill();
  }

  ctx.save();
  ctx.translate(p.x, p.y - bob);
  if (p.dive > 0) {
    // Keeper stretched full-length toward the ball.
    ctx.rotate(p.diveDir * 0.9);
    ctx.scale(1.45, 0.82);
  }

  // Legs in stride.
  const stride = speed > 30 ? Math.sin(S.time * 12 + index * 1.7) * 7 : 3;
  ctx.strokeStyle = kitDark;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  line(ctx, -4, 9, -4 + stride * 0.5, 17);
  line(ctx, 4, 9, 4 - stride * 0.5, 17);

  // Arms: up in celebration, pumping while running, gloves for keepers.
  ctx.strokeStyle = SKIN_TONES[index % SKIN_TONES.length];
  ctx.lineWidth = 4.4;
  if (p.celebrate > 0) {
    line(ctx, -11, -2, -19, -18);
    line(ctx, 11, -2, 19, -18);
  } else if (p.dive > 0) {
    line(ctx, -11, -2, -22, -8);
    line(ctx, 11, -2, 22, -8);
  } else {
    line(ctx, -11, 0, -15, 8 - stride * 0.4);
    line(ctx, 11, 0, 15, 8 + stride * 0.4);
  }
  if (p.role === 'GK') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(-16, 8, 4.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(16, 8, 4.4, 0, Math.PI * 2); ctx.fill();
  }

  // Shirt with trim, shorts band, then the number big and readable.
  ctx.fillStyle = kit;
  ctx.beginPath(); ctx.arc(0, 0, 14.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(0, 0, 14.5, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = kitDark;
  ctx.beginPath(); ctx.arc(0, 0, 14.5, Math.PI * 0.22, Math.PI * 0.78); ctx.lineTo(0, 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 15px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), 0, 1);

  // Head, turned toward facing.
  const hx = Math.cos(p.face) * 5, hy = Math.sin(p.face) * 5 - 11;
  ctx.fillStyle = SKIN_TONES[index % SKIN_TONES.length];
  ctx.beginPath(); ctx.arc(hx, hy, 6.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(30,20,14,0.9)';
  ctx.beginPath(); ctx.arc(hx, hy - 1.8, 6.4, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
  ctx.restore();

  // Name tag for the two forwards keeps the stars identifiable.
  if (p.role === 'FW') {
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = '700 10px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.team === 0 ? 'LANTERN 9' : 'HARBOR 9', p.x, p.y + 27);
  }
}

export function drawPlayers(ctx, S) {
  // Far side first so nearer players overlap naturally.
  const order = S.players.map((p, i) => i).sort((a, b) => S.players[a].y - S.players[b].y);
  for (const i of order) drawPlayer(ctx, S, S.players[i], i);
}

export function drawBall(ctx, S) {
  const b = S.ball;
  const speed = Math.hypot(b.vx, b.vy);
  // Speed streak so a struck ball stays readable at full pace.
  if (speed > 430 && b.owner < 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    line(ctx, b.x, b.y - b.z * 0.55, b.x - b.vx * 0.055, b.y - b.vy * 0.055 - b.z * 0.55);
  }
  // Shadow grows and softens as a chip climbs; the ball itself shrinks.
  const lift = clamp(b.z / 90, 0, 1);
  ctx.fillStyle = `rgba(0,0,0,${0.38 - lift * 0.18})`;
  ctx.beginPath();
  ctx.ellipse(b.x + 2, b.y + 6, 8 + lift * 9, 3.4 + lift * 3.6, 0, 0, Math.PI * 2);
  ctx.fill();
  const r = 7.4 - lift * 1.9;
  const by = b.y - b.z * 0.55;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(b.x, by, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#22303c';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(b.x, by, r, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#22303c';
  for (let k = 0; k < 5; k++) {
    const a = b.spin + (k / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(b.x + Math.cos(a) * r * 0.58, by + Math.sin(a) * r * 0.58, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath(); ctx.arc(b.x, by, r * 0.3, 0, Math.PI * 2); ctx.fill();
}

export function drawConfetti(ctx, S) {
  for (const c of S.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.globalAlpha = 0.92;
    ctx.fillRect(-c.w / 2, -c.w / 4, c.w, c.w / 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}
