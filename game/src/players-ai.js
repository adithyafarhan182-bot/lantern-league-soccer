// Lantern League — player movement, team AI, passing, pressing and shooting.
// One job: decide where every footballer runs and what they do with the ball.

import { PITCH, CENTER, GOAL_HALF, clamp, dist, angleTo } from './match-state.js';
import { kickBall, ballSpeed } from './ball-physics.js';

export const BASE_SPEED = 218;
const DIFFICULTY_PACE = [0.86, 1.0, 1.13];   // easy / normal / hard
const DIFFICULTY_BITE = [0.35, 0.6, 0.85];   // AI tackle success appetite

export function updateStamina(p, dt, sprinting, moving) {
  if (sprinting && moving) p.stamina = clamp(p.stamina - dt * 0.30, 0, 1);
  else if (moving) p.stamina = clamp(p.stamina + dt * 0.10, 0, 1);
  else p.stamina = clamp(p.stamina + dt * 0.20, 0, 1);
}

// Steer a player toward a point at a chosen speed; face the run.
export function moveToward(S, p, tx, ty, speed, dt) {
  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  const arrive = clamp(d / 46, 0, 1);
  const wantX = d > 2 ? (dx / d) * speed * arrive : 0;
  const wantY = d > 2 ? (dy / d) * speed * arrive : 0;
  const blend = Math.min(1, dt * 7);
  p.vx += (wantX - p.vx) * blend;
  p.vy += (wantY - p.vy) * blend;
  if (Math.hypot(p.vx, p.vy) > 24) p.face = Math.atan2(p.vy, p.vx);
  p.targetX = tx; p.targetY = ty;
}

function integrate(S, p, dt) {
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.x = clamp(p.x, PITCH.x - 22, PITCH.x + PITCH.w + 22);
  p.y = clamp(p.y, PITCH.y - 10, PITCH.y + PITCH.h + 10);
  p.cooldown = Math.max(0, p.cooldown - dt);
  p.celebrate = Math.max(0, p.celebrate - dt);
  if (p.dive > 0) p.dive = Math.max(0, p.dive - dt);
}

// Teammates should not stand inside each other.
function separatePlayers(S) {
  for (let i = 0; i < S.players.length; i++) {
    for (let j = i + 1; j < S.players.length; j++) {
      const a = S.players[i], b = S.players[j];
      const d = dist(a.x, a.y, b.x, b.y);
      if (d > 0.01 && d < 27) {
        const push = (27 - d) / 2;
        const nx = (b.x - a.x) / d, ny = (b.y - a.y) / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }
}

// ------------------------------------------------------------- on the ball
// Best receiver: a teammate in the direction the passer is aiming.
export function choosePassTarget(S, fromIndex, aim) {
  const from = S.players[fromIndex];
  const aimAngle = angleTo(from.x, from.y, aim.x, aim.y);
  let best = -1, bestScore = -Infinity;
  S.players.forEach((p, i) => {
    if (p.team !== from.team || i === fromIndex || p.role === 'GK') return;
    const a = angleTo(from.x, from.y, p.x, p.y);
    let diff = Math.abs(a - aimAngle);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    const d = dist(from.x, from.y, p.x, p.y);
    const score = Math.cos(diff) * 2 - d / 900 + (p.role === 'FW' ? 0.15 : 0);
    if (score > bestScore) { bestScore = score; best = i; }
  });
  return best;
}

export function passBall(S, fromIndex, aim) {
  const target = choosePassTarget(S, fromIndex, aim);
  if (target < 0) return false;
  const from = S.players[fromIndex];
  const mate = S.players[target];
  // Lead the receiver into their run so the pass glides onto their stride.
  const lead = 0.32;
  const tx = mate.x + mate.vx * lead, ty = mate.y + mate.vy * lead;
  const d = dist(from.x, from.y, tx, ty);
  const pace = clamp(300 + d * 0.85, 340, 660);
  from.face = angleTo(from.x, from.y, tx, ty);
  kickBall(S, fromIndex, from.face, pace, d > 330 ? 55 : 0);
  S.intendedReceiver = target;
  S.stats.passes[from.team] += 1;
  return true;
}

// Through ball: weighted into the space the aim points at, for a runner.
export function throughBall(S, fromIndex, aim) {
  const from = S.players[fromIndex];
  const angle = angleTo(from.x, from.y, aim.x, aim.y);
  const d = clamp(dist(from.x, from.y, aim.x, aim.y), 120, 420);
  const tx = from.x + Math.cos(angle) * d;
  const ty = from.y + Math.sin(angle) * d;
  from.face = angle;
  kickBall(S, fromIndex, angle, 540, 70);
  S.intendedReceiver = choosePassTarget(S, fromIndex, { x: tx, y: ty });
  S.stats.passes[from.team] += 1;
  return true;
}

// Charge grows while the shot button is held; release fires it.
export function chargeShot(S, dt) {
  if (S.charge.active) S.charge.power = clamp(S.charge.power + dt * 1.15, 0, 1);
  return S.charge.power;
}

export function shootBall(S, fromIndex, aim, power) {
  const from = S.players[fromIndex];
  const angle = angleTo(from.x, from.y, aim.x, aim.y);
  from.face = angle;
  // More charge = harder and higher: a tap rolls, a full charge chips.
  const pace = 540 + power * 560;
  const lift = power * power * 330;
  kickBall(S, fromIndex, angle, pace, lift);
  S.intendedReceiver = -1;
  S.stats.shots[from.team] += 1;
  S.crowd = Math.min(1, S.crowd + 0.3);
  return true;
}

// Pressing tackle: lunge at the carrier; close enough and the ball is yours.
export function pressBallCarrier(S, index) {
  const p = S.players[index];
  const owner = S.ball.owner;
  if (owner < 0 || S.players[owner].team === p.team || p.cooldown > 0) return false;
  const carrier = S.players[owner];
  const d = dist(p.x, p.y, carrier.x, carrier.y);
  p.face = angleTo(p.x, p.y, carrier.x, carrier.y);
  p.vx += Math.cos(p.face) * 190;
  p.vy += Math.sin(p.face) * 190;
  p.cooldown = 0.85;
  p.stamina = clamp(p.stamina - 0.05, 0, 1);
  if (d < 40) {
    S.ball.owner = index;
    S.ball.lastTouch = p.team;
    carrier.cooldown = 0.9;       // beaten man cannot instantly win it back
    carrier.vx *= 0.3; carrier.vy *= 0.3;
    S.crowd = Math.min(1, S.crowd + 0.18);
    S.events.push('kick');
    return true;
  }
  return false;
}

// --------------------------------------------------------------- goalkeeper
export function goalkeeperDive(S, p) {
  if (p.dive > 0) return;
  p.dive = 0.6;
  p.diveDir = S.ball.y < p.y ? -1 : 1;
  p.vy = p.diveDir * 330;
  p.face = S.dir[p.team] > 0 ? 0 : Math.PI;
}

function updateKeeper(S, p, dt) {
  const dir = S.dir[p.team];
  const ownGoalX = dir > 0 ? PITCH.x : PITCH.x + PITCH.w;
  const b = S.ball;
  if (S.ball.owner >= 0 && S.players[S.ball.owner] === p) {
    // Keeper has it: look up, then distribute toward the forward's side.
    moveToward(S, p, ownGoalX + dir * 46, CENTER.y, BASE_SPEED * 0.6, dt);
    p.think -= dt;
    if (p.think <= 0) {
      p.think = 1.1;
      const forward = S.players[p.team * 5 + 4];
      passBall(S, S.players.indexOf(p), { x: forward.x, y: forward.y });
    }
    return;
  }
  // Track the ball's angle across the goal mouth, step out when it is far.
  const ballDist = Math.abs(b.x - ownGoalX);
  const stepOut = clamp(64 - ballDist * 0.05, 26, 58);
  const guardY = CENTER.y + clamp((b.y - CENTER.y) * 0.58, -GOAL_HALF - 8, GOAL_HALF + 8);
  const headingHere = (dir > 0 && b.vx < -260) || (dir < 0 && b.vx > 260);
  if (b.owner < 0 && headingHere && ballDist < 300 && Math.abs(b.y - CENTER.y) < GOAL_HALF + 46) {
    goalkeeperDive(S, p);
  }
  if (p.dive > 0) {
    p.y += p.vy * dt;
    p.vy *= Math.pow(0.12, dt);
    p.x += (ownGoalX + dir * stepOut - p.x) * Math.min(1, dt * 6);
  } else {
    moveToward(S, p, ownGoalX + dir * stepOut, guardY, BASE_SPEED * 1.12, dt);
  }
}

// ------------------------------------------------------------------- team AI
function anchorFor(S, p, teamHasBall) {
  const b = S.ball;
  const shiftX = (b.x - CENTER.x) * 0.30;
  const squeezeY = (b.y - CENTER.y) * 0.14;
  const push = teamHasBall ? S.dir[p.team] * 64 : -S.dir[p.team] * 26;
  return {
    x: clamp(p.homeX + shiftX + push, PITCH.x + 30, PITCH.x + PITCH.w - 30),
    y: clamp(p.homeY + squeezeY, PITCH.y + 34, PITCH.y + PITCH.h - 34),
  };
}

function nearestOutfield(S, team, x, y, exclude = -1) {
  let best = -1, bestD = Infinity;
  S.players.forEach((p, i) => {
    if (p.team !== team || p.role === 'GK' || i === exclude) return;
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) { bestD = d; best = i; }
  });
  return best;
}

function aiCarrierDecide(S, index, dt) {
  const p = S.players[index];
  const dir = S.dir[p.team];
  const goalX = dir > 0 ? PITCH.x + PITCH.w : PITCH.x;
  const goalDist = Math.abs(goalX - p.x);
  const presser = nearestOutfield(S, 1 - p.team, p.x, p.y);
  const pressDist = presser >= 0 ? dist(p.x, p.y, S.players[presser].x, S.players[presser].y) : 999;
  p.think -= dt;
  if (p.think > 0) return;
  p.think = 0.24 + Math.random() * 0.14;
  const bite = DIFFICULTY_BITE[S.difficulty - 1];
  if (goalDist < 330 && Math.abs(p.y - CENTER.y) < 215 && Math.random() < 0.75) {
    const corner = CENTER.y + (Math.random() < 0.5 ? -1 : 1) * (GOAL_HALF - 12);
    const power = clamp(0.42 + (330 - goalDist) / 520 + Math.random() * 0.22, 0.35, 0.92);
    shootBall(S, index, { x: goalX, y: corner }, power);
  } else if (pressDist < 92 && Math.random() < 0.55 + bite * 0.3) {
    // Play out of trouble: aim the pass upfield toward a runner.
    passBall(S, index, { x: p.x + dir * 300, y: p.y + (Math.random() * 260 - 130) });
  } else if (goalDist > 430 && Math.random() < 0.30) {
    throughBall(S, index, { x: p.x + dir * 320, y: CENTER.y + (Math.random() * 200 - 100) });
  }
}

function aiCarrierRun(S, p, dt) {
  const dir = S.dir[p.team];
  const goalX = dir > 0 ? PITCH.x + PITCH.w : PITCH.x;
  // Dribble at goal, veering away from the nearest defender.
  let tx = goalX, ty = CENTER.y + clamp((p.y - CENTER.y) * 0.4, -120, 120);
  const marker = nearestOutfield(S, 1 - p.team, p.x, p.y);
  if (marker >= 0) {
    const m = S.players[marker];
    if (dist(p.x, p.y, m.x, m.y) < 110) ty += p.y < m.y ? -95 : 95;
  }
  const pace = BASE_SPEED * p.pace * DIFFICULTY_PACE[S.difficulty - 1] * 0.94;
  moveToward(S, p, tx, ty, pace, dt);
  updateStamina(p, dt, false, true);
}

export function updateAI(S, dt) {
  const b = S.ball;
  const ownerTeam = b.owner >= 0 ? S.players[b.owner].team : -1;
  // Who presses, who contains, who chases a loose ball — picked once a frame.
  const presser = ownerTeam >= 0 ? nearestOutfield(S, 1 - ownerTeam, b.x, b.y) : -1;
  const container = ownerTeam >= 0
    ? nearestOutfield(S, 1 - ownerTeam, b.x, b.y, presser) : -1;
  const chasers = [nearestOutfield(S, 0, b.x, b.y), nearestOutfield(S, 1, b.x, b.y)];

  S.players.forEach((p, i) => {
    if (i === S.controlled && p.team === 0) return; // the human drives this one
    if (p.role === 'GK') { updateKeeper(S, p, dt); return; }
    const teamHasBall = ownerTeam === p.team;
    const anchor = anchorFor(S, p, teamHasBall);
    const aiPace = BASE_SPEED * p.pace * (p.team === 1 ? DIFFICULTY_PACE[S.difficulty - 1] : 1);

    if (b.owner === i) {
      aiCarrierRun(S, p, dt);
      aiCarrierDecide(S, i, dt);
    } else if (b.owner < 0 && (i === chasers[p.team] || i === S.intendedReceiver)) {
      // Run onto the loose ball, meeting it where it will be.
      const meet = clamp(dist(p.x, p.y, b.x, b.y) / 420, 0, 0.5);
      moveToward(S, p, b.x + b.vx * meet, b.y + b.vy * meet, aiPace * 1.06, dt);
      updateStamina(p, dt, true, true);
    } else if (i === presser) {
      // First defender hunts the carrier and bites when close.
      const carrier = S.players[b.owner];
      moveToward(S, p, carrier.x, carrier.y, aiPace * 1.08, dt);
      updateStamina(p, dt, true, true);
      if (dist(p.x, p.y, carrier.x, carrier.y) < 38 && Math.random() < DIFFICULTY_BITE[S.difficulty - 1] * dt * 3.2) {
        pressBallCarrier(S, i);
      }
    } else if (i === container) {
      // Second defender screens the road to goal instead of diving in.
      const dir = S.dir[p.team];
      const ownGoalX = dir > 0 ? PITCH.x : PITCH.x + PITCH.w;
      moveToward(S, p, (b.x + ownGoalX) / 2, (b.y + CENTER.y) / 2, aiPace, dt);
      updateStamina(p, dt, false, true);
    } else if (teamHasBall && p.role === 'FW') {
      // Forward stretches the defence, running beyond the ball.
      moveToward(S, p, anchor.x + S.dir[p.team] * 130, anchor.y, aiPace * 1.02, dt);
      updateStamina(p, dt, false, true);
    } else if (teamHasBall && p.role === 'MF') {
      // Midfielder offers the angle: drift wide of the carrier.
      const carrier = S.players[b.owner];
      const side = p.y < carrier.y ? -1 : 1;
      moveToward(S, p, anchor.x, clamp(carrier.y + side * 150, PITCH.y + 50, PITCH.y + PITCH.h - 50), aiPace, dt);
      updateStamina(p, dt, false, true);
    } else {
      moveToward(S, p, anchor.x, anchor.y, aiPace * 0.92, dt);
      updateStamina(p, dt, false, Math.hypot(p.vx, p.vy) > 30);
    }
  });

  // The human's teammates also finish integrating here; controlled player is
  // integrated by main.js after reading the keyboard.
  S.players.forEach((p, i) => {
    if (i === S.controlled && p.team === 0) { p.cooldown = Math.max(0, p.cooldown - dt); return; }
    integrate(S, p, dt);
  });
  separatePlayers(S);
}

// During restart freezes everyone jogs back toward their anchor.
export function updateRestartJog(S, dt) {
  S.players.forEach((p) => {
    if (p.role === 'GK') { updateKeeper(S, p, dt); }
    else {
      const anchor = anchorFor(S, p, false);
      moveToward(S, p, anchor.x, anchor.y, BASE_SPEED * 0.62, dt);
    }
    integrate(S, p, dt);
  });
  separatePlayers(S);
}
